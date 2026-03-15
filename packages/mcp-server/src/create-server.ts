import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ZodRawShape } from 'zod';
import { VERSION, FigmaPilotError } from '@figma-pilot/shared';
import type { ToolDefinition } from './tools/define-tool.js';
import { defaultTransformResult } from './tools/define-tool.js';
import { SERVER_INSTRUCTIONS } from './instructions.js';
import type { CommandSender } from './command-sender.js';

export interface CreateServerOptions {
  /** Tool definitions (use getLocalTools / getCloudTools or allTools) */
  tools: ToolDefinition<ZodRawShape>[];
  /** Transport-agnostic command sender */
  sender: CommandSender;
  /** Optional: called before each tool invocation (e.g. token refresh) */
  onBeforeToolCall?: (toolName: string) => void;
}

/**
 * Create a fully-configured McpServer with all Figma tools registered.
 *
 * This is the single entry point shared by both local and cloud apps.
 * The caller provides:
 *   - tools: which tool set to use (local overrides vs cloud overrides)
 *   - sender: how to send commands to the Figma Plugin
 */
export function createFigmaPilotServer(options: CreateServerOptions): McpServer {
  const { tools, sender, onBeforeToolCall } = options;

  const server = new McpServer(
    { name: 'figma-pilot', version: VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  for (const tool of tools) {
    const transformResult = tool.transformResult ?? defaultTransformResult;

    server.tool(
      tool.name,
      tool.description,
      tool.schema,
      async (params: Record<string, unknown>): Promise<CallToolResult> => {
        try {
          onBeforeToolCall?.(tool.name);
          const transformedParams = tool.transformParams
            ? tool.transformParams(params)
            : params;
          const result = await sender.sendCommand(
            tool.command,
            transformedParams,
            tool.timeout,
          );
          return transformResult(result) as CallToolResult;
        } catch (error) {
          const errMsg =
            error instanceof FigmaPilotError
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

  return server;
}
