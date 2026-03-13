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
          const result = await transport.sendCommand(tool.command, params, tool.timeout);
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
