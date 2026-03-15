import WebSocket from 'ws';
import {
  DEFAULT_TIMEOUT,
  EXPORT_TIMEOUT,
  RECONNECT_DELAYS,
  MAX_RECONNECT_DELAY,
  DEFAULT_RELAY_PORT,
  DEFAULT_CHANNEL_ID,
  CommandType,
  FigmaPilotError,
  ErrorCode,
  createCommand,
  createChannelMessage,
} from '@figma-pilot/shared';
import type { Message } from '@figma-pilot/shared';
import { PendingRequestManager } from '@figma-pilot/mcp-server';
import type { CommandSender } from '@figma-pilot/mcp-server';

/**
 * WebSocket transport that connects to the embedded relay as the "server" role.
 * Implements CommandSender so it can be passed to createFigmaPilotServer.
 */
export class WsTransport implements CommandSender {
  private ws: WebSocket | null = null;
  private readonly pendingManager = new PendingRequestManager();
  private channelId: string;
  private relayUrl: string;
  private reconnectAttempt = 0;
  private reconnecting = false;
  private closed = false;

  constructor(
    relayPort: number = DEFAULT_RELAY_PORT,
    channelId: string = DEFAULT_CHANNEL_ID,
  ) {
    this.relayUrl = `ws://localhost:${relayPort}`;
    this.channelId = channelId;

    // Wire up progress logging
    this.pendingManager.onProgress = (msg) => {
      console.error(`[Progress] ${msg.current}/${msg.total}${msg.message ? ': ' + msg.message : ''}`);
    };
  }

  async connect(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.relayUrl);

        this.ws.on('open', () => {
          console.error('[Transport] Connected to relay');
          this.reconnectAttempt = 0;
          this.joinChannel().then(resolve).catch(reject);
        });

        this.ws.on('message', (data: Buffer | string) => {
          const raw = typeof data === 'string' ? data : data.toString('utf-8');
          this.handleMessage(raw);
        });

        this.ws.on('close', () => {
          console.error('[Transport] Disconnected from relay');
          this.pendingManager.rejectAll(FigmaPilotError.disconnected());
          if (!this.closed) {
            this.scheduleReconnect();
          }
        });

        this.ws.on('error', (err) => {
          console.error('[Transport] WebSocket error:', err.message);
          reject(new FigmaPilotError(ErrorCode.DISCONNECTED, err.message));
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  private async joinChannel(): Promise<void> {
    const msg = createChannelMessage(this.channelId, 'join', 'server');
    this.send(JSON.stringify(msg));
    return new Promise<void>((resolve) => setTimeout(resolve, 100));
  }

  async sendCommand(
    command: CommandType,
    params: Record<string, unknown> = {},
    timeout?: number,
  ): Promise<unknown> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw FigmaPilotError.disconnected();
    }

    const msg = createCommand(this.channelId, command, params);
    const effectiveTimeout = timeout ?? (
      command === CommandType.EXPORT_NODES ? EXPORT_TIMEOUT : DEFAULT_TIMEOUT
    );

    return new Promise<unknown>((resolve, reject) => {
      this.pendingManager.register(msg.id, resolve, reject, effectiveTimeout, command);
      this.send(JSON.stringify(msg));
    });
  }

  private handleMessage(raw: string): void {
    let message: Message;
    try {
      message = JSON.parse(raw) as Message;
    } catch {
      console.error('[Transport] Failed to parse message');
      return;
    }

    this.pendingManager.handleMessage(message);
  }

  private send(data: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnecting || this.closed) return;
    this.reconnecting = true;

    const delay = RECONNECT_DELAYS[Math.min(this.reconnectAttempt, RECONNECT_DELAYS.length - 1)] ?? MAX_RECONNECT_DELAY;
    this.reconnectAttempt++;

    console.error(`[Transport] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempt})`);

    setTimeout(async () => {
      this.reconnecting = false;
      try {
        await this.connect();
        console.error('[Transport] Reconnected successfully');
      } catch {
        // connect() will trigger close handler which calls scheduleReconnect again
      }
    }, delay);
  }

  close(): void {
    this.closed = true;
    this.pendingManager.rejectAll(FigmaPilotError.disconnected('Transport closing'));
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  get isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}
