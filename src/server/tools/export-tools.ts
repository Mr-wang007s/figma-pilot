import { z } from 'zod';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import { CommandType } from '../../shared/types.js';
import { EXPORT_TIMEOUT } from '../../shared/constants.js';

/** Save base64 binary data to a temp file and return its path */
function saveExportToFile(base64: string, format: string): string {
  const dir = join(tmpdir(), 'vibe-design-exports');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const ext = format.toLowerCase();
  const filename = `export-${Date.now()}.${ext}`;
  const filePath = join(dir, filename);
  writeFileSync(filePath, Buffer.from(base64, 'base64'));
  return filePath;
}

/**
 * Export & viewport tools: export_nodes, set_viewport
 */
export const exportTools: ToolDefinition<ZodRawShape>[] = [
  // ── export_nodes ───────────────────────────────
  {
    name: 'export_nodes',
    description: `Export nodes to image files in PNG/JPEG/WEBP/PDF formats.

- Takes an array of node IDs and exports each one as a separate image file.
- Supports PNG, JPEG, WEBP and PDF formats.
- Returns the file paths or base64 data of exported images.
- Uses 2x scale and 4096 max resolution for high-quality exports.
- For PDF, all nodes are combined into a single multi-page document.`,
    schema: {
      nodeIds: z.array(z.string()).describe('Array of node IDs to export'),
      format: z.enum(['PNG', 'JPEG', 'WEBP', 'SVG', 'PDF']).optional().default('PNG').describe('Export format (default: PNG)'),
      scale: z.number().optional().default(2).describe('Export scale factor (default: 2). Not applicable to PDF.'),
      quality: z.number().optional().describe('Export quality for JPEG and WEBP (1-100). Defaults to 95 for JPEG, 100 (lossless) for WEBP.'),
    },
    command: CommandType.EXPORT_NODES,
    timeout: EXPORT_TIMEOUT,
    transformResult: (result) => {
      const { data, format, size } = result as { data: string; format: string; size: number };

      // SVG is text-based, return as text content
      if (format === 'SVG') {
        return {
          content: [
            { type: 'text' as const, text: data },
          ],
        };
      }

      // Binary formats → MCP ImageContent + saved file
      const mimeMap: Record<string, string> = {
        PNG: 'image/png',
        JPEG: 'image/jpeg',
        WEBP: 'image/webp',
        PDF: 'application/pdf',
      };
      const mimeType = mimeMap[format] ?? 'application/octet-stream';

      // Save to temp file so clients that don't render ImageContent can still access it
      let filePath: string | undefined;
      try {
        filePath = saveExportToFile(data, format);
      } catch {
        // Ignore file-save errors; image content is still returned below
      }

      return {
        content: [
          {
            type: 'image' as const,
            data,
            mimeType,
          },
          {
            type: 'text' as const,
            text: filePath
              ? `Exported ${format} (${size} bytes). Saved to: ${filePath}`
              : `Exported ${format} (${size} bytes).`,
          },
        ],
      };
    },
  },

  // ── set_viewport ───────────────────────────────
  {
    name: 'set_viewport',
    description: `Set the viewport position and zoom level, or zoom to fit a specific node.`,
    schema: {
      x: z.number().optional().describe('Viewport X position'),
      y: z.number().optional().describe('Viewport Y position'),
      zoom: z.number().optional().describe('Zoom level (0.01 to 256)'),
      nodeId: z.string().optional().describe('Zoom to fit this node (overrides x/y/zoom)'),
    },
    command: CommandType.SET_VIEWPORT,
  },
];
