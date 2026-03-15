import type { ZodRawShape } from 'zod';
import type { CommandType } from '@figma-pilot/shared';

/**
 * Result content types matching MCP SDK's CallToolResult.
 * Re-defined here to avoid requiring @modelcontextprotocol/sdk as a shared dependency.
 */
export interface ToolResultContent {
  type: 'text' | 'image';
  text?: string;
  data?: string;
  mimeType?: string;
}

export interface ToolResult {
  content: ToolResultContent[];
  isError?: boolean;
}

/**
 * Universal tool definition shared between local and cloud packages.
 * Transport-agnostic — neither WsTransport nor BridgeService is referenced.
 */
export interface ToolDefinition<T extends ZodRawShape = ZodRawShape> {
  name: string;
  description: string;
  schema: T;
  command: CommandType;
  timeout?: number;
  /** Map MCP-facing param names to plugin-facing param names */
  transformParams?: (params: Record<string, unknown>) => Record<string, unknown>;
  /**
   * Convert raw plugin response into MCP tool result.
   * If not provided, defaultTransformResult is used (JSON text).
   */
  transformResult?: (result: unknown) => ToolResult;
}

/** Default result transformer: JSON-serialize everything as text */
export function defaultTransformResult(result: unknown): ToolResult {
  return {
    content: [
      {
        type: 'text' as const,
        text: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
      },
    ],
  };
}
