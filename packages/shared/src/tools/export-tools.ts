import { z } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import { CommandType } from '../types.js';
import { EXPORT_TIMEOUT } from '../constants.js';

/**
 * Export & viewport tools: export_nodes, set_viewport
 *
 * Note: export_nodes has no transformResult here — each package (local/cloud) provides
 * its own version (local saves to disk, cloud returns inline).
 */
export const exportTools: ToolDefinition<ZodRawShape>[] = [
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
    // transformResult: provided by each package (local saves to file, cloud returns inline)
  },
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
