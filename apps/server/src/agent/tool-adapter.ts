import type { ZodRawShape } from 'zod';
import type { CommandSender, ToolDefinition, ToolResult } from '@vibe-design/mcp-server';
import { toFunctionDefinitions } from '@vibe-design/mcp-server';
import { defaultTransformResult } from '@vibe-design/mcp-server';
import type { FunctionDefinition, ToolCallInfo } from '@vibe-design/shared';

/**
 * Adapts existing ToolDefinitions for the Agent module.
 *
 * Responsibilities:
 * 1. Convert Zod ToolDefinitions → LLM FunctionDefinition[] (JSON Schema)
 * 2. Execute tool calls by routing LLM tool_call → CommandSender.sendCommand
 */

/**
 * Convert all tools to LLM function definitions (JSON Schema format).
 * Cached at module level since tools are static.
 */
let cachedDefinitions: FunctionDefinition[] | null = null;

export function getFunctionDefinitions(tools: ToolDefinition<ZodRawShape>[]): FunctionDefinition[] {
  if (!cachedDefinitions) {
    cachedDefinitions = toFunctionDefinitions(tools);
  }
  return cachedDefinitions;
}

/**
 * Execute a single tool call from the LLM.
 *
 * Flow:
 * 1. Parse the LLM's tool_call arguments (JSON string)
 * 2. Find the matching ToolDefinition by name
 * 3. Apply transformParams if defined
 * 4. Send the command via CommandSender
 * 5. Apply transformResult to format the response
 */
export async function executeToolCall(
  sender: CommandSender,
  toolCall: ToolCallInfo,
  tools: ToolDefinition<ZodRawShape>[],
): Promise<ToolResult> {
  const tool = tools.find((t) => t.name === toolCall.function.name);
  if (!tool) {
    return {
      content: [{ type: 'text', text: `Unknown tool: ${toolCall.function.name}` }],
      isError: true,
    };
  }

  let params: Record<string, unknown>;
  try {
    params = JSON.parse(toolCall.function.arguments) as Record<string, unknown>;
  } catch {
    return {
      content: [{ type: 'text', text: `Failed to parse tool arguments: ${toolCall.function.arguments}` }],
      isError: true,
    };
  }

  // Apply parameter transform if defined (e.g. MCP param names → Plugin param names)
  const transformedParams = tool.transformParams ? tool.transformParams(params) : params;

  try {
    const result = await sender.sendCommand(tool.command, transformedParams, tool.timeout);
    const transformResult = tool.transformResult ?? defaultTransformResult;
    return transformResult(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: 'text', text: `Tool execution error: ${message}` }],
      isError: true,
    };
  }
}

/**
 * Convert a ToolResult to a plain text string for inclusion in chat messages.
 */
export function toolResultToText(result: ToolResult): string {
  return result.content
    .map((item) => {
      if (item.type === 'text') return item.text ?? '';
      if (item.type === 'image') return `[Image: ${item.mimeType ?? 'unknown'}]`;
      return '';
    })
    .filter(Boolean)
    .join('\n');
}
