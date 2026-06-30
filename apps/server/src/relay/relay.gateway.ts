import { Injectable, Inject, OnModuleDestroy } from '@nestjs/common';
import type WebSocket from 'ws';
import { TokenService } from '../token/token.service.js';
import { ChannelService } from './channel.service.js';

@Injectable()
export class RelayGateway implements OnModuleDestroy {
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private readonly HEARTBEAT_INTERVAL = 15_000;
  private readonly HEARTBEAT_TIMEOUT = 10_000;

  private readonly wsToToken = new Map<WebSocket, string>();
  private readonly aliveSockets = new Map<WebSocket, boolean>();
  private pluginMessageHandler: ((token: string, data: string) => void) | null = null;

  constructor(
    @Inject(TokenService) private readonly tokenService: TokenService,
    @Inject(ChannelService) private readonly channelService: ChannelService,
  ) {
    this.startHeartbeat();
  }

  onModuleDestroy() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
  }

  setPluginMessageHandler(handler: (token: string, data: string) => void): void {
    this.pluginMessageHandler = handler;
  }

  handleConnection(client: WebSocket, token: string): void {
    if (!this.tokenService.validateToken(token)) {
      // Token not in memory — try auto-register by verifying HMAC signature.
      // Handles: production token used on local server, or server restart.
      const registered = this.tokenService.registerToken(token);
      if (!registered) {
        console.warn(`[Relay] Rejected connection: invalid token ${token.substring(0, 8)}...`);
        client.close(4001, 'Invalid token');
        return;
      }
      console.log(`[Relay] Auto-registered token via WebSocket: ${token.substring(0, 8)}...`);
    }

    console.log(`[Relay] Plugin connected with token ${token.substring(0, 8)}...`);

    this.channelService.registerPlugin(token, client);
    this.wsToToken.set(client, token);
    this.aliveSockets.set(client, true);
    this.tokenService.refreshLastSeen(token);

    client.on('message', (data: Buffer | string) => {
      const raw = typeof data === 'string' ? data : data.toString('utf-8');
      this.handlePluginMessage(token, raw);
    });

    client.on('pong', () => {
      this.aliveSockets.set(client, true);
    });

    client.on('close', () => {
      this.handleDisconnect(client);
    });

    client.on('error', (err) => {
      console.error(`[Relay] Plugin WS error for token ${token.substring(0, 8)}...:`, err.message);
      this.handleDisconnect(client);
    });

    client.send(JSON.stringify({
      type: 'CHANNEL',
      action: 'joined',
      channelId: token,
      role: 'plugin',
    }));
  }

  private handlePluginMessage(token: string, raw: string): void {
    this.channelService.refreshActivity(token);
    this.tokenService.refreshLastSeen(token);

    if (this.pluginMessageHandler) {
      this.pluginMessageHandler(token, raw);
    }
  }

  private handleDisconnect(client: WebSocket): void {
    const token = this.wsToToken.get(client);
    if (token) {
      this.channelService.removePlugin(token, client);
      this.wsToToken.delete(client);
    }
    this.aliveSockets.delete(client);
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      for (const [ws, alive] of this.aliveSockets.entries()) {
        if (!alive) {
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

  sendToPlugin(token: string, data: string): boolean {
    const pluginWs = this.channelService.getPluginByToken(token);
    if (!pluginWs || pluginWs.readyState !== 1) {
      console.warn(`[Relay] sendToPlugin FAILED: token=${token.substring(0, 8)}... pluginWs=${pluginWs ? `exists(readyState=${pluginWs.readyState})` : 'null'}`);
      return false;
    }
    pluginWs.send(data);
    return true;
  }
}
