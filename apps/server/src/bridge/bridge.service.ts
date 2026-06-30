import { Injectable, Inject, forwardRef, OnModuleInit, Logger } from '@nestjs/common';
import {
  DEFAULT_TIMEOUT,
  EXPORT_TIMEOUT,
  CommandType,
  VibeDesignError,
  ErrorCode,
  createCommand,
} from '@vibe-design/shared';
import type { Message } from '@vibe-design/shared';
import { PendingRequestManager } from '@vibe-design/mcp-server';
import type { CommandSender } from '@vibe-design/mcp-server';
import { RelayGateway } from '../relay/relay.gateway.js';

@Injectable()
export class BridgeService implements OnModuleInit {
  private readonly logger = new Logger('BridgeService');
  private readonly pendingManager = new PendingRequestManager();

  constructor(
    @Inject(forwardRef(() => RelayGateway))
    private readonly relayGateway: RelayGateway,
  ) {
    // Wire up progress logging
    this.pendingManager.onProgress = (msg) => {
      console.log(`[Bridge] Progress: ${msg.current}/${msg.total}${msg.message ? ': ' + msg.message : ''}`);
    };
  }

  onModuleInit() {
    // Register ourselves as the handler for plugin messages
    this.relayGateway.setPluginMessageHandler((token, data) => {
      this.handlePluginMessage(token, data);
    });
  }

  /**
   * Create a CommandSender scoped to a specific token.
   * Used by McpService to pass to createVibeDesignServer.
   */
  createSenderForToken(token: string): CommandSender {
    return {
      sendCommand: (command, params, timeout) =>
        this.sendCommand(token, command, params ?? {}, timeout),
    };
  }

  /**
   * Send a command to the Plugin connected via a given token.
   */
  async sendCommand(
    token: string,
    command: CommandType,
    params: Record<string, unknown> = {},
    timeout?: number,
  ): Promise<unknown> {
    this.logger.log(`[Bridge] sendCommand: ${command} token=${token.substring(0, 8)}... params=${JSON.stringify(params).substring(0, 100)}`);

    const msg = createCommand(token, command, params);
    const effectiveTimeout = timeout ?? (
      command === CommandType.EXPORT_NODES ? EXPORT_TIMEOUT : DEFAULT_TIMEOUT
    );

    // Try to send to plugin
    const sent = this.relayGateway.sendToPlugin(token, JSON.stringify(msg));
    if (!sent) {
      this.logger.error(`[Bridge] DISCONNECTED: No plugin WS for token=${token.substring(0, 8)}... command=${command}`);
      throw new VibeDesignError(
        ErrorCode.DISCONNECTED,
        'No Figma plugin connected for this token. Please open the Figma Plugin and connect.',
      );
    }

    this.logger.log(`[Bridge] Command sent via WS: ${command} (id=${msg.id.substring(0, 8)}...) timeout=${effectiveTimeout}ms`);

    return new Promise<unknown>((resolve, reject) => {
      this.pendingManager.register(msg.id, resolve, reject, effectiveTimeout, command);
    });
  }

  /**
   * Handle a raw message from the Plugin (called by RelayGateway)
   */
  private handlePluginMessage(_token: string, raw: string): void {
    let message: Message;
    try {
      message = JSON.parse(raw) as Message;
    } catch {
      console.error('[Bridge] Failed to parse plugin message');
      return;
    }

    this.pendingManager.handleMessage(message);
  }
}
