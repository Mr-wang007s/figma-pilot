import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { z, ZodRawShape } from 'zod';
import type { WsTransport } from '../transport.js';
import { CommandType } from '../../shared/types.js';
import { FigmaPilotError } from '../../shared/errors.js';

export interface ToolDefinition<T extends ZodRawShape> {
  name: string;
  description: string;
  schema: T;
  command: CommandType;
  timeout?: number;
  /** Optional parameter transformer: maps MCP-facing param names to plugin-facing param names */
  transformParams?: (params: Record<string, unknown>) => Record<string, unknown>;
}

export function registerFigmaTools(
  server: McpServer,
  transport: WsTransport,
  tools: ToolDefinition<ZodRawShape>[]
): void {
  for (const tool of tools) {
    server.tool(
      tool.name,
      tool.description,
      tool.schema,
      async (params: Record<string, unknown>) => {
        try {
          const transformedParams = tool.transformParams ? tool.transformParams(params) : params;
          const result = await transport.sendCommand(tool.command, transformedParams, tool.timeout);
          return {
            content: [
              {
                type: 'text' as const,
                text: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
              },
            ],
          };
        } catch (error) {
          const errMsg = error instanceof FigmaPilotError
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
