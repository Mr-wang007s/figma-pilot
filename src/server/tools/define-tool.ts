import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ZodRawShape } from 'zod';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { WsTransport } from '../transport.js';
import { CommandType } from '../../shared/types.js';
import { VibeDesignError } from '../../shared/errors.js';

export interface ToolDefinition<T extends ZodRawShape> {
  name: string;
  description: string;
  schema: T;
  command: CommandType;
  timeout?: number;
  /** Optional parameter transformer: maps MCP-facing param names to plugin-facing param names */
  transformParams?: (params: Record<string, unknown>) => Record<string, unknown>;
  /**
   * Optional result transformer: converts the raw plugin response into
   * a custom MCP tool result (e.g. returning image content instead of JSON text).
   * If not provided, the result is JSON-serialized as text.
   */
  transformResult?: (result: unknown) => CallToolResult;
}

/** Default result transformer: JSON-serialize everything as text */
function defaultTransformResult(result: unknown): CallToolResult {
  return {
    content: [
      {
        type: 'text' as const,
        text: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
      },
    ],
  };
}

export function registerFigmaTools(
  server: McpServer,
  transport: WsTransport,
  tools: ToolDefinition<ZodRawShape>[]
): void {
  for (const tool of tools) {
    const transformResult = tool.transformResult ?? defaultTransformResult;

    server.tool(
      tool.name,
      tool.description,
      tool.schema,
      async (params: Record<string, unknown>) => {
        try {
          const transformedParams = tool.transformParams ? tool.transformParams(params) : params;
          const result = await transport.sendCommand(tool.command, transformedParams, tool.timeout);
          return transformResult(result);
        } catch (error) {
          const errMsg = error instanceof VibeDesignError
            ? `[${error.code}] ${error.message}`
            : String(error);
          return {
            content: [{ type: 'text' as const, text: `Error: ${errMsg}` }],
            isError: true,
          };
        }
      }
    );
  }
}
