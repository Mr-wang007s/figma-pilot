import { Logger } from '@nestjs/common';
import type { ZodRawShape } from 'zod';
import type { CommandSender, ToolDefinition, ToolResult } from '@vibe-design/mcp-server';
import { toFunctionDefinitions } from '@vibe-design/mcp-server';
import { defaultTransformResult } from '@vibe-design/mcp-server';
import type { FunctionDefinition, ToolCallInfo } from '@vibe-design/shared';

const logger = new Logger('ToolAdapter');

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
  logger.log(`executeToolCall: tool=${toolCall.function.name} id=${toolCall.id}`);
  logger.debug(`  raw arguments (${typeof toolCall.function.arguments})[${toolCall.function.arguments.length}]: ${JSON.stringify(toolCall.function.arguments)}`);

  const tool = tools.find((t) => t.name === toolCall.function.name);
  if (!tool) {
    logger.warn(`  unknown tool: ${toolCall.function.name}`);
    return {
      content: [{ type: 'text', text: `Unknown tool: ${toolCall.function.name}` }],
      isError: true,
    };
  }

  let params: Record<string, unknown>;
  try {
    // Defensive: treat empty/whitespace-only arguments as empty object
    // Many LLMs send "" for tools with no required parameters
    const rawArgs = toolCall.function.arguments.trim() || '{}';
    params = JSON.parse(rawArgs) as Record<string, unknown>;
    logger.debug(`  parsed params: ${JSON.stringify(params)}`);
  } catch (parseError) {
    const errMsg = parseError instanceof Error ? parseError.message : String(parseError);
    logger.error(`  JSON.parse FAILED: ${errMsg}`);
    logger.error(`  raw arguments repr: ${JSON.stringify(toolCall.function.arguments)}`);
    logger.error(`  raw arguments charCodes[0..20]: ${[...toolCall.function.arguments].slice(0, 20).map((c) => c.charCodeAt(0)).join(',')}`);
    return {
      content: [{ type: 'text', text: `Failed to parse tool arguments: ${JSON.stringify(toolCall.function.arguments)}` }],
      isError: true,
    };
  }

  // Apply parameter transform if defined (e.g. MCP param names → Plugin param names)
  const transformedParams = tool.transformParams ? tool.transformParams(params) : params;

  try {
    logger.log(`  sending command: ${tool.command}`);
    const result = await sender.sendCommand(tool.command, transformedParams, tool.timeout);
    logger.log(`  command success: ${tool.command}`);
    const transformResult = tool.transformResult ?? defaultTransformResult;
    return transformResult(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`  command FAILED: ${tool.command} — ${message}`);
    return {
      content: [{ type: 'text', text: `Tool execution error: ${message}` }],
      isError: true,
    };
  }
}

/**
 * Convert a ToolResult to a plain text string for inclusion in chat messages.
 * Large results are automatically summarized to preserve context window space.
 */
export function toolResultToText(result: ToolResult): string {
  const full = result.content
    .map((item) => {
      if (item.type === 'text') return item.text ?? '';
      if (item.type === 'image') return `[Image: ${item.mimeType ?? 'unknown'}]`;
      return '';
    })
    .filter(Boolean)
    .join('\n');

  // Compress large results to avoid context window explosion during multi-turn iterations
  if (full.length > 4000) {
    return summarizeLargeResult(full);
  }
  return full;
}

/**
 * Summarize a large tool result to keep essential information while reducing token usage.
 * Preserves: node IDs, error messages, operation counts.
 * Removes: full property dumps, verbose node trees.
 */
function summarizeLargeResult(text: string): string {
  try {
    const data = JSON.parse(text);

    // batch_design result: keep nodeIds and operation count, trim node details
    if (data.results && Array.isArray(data.results)) {
      const summary = {
        operationCount: data.operationCount ?? data.results.length,
        results: data.results.map((r: Record<string, unknown>) => ({
          line: r.line,
          binding: r.binding,
          nodeId: r.nodeId,
          nodeType: r.nodeType,
          error: r.error,
        })),
        // Keep first 2 nodes with shallow info, skip the rest
        nodesSummary: `${data.nodes?.length ?? 0} node(s) returned (details truncated to save context)`,
      };
      return JSON.stringify(summary, null, 2);
    }

    // batch_get result: trim deep node trees
    if (data.nodes && Array.isArray(data.nodes) && text.length > 4000) {
      const summary = {
        nodeCount: data.nodes.length,
        nodes: data.nodes.map((n: Record<string, unknown>) => ({
          id: n.id,
          name: n.name,
          type: n.type,
          childCount: n.childCount ?? (Array.isArray(n.children) ? (n.children as unknown[]).length : 0),
        })),
      };
      return JSON.stringify(summary, null, 2);
    }

    // Fallback: truncate with indicator
    return text.substring(0, 3500) + '\n\n... (truncated, ' + text.length + ' chars total)';
  } catch {
    // Not JSON — simple truncation
    return text.substring(0, 3500) + '\n\n... (truncated, ' + text.length + ' chars total)';
  }
}
