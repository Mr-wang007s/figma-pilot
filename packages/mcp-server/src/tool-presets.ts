import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { ZodRawShape } from 'zod';
import type { ToolDefinition, ToolResult } from './tools/define-tool.js';
import { allTools } from './tools/index.js';

/** Save base64 data to a temp file and return its path */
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
 * Local overrides:
 * - get_screenshot: save to temp file + return image content
 * - export_nodes: save to temp file + return image content
 */
export function getLocalTools(): ToolDefinition<ZodRawShape>[] {
  return allTools.map((tool) => {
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
            // Ignore file-save errors; image content is still returned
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

    return tool;
  });
}

/**
 * Get tools with cloud-specific overrides.
 *
 * Cloud overrides:
 * - get_screenshot: return base64 inline (no file system writes)
 * - export_nodes: return base64 inline (no file system writes)
 */
export function getCloudTools(): ToolDefinition<ZodRawShape>[] {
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
