export enum ErrorCode {
  DISCONNECTED = 'DISCONNECTED',
  TIMEOUT = 'TIMEOUT',
  FIGMA_ERROR = 'FIGMA_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  CHUNK_ERROR = 'CHUNK_ERROR',
  PARSE_ERROR = 'PARSE_ERROR',
  INVALID_PARAMS = 'INVALID_PARAMS',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  EXPORT_TOO_LARGE = 'EXPORT_TOO_LARGE',
}

export class FigmaPilotError extends Error {
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'FigmaPilotError';
    this.code = code;
    this.details = details;
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
    };
  }

  static disconnected(message = 'Plugin is not connected'): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.DISCONNECTED, message);
  }

  static timeout(message = 'Operation timed out'): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.TIMEOUT, message);
  }

  static figmaError(message: string, details?: unknown): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.FIGMA_ERROR, message, details);
  }

  static notFound(nodeId: string): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.NOT_FOUND, `Node not found: ${nodeId}`, { nodeId });
  }

  static chunkError(message: string): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.CHUNK_ERROR, message);
  }

  static parseError(message: string, details?: unknown): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.PARSE_ERROR, message, details);
  }

  static invalidParams(message: string, details?: unknown): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.INVALID_PARAMS, message, details);
  }

  static internal(message: string, details?: unknown): FigmaPilotError {
    return new FigmaPilotError(ErrorCode.INTERNAL_ERROR, message, details);
  }

  static exportTooLarge(size: number, maxSize: number): FigmaPilotError {
    return new FigmaPilotError(
      ErrorCode.EXPORT_TOO_LARGE,
      `Export size (${(size / 1024 / 1024).toFixed(1)}MB) exceeds maximum (${(maxSize / 1024 / 1024).toFixed(1)}MB). Try reducing scale or selecting a smaller subtree.`,
      { size, maxSize }
    );
  }
}
