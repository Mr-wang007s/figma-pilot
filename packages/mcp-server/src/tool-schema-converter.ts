import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { ZodRawShape } from 'zod';
import type { ToolDefinition } from './tools/define-tool.js';
import type { FunctionDefinition } from '@vibe-design/shared';

/**
 * Convert a single ToolDefinition's Zod schema to an OpenAI-compatible
 * function definition (JSON Schema format).
 *
 * This allows the same ToolDefinition to serve both:
 * - MCP mode: McpServer.tool() registration (Zod native)
 * - Agent mode: LLM function calling (JSON Schema)
 */
export function zodToFunctionSchema(tool: ToolDefinition<ZodRawShape>): FunctionDefinition {
  // Wrap the raw shape into a z.object for JSON Schema conversion
  const zodObject = z.object(tool.schema);
  const jsonSchema = zodToJsonSchema(zodObject, {
    target: 'openApi3',
    $refStrategy: 'none',
  });

  // Remove $schema and other top-level meta properties that LLMs don't need
  const { $schema, ...parameters } = jsonSchema as Record<string, unknown>;

  return {
    name: tool.name,
    description: tool.description,
    parameters: parameters as Record<string, unknown>,
  };
}

/**
 * Convert all ToolDefinitions to LLM function calling definitions.
 * Used by the Agent module to register tools with AI providers.
 */
export function toFunctionDefinitions(tools: ToolDefinition<ZodRawShape>[]): FunctionDefinition[] {
  return tools.map(zodToFunctionSchema);
}
