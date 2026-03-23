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

export class VibeDesignError extends Error {
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'VibeDesignError';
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

  static disconnected(message = 'Plugin is not connected'): VibeDesignError {
    return new VibeDesignError(ErrorCode.DISCONNECTED, message);
  }

  static timeout(message = 'Operation timed out'): VibeDesignError {
    return new VibeDesignError(ErrorCode.TIMEOUT, message);
  }

  static figmaError(message: string, details?: unknown): VibeDesignError {
    return new VibeDesignError(ErrorCode.FIGMA_ERROR, message, details);
  }

  static notFound(nodeId: string): VibeDesignError {
    return new VibeDesignError(ErrorCode.NOT_FOUND, `Node not found: ${nodeId}`, { nodeId });
  }

  static chunkError(message: string): VibeDesignError {
    return new VibeDesignError(ErrorCode.CHUNK_ERROR, message);
  }

  static parseError(message: string, details?: unknown): VibeDesignError {
    return new VibeDesignError(ErrorCode.PARSE_ERROR, message, details);
  }

  static invalidParams(message: string, details?: unknown): VibeDesignError {
    return new VibeDesignError(ErrorCode.INVALID_PARAMS, message, details);
  }

  static internal(message: string, details?: unknown): VibeDesignError {
    return new VibeDesignError(ErrorCode.INTERNAL_ERROR, message, details);
  }

  static exportTooLarge(size: number, maxSize: number): VibeDesignError {
    return new VibeDesignError(
      ErrorCode.EXPORT_TOO_LARGE,
      `Export size (${(size / 1024 / 1024).toFixed(1)}MB) exceeds maximum (${(maxSize / 1024 / 1024).toFixed(1)}MB). Try reducing scale or selecting a smaller subtree.`,
      { size, maxSize }
    );
  }
}
