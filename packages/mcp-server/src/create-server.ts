import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ZodRawShape } from 'zod';
import { VERSION, VibeDesignError } from '@vibe-design/shared';
import type { ToolDefinition } from './tools/define-tool.js';
import { defaultTransformResult } from './tools/define-tool.js';
import { SERVER_INSTRUCTIONS } from './instructions.js';
import type { CommandSender } from './command-sender.js';
import type { SkillRegistry } from './skills/index.js';
import { createSkillTools } from './tools/skill-tools.js';

export interface CreateServerOptions {
  /** Tool definitions (use getTools or allTools) */
  tools: ToolDefinition<ZodRawShape>[];
  /** Transport-agnostic command sender */
  sender: CommandSender;
  /** Optional: called before each tool invocation (e.g. token refresh) */
  onBeforeToolCall?: (toolName: string) => void;
  /** Optional: SkillRegistry for list_skills / activate_skill tools */
  skillRegistry?: SkillRegistry;
}

/**
 * Create a fully-configured McpServer with all Figma tools registered.
 *
 * The caller provides:
 *   - tools: which tool set to use (typically getTools())
 *   - sender: how to send commands to the Figma Plugin
 *   - skillRegistry: optional SkillRegistry for skill tools
 */
export function createVibeDesignServer(options: CreateServerOptions): McpServer {
  const { tools, sender, onBeforeToolCall, skillRegistry } = options;

  const server = new McpServer(
    { name: 'vibe-design', version: VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  // Register standard Figma tools (routed via CommandSender → Plugin)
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
            error instanceof VibeDesignError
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

  // Register skill tools if a registry is provided (handled locally, not via Plugin)
  if (skillRegistry) {
    const skillTools = createSkillTools(skillRegistry);

    for (const tool of skillTools) {
      server.tool(
        tool.name,
        tool.description,
        tool.schema,
        async (params: Record<string, unknown>): Promise<CallToolResult> => {
          try {
            onBeforeToolCall?.(tool.name);

            if (tool.name === 'list_skills') {
              const transformResult = tool.transformResult ?? defaultTransformResult;
              return transformResult(null) as CallToolResult;
            }

            if (tool.name === 'activate_skill') {
              const id = params.id as string;
              const activated = await skillRegistry.activate(id, sender);
              const response = {
                instructions: activated.skill.instructions,
                designContext: activated.designContext ?? null,
                skill: {
                  id: activated.skill.id,
                  name: activated.skill.name,
                  description: activated.skill.description,
                },
              };
              return {
                content: [{ type: 'text' as const, text: JSON.stringify(response, null, 2) }],
              };
            }

            return {
              content: [{ type: 'text' as const, text: `Unknown skill tool: ${tool.name}` }],
              isError: true,
            };
          } catch (error) {
            const errMsg = error instanceof Error ? error.message : String(error);
            return {
              content: [{ type: 'text' as const, text: `Error: ${errMsg}` }],
              isError: true,
            };
          }
        },
      );
    }
  }

  return server;
}
