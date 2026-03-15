import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  DEFAULT_TIMEOUT,
  EXPORT_TIMEOUT,
  CommandType,
  FigmaPilotError,
  ErrorCode,
  PendingRequestManager,
  createCommand,
} from '@figma-pilot/shared';
import type { Message } from '@figma-pilot/shared';
import { RelayGateway } from '../relay/relay.gateway.js';

@Injectable()
export class BridgeService implements OnModuleInit {
  private readonly pendingManager = new PendingRequestManager();

  constructor(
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
   * Send a command to the Plugin connected via a given token.
   * Returns a Promise that resolves when the Plugin responds.
   */
  async sendCommand(
    token: string,
    command: CommandType,
    params: Record<string, unknown> = {},
    timeout?: number,
  ): Promise<unknown> {
    const msg = createCommand(token, command, params);
    const effectiveTimeout = timeout ?? (
      command === CommandType.EXPORT_NODES ? EXPORT_TIMEOUT : DEFAULT_TIMEOUT
    );

    // Try to send to plugin
    const sent = this.relayGateway.sendToPlugin(token, JSON.stringify(msg));
    if (!sent) {
      throw new FigmaPilotError(
        ErrorCode.DISCONNECTED,
        'No Figma plugin connected for this token. Please open the Figma Plugin and connect.',
      );
    }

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
