import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { ZodRawShape } from 'zod';
import type { ToolDefinition, ToolResult } from '@figma-pilot/shared';
import { allTools } from '@figma-pilot/shared';

/** Save base64 image to a temp file and return its path */
function saveToTempFile(base64: string, prefix: string, format: string): string {
  const dir = join(tmpdir(), `figma-pilot-${prefix}`);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const ext = format.toLowerCase();
  const filename = `${prefix}-${Date.now()}.${ext}`;
  const filePath = join(dir, filename);
  writeFileSync(filePath, Buffer.from(base64, 'base64'));
  return filePath;
}

/**
 * Get tools with local-specific overrides.
 *
 * The base definitions come from @figma-pilot/shared.
 * Local overrides:
 * - get_screenshot: save to temp file + return image content
 * - export_nodes: save to temp file + return image content
 */
export function getLocalTools(): ToolDefinition<ZodRawShape>[] {
  return allTools.map((tool) => {
    // Override get_screenshot: save to disk + return image
    if (tool.name === 'get_screenshot') {
      return {
        ...tool,
        transformResult: (result: unknown): ToolResult => {
          const { base64, format, size } = result as { base64: string; format: string; size: number };
          const mimeType = `image/${format.toLowerCase()}`;

          let filePath: string | undefined;
          try {
            filePath = saveToTempFile(base64, 'screenshots', format);
          } catch {
            // Ignore file-save errors; image content is still returned below
          }

          return {
            content: [
              { type: 'image' as const, data: base64, mimeType },
              {
                type: 'text' as const,
                text: filePath
                  ? `Screenshot captured (${size} bytes, ${format}). Saved to: ${filePath}`
                  : `Screenshot captured (${size} bytes, ${format}).`,
              },
            ],
          };
        },
      };
    }

    // Override export_nodes: save to disk + return image/text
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

          let filePath: string | undefined;
          try {
            filePath = saveToTempFile(data, 'exports', format);
          } catch {
            // Ignore file-save errors
          }

          return {
            content: [
              { type: 'image' as const, data, mimeType },
              {
                type: 'text' as const,
                text: filePath
                  ? `Exported ${format} (${size} bytes). Saved to: ${filePath}`
                  : `Exported ${format} (${size} bytes).`,
              },
            ],
          };
        },
      };
    }

    // All other tools: use shared definition as-is
    return tool;
  });
}
