import type { Message, ResponseMessage, ChunkMessage, ProgressMessage } from '@figma-pilot/shared';
import { FigmaPilotError, ErrorCode } from '@figma-pilot/shared';

/**
 * A pending request awaiting a response from the Figma plugin.
 */
export interface PendingRequest {
  resolve: (data: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  chunks?: Map<number, string>;
  totalChunks?: number;
}

/**
 * Manages pending command requests and routes incoming plugin messages
 * (RESPONSE / CHUNK / PROGRESS / ERROR) to the correct pending promise.
 *
 * Used by local (WsTransport) and cloud (BridgeService).
 */
export class PendingRequestManager {
  private readonly pending = new Map<string, PendingRequest>();

  /** Optional progress callback (e.g. for logging). */
  onProgress?: (message: ProgressMessage) => void;

  /**
   * Register a new pending request.
   */
  register(requestId: string, resolve: (data: unknown) => void, reject: (error: Error) => void, timeoutMs: number, command: string): void {
    const timer = setTimeout(() => {
      this.pending.delete(requestId);
      reject(new FigmaPilotError(ErrorCode.TIMEOUT, `Command ${command} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    this.pending.set(requestId, { resolve, reject, timer });
  }

  /**
   * Route a parsed plugin message to the appropriate handler.
   */
  handleMessage(message: Message): void {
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
        // Channel confirmations — ignore at this level
        break;
      case 'ERROR': {
        const errMsg = message as { requestId?: string; error: { code: string; message: string } };
        if (errMsg.requestId && this.pending.has(errMsg.requestId)) {
          const req = this.pending.get(errMsg.requestId)!;
          clearTimeout(req.timer);
          this.pending.delete(errMsg.requestId);
          req.reject(new FigmaPilotError(errMsg.error.code as ErrorCode, errMsg.error.message));
        }
        break;
      }
    }
  }

  /**
   * Reject all pending requests (e.g. on disconnect).
   */
  rejectAll(error: FigmaPilotError): void {
    for (const [id, req] of this.pending) {
      clearTimeout(req.timer);
      req.reject(error);
    }
    this.pending.clear();
  }

  get size(): number {
    return this.pending.size;
  }

  // ── Private handlers ───────────────────────────

  private handleResponse(message: ResponseMessage): void {
    const req = this.pending.get(message.requestId);
    if (!req) return;

    clearTimeout(req.timer);
    this.pending.delete(message.requestId);

    if (message.success) {
      req.resolve(message.data);
    } else {
      req.reject(
        new FigmaPilotError(
          (message.error?.code as ErrorCode) || ErrorCode.INTERNAL_ERROR,
          message.error?.message || 'Unknown error',
          message.error?.details,
        ),
      );
    }
  }

  private handleChunk(message: ChunkMessage): void {
    const req = this.pending.get(message.requestId);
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
          req.reject(FigmaPilotError.chunkError(`Missing chunk ${i}`));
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
    if (this.onProgress) {
      this.onProgress(message);
    }
  }
}
