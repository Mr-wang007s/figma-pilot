import WebSocket from 'ws';
import {
  DEFAULT_TIMEOUT,
  EXPORT_TIMEOUT,
  RECONNECT_DELAYS,
  MAX_RECONNECT_DELAY,
  DEFAULT_RELAY_PORT,
  DEFAULT_CHANNEL_ID,
  MAX_CHUNK_SIZE,
} from '../shared/constants.js';
import {
  createCommand,
  createChannelMessage,
  createMessageId,
} from '../shared/protocol.js';
import type {
  Message,
  ResponseMessage,
  ChunkMessage,
  ProgressMessage,
} from '../shared/protocol.js';
import { CommandType } from '../shared/types.js';
import { VibeDesignError, ErrorCode } from '../shared/errors.js';

interface PendingRequest {
  resolve: (data: unknown) => void;
  reject: (error: VibeDesignError) => void;
  timer: ReturnType<typeof setTimeout>;
  chunks?: Map<number, string>;
  totalChunks?: number;
}

export class WsTransport {
  private ws: WebSocket | null = null;
  private pending = new Map<string, PendingRequest>();
  private channelId: string;
  private relayUrl: string;
  private reconnectAttempt = 0;
  private reconnecting = false;
  private closed = false;

  constructor(
    relayPort: number = DEFAULT_RELAY_PORT,
    channelId: string = DEFAULT_CHANNEL_ID
  ) {
    this.relayUrl = `ws://localhost:${relayPort}`;
    this.channelId = channelId;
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
          this.rejectAllPending(VibeDesignError.disconnected());
          if (!this.closed) {
            this.scheduleReconnect();
          }
        });

        this.ws.on('error', (err) => {
          console.error('[Transport] WebSocket error:', err.message);
          reject(new VibeDesignError(ErrorCode.DISCONNECTED, err.message));
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  private async joinChannel(): Promise<void> {
    const msg = createChannelMessage(this.channelId, 'join', 'server');
    this.send(JSON.stringify(msg));
    // Wait briefly for channel join confirmation
    return new Promise<void>((resolve) => setTimeout(resolve, 100));
  }

  async sendCommand(
    command: CommandType,
    params: Record<string, unknown> = {},
    timeout?: number
  ): Promise<unknown> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw VibeDesignError.disconnected();
    }

    const msg = createCommand(this.channelId, command, params);
    const effectiveTimeout = timeout ?? (
      command === CommandType.EXPORT_NODES ? EXPORT_TIMEOUT : DEFAULT_TIMEOUT
    );

    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(msg.id);
        reject(VibeDesignError.timeout(`Command ${command} timed out after ${effectiveTimeout}ms`));
      }, effectiveTimeout);

      this.pending.set(msg.id, { resolve, reject, timer });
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

    switch (message.type) {
      case 'RESPONSE':
        this.handleResponse(message as ResponseMessage);
        break;
      case 'CHUNK':
        this.handleChunk(message as ChunkMessage);
        break;
      case 'PROGRESS':
        this.handleProgress(message as ProgressMessage);
        break;
      case 'CHANNEL':
        // Channel confirmations - log only
        break;
      case 'ERROR': {
        const errMsg = message as { requestId?: string; error: { code: string; message: string } };
        if (errMsg.requestId && this.pending.has(errMsg.requestId)) {
          const req = this.pending.get(errMsg.requestId)!;
          clearTimeout(req.timer);
          this.pending.delete(errMsg.requestId);
          req.reject(new VibeDesignError(errMsg.error.code as ErrorCode, errMsg.error.message));
        }
        break;
      }
    }
  }

  private handleResponse(message: ResponseMessage): void {
    const req = this.pending.get(message.requestId);
    if (!req) return;

    clearTimeout(req.timer);
    this.pending.delete(message.requestId);

    if (message.success) {
      req.resolve(message.data);
    } else {
      req.reject(
        new VibeDesignError(
          (message.error?.code as ErrorCode) || ErrorCode.INTERNAL_ERROR,
          message.error?.message || 'Unknown error',
          message.error?.details
        )
      );
    }
  }

  private handleChunk(message: ChunkMessage): void {
    let req = this.pending.get(message.requestId);
    if (!req) return;

    if (!req.chunks) {
      req.chunks = new Map();
      req.totalChunks = message.totalChunks;
    }

    req.chunks.set(message.chunkIndex, message.data);

    // Check if all chunks received
    if (req.chunks.size === req.totalChunks) {
      clearTimeout(req.timer);
      this.pending.delete(message.requestId);

      // Reassemble in order
      const parts: string[] = [];
      for (let i = 0; i < req.totalChunks!; i++) {
        const part = req.chunks.get(i);
        if (!part) {
          req.reject(VibeDesignError.chunkError(`Missing chunk ${i}`));
          return;
        }
        parts.push(part);
      }
      const assembled = parts.join('');
      // Try to parse as JSON (e.g. screenshot/export results with { base64, format, size }),
      // fall back to raw string if not valid JSON.
      try {
        req.resolve(JSON.parse(assembled));
      } catch {
        req.resolve(assembled);
      }
    }
  }

  private handleProgress(message: ProgressMessage): void {
    // Log progress but don't expose to MCP tool output
    console.error(`[Progress] ${message.current}/${message.total}${message.message ? ': ' + message.message : ''}`);
  }

  private send(data: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  private rejectAllPending(error: VibeDesignError): void {
    for (const [id, req] of this.pending) {
      clearTimeout(req.timer);
      req.reject(error);
    }
    this.pending.clear();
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
    this.rejectAllPending(VibeDesignError.disconnected('Transport closing'));
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  get isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}
