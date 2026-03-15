import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type WebSocket from 'ws';
import { TokenService } from '../token/token.service.js';
import { ChannelService } from './channel.service.js';

/**
 * Handles incoming WebSocket connections from Figma Plugins.
 * 
 * NOT a NestJS @WebSocketGateway — we use a raw ws.Server via WsAdapter
 * because NestJS @WebSocketGateway doesn't easily support path-param tokens.
 * 
 * This service is called by WsAdapter when connections arrive at /ws/:token.
 */
@Injectable()
export class RelayGateway implements OnModuleDestroy {
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private readonly HEARTBEAT_INTERVAL = 15_000;
  private readonly HEARTBEAT_TIMEOUT = 10_000;

  /** Map of ws → token for reverse lookup on disconnect */
  private readonly wsToToken = new Map<WebSocket, string>();

  /** Map of ws → pong-received flag for heartbeat */
  private readonly aliveSockets = new Map<WebSocket, boolean>();

  /** Callback for plugin messages — set by BridgeModule */
  private pluginMessageHandler: ((token: string, data: string) => void) | null = null;

  constructor(
    private readonly tokenService: TokenService,
    private readonly channelService: ChannelService,
  ) {
    this.startHeartbeat();
  }

  onModuleDestroy() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
  }

  /**
   * Set the handler for plugin messages (called by BridgeService)
   */
  setPluginMessageHandler(handler: (token: string, data: string) => void): void {
    this.pluginMessageHandler = handler;
  }

  /**
   * Handle a new WebSocket connection from a Plugin
   */
  handleConnection(client: WebSocket, token: string): void {
    // Validate token
    if (!this.tokenService.validateToken(token)) {
      console.warn(`[Relay] Rejected connection: invalid token ${token.substring(0, 8)}...`);
      client.close(4001, 'Invalid token');
      return;
    }

    console.log(`[Relay] Plugin connected with token ${token.substring(0, 8)}...`);

    // Register in channel
    this.channelService.registerPlugin(token, client);
    this.wsToToken.set(client, token);
    this.aliveSockets.set(client, true);

    // Update token last-seen
    this.tokenService.refreshLastSeen(token);

    // Handle messages from Plugin
    client.on('message', (data: Buffer | string) => {
      const raw = typeof data === 'string' ? data : data.toString('utf-8');
      this.handlePluginMessage(token, raw);
    });

    // Handle pong for heartbeat
    client.on('pong', () => {
      this.aliveSockets.set(client, true);
    });

    // Handle disconnect
    client.on('close', () => {
      this.handleDisconnect(client);
    });

    client.on('error', (err) => {
      console.error(`[Relay] Plugin WS error for token ${token.substring(0, 8)}...:`, err.message);
      this.handleDisconnect(client);
    });

    // Send welcome message
    client.send(JSON.stringify({
      type: 'CHANNEL',
      action: 'joined',
      channelId: token,
      role: 'plugin',
    }));
  }

  /**
   * Handle plugin message — forward to BridgeService
   */
  private handlePluginMessage(token: string, raw: string): void {
    this.channelService.refreshActivity(token);
    this.tokenService.refreshLastSeen(token);

    if (this.pluginMessageHandler) {
      this.pluginMessageHandler(token, raw);
    }
  }

  /**
   * Handle plugin disconnect
   */
  private handleDisconnect(client: WebSocket): void {
    const token = this.wsToToken.get(client);
    if (token) {
      this.channelService.removePlugin(token, client);
      this.wsToToken.delete(client);
    }
    this.aliveSockets.delete(client);
  }

  /**
   * Start heartbeat interval to detect dead connections
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      for (const [ws, alive] of this.aliveSockets.entries()) {
        if (!alive) {
          // No pong received since last ping — terminate
          console.warn('[Relay] Terminating unresponsive connection');
          ws.terminate();
          this.handleDisconnect(ws);
          continue;
        }
        this.aliveSockets.set(ws, false);
        try {
          ws.ping();
        } catch {
          // ignore ping errors
        }
      }
    }, this.HEARTBEAT_INTERVAL);
  }

  /**
   * Send a message to the Plugin for a given token
   */
  sendToPlugin(token: string, data: string): boolean {
    const pluginWs = this.channelService.getPluginByToken(token);
    if (!pluginWs || pluginWs.readyState !== 1) {
      return false;
    }
    pluginWs.send(data);
    return true;
  }
}
