import type { ZodRawShape } from 'zod';
import type { ToolDefinition, ToolResult } from './tools/define-tool.js';
import { allTools } from './tools/index.js';

/**
 * Get all tools with result transforms for binary content.
 *
 * Overrides:
 * - get_screenshot: return base64 inline as image content
 * - export_nodes: return base64 inline as image content (SVG as text)
 */
export function getTools(): ToolDefinition<ZodRawShape>[] {
  return allTools.map((tool) => {
    if (tool.name === 'get_screenshot') {
      return {
        ...tool,
        transformResult: (result: unknown): ToolResult => {
          const { base64, format, size } = result as { base64: string; format: string; size: number };
          const mimeType = `image/${format.toLowerCase()}`;
          return {
            content: [
              { type: 'image' as const, data: base64, mimeType },
              { type: 'text' as const, text: `Screenshot captured (${size} bytes, ${format}).` },
            ],
          };
        },
      };
    }

    if (tool.name === 'export_nodes') {
      return {
        ...tool,
        transformResult: (result: unknown): ToolResult => {
          const { data, format, size } = result as { data: string; format: string; size: number };

          if (format === 'SVG') {
            return { content: [{ type: 'text' as const, text: data }] };
          }

          const mimeMap: Record<string, string> = {
            PNG: 'image/png', JPEG: 'image/jpeg', WEBP: 'image/webp', PDF: 'application/pdf',
          };
          const mimeType = mimeMap[format] ?? 'application/octet-stream';

          return {
            content: [
              { type: 'image' as const, data, mimeType },
              { type: 'text' as const, text: `Exported ${format} (${size} bytes).` },
            ],
          };
        },
      };
    }

    return tool;
  });
}
