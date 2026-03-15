import type { ZodRawShape } from 'zod';
import type { ToolDefinition, ToolResult } from '@figma-pilot/shared';
import { allTools } from '@figma-pilot/shared';

/**
 * Get tools with cloud-specific overrides.
 *
 * The base definitions come from @figma-pilot/shared.
 * Cloud overrides:
 * - get_screenshot: return base64 inline (no file system writes)
 * - export_nodes: return base64 inline (no file system writes)
 */
export function getCloudTools(): ToolDefinition<ZodRawShape>[] {
  return allTools.map((tool) => {
    // Override get_screenshot: return image inline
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

    // Override export_nodes: return inline (no file writes)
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

    // All other tools: use shared definition as-is
    return tool;
  });
}
