import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ZodRawShape } from 'zod';
import type { WsTransport } from './transport.js';
import type { ToolDefinition } from '@figma-pilot/shared';
import { FigmaPilotError, defaultTransformResult } from '@figma-pilot/shared';

/**
 * Register all tool definitions on a McpServer, binding each to the WsTransport.
 */
export function registerFigmaTools(
  server: McpServer,
  transport: WsTransport,
  tools: ToolDefinition<ZodRawShape>[],
): void {
  for (const tool of tools) {
    const transformResult = tool.transformResult ?? defaultTransformResult;

    server.tool(
      tool.name,
      tool.description,
      tool.schema,
      async (params: Record<string, unknown>): Promise<CallToolResult> => {
        try {
          const transformedParams = tool.transformParams ? tool.transformParams(params) : params;
          const result = await transport.sendCommand(tool.command, transformedParams, tool.timeout);
          // ToolResult is structurally compatible with CallToolResult
          return transformResult(result) as CallToolResult;
        } catch (error) {
          const errMsg = error instanceof FigmaPilotError
            ? `[${error.code}] ${error.message}`
            : String(error);
          return {
            content: [{ type: 'text' as const, text: `Error: ${errMsg}` }],
            isError: true,
          };
        }
      },
    );
  }
}
