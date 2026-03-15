import { z } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import { CommandType } from '../../shared/types.js';

/**
 * Canvas operation tools: find_empty_space_on_canvas, search_all_unique_properties, replace_all_matching_properties
 */
export const canvasTools: ToolDefinition<ZodRawShape>[] = [
  // ── find_empty_space_on_canvas ─────────────────
  {
    name: 'find_empty_space_on_canvas',
    description: `Find empty space on the canvas in a Figma file for a given direction and desired size.

If nodeId is provided, finds space around that specific node.
If nodeId is omitted, finds space around the entire canvas content.`,
    schema: {
      direction: z.enum(['top', 'right', 'bottom', 'left']).describe('The direction to search for empty space relative to the node'),
      width: z.number().describe('The width of the required empty space'),
      height: z.number().describe('The height of the required empty space'),
      padding: z.number().describe('The minimum padding distance from other elements'),
      nodeId: z.string().optional().describe('Optional starting point node ID to find space around. If omitted, the empty space will be found around the canvas content.'),
    },
    command: CommandType.FIND_EMPTY_SPACE_ON_CANVAS,
  },

  // ── search_all_unique_properties ───────────────
  {
    name: 'search_all_unique_properties',
    description: 'Recursively search for all unique properties on the entire node tree on provided parent ids.',
    schema: {
      parents: z.array(z.string()).describe('IDs of all parent nodes to search'),
      properties: z.array(z.enum([
        'fillColor', 'textColor', 'strokeColor', 'strokeThickness',
        'cornerRadius', 'padding', 'gap', 'fontSize', 'fontFamily', 'fontWeight',
      ])).describe('List of properties to search for'),
    },
    command: CommandType.SEARCH_ALL_UNIQUE_PROPERTIES,
    transformParams: (params) => {
      // MCP uses parents, plugin expects parentIds
      const { parents, ...rest } = params;
      return { ...rest, parentIds: parents };
    },
  },

  // ── replace_all_matching_properties ────────────
  {
    name: 'replace_all_matching_properties',
    description: 'Recursively replace all matching properties on the entire node tree on provided parent ids.',
    schema: {
      parents: z.array(z.string()).describe('IDs of all parent nodes to search'),
      properties: z.object({
        fillColor: z.array(z.object({
          from: z.string().describe('Color value to match'),
          to: z.string().describe('Replacement color value'),
        })).optional(),
        textColor: z.array(z.object({
          from: z.string().describe('Color value to match'),
          to: z.string().describe('Replacement color value'),
        })).optional(),
        strokeColor: z.array(z.object({
          from: z.string().describe('Color value to match'),
          to: z.string().describe('Replacement color value'),
        })).optional(),
        strokeThickness: z.array(z.object({
          from: z.string().describe('Thickness value to match'),
          to: z.string().describe('Replacement thickness value'),
        })).optional(),
        cornerRadius: z.array(z.object({
          from: z.string().describe('Radius value to match'),
          to: z.string().describe('Replacement radius value'),
        })).optional(),
        padding: z.array(z.object({
          from: z.string().describe('Padding value to match'),
          to: z.string().describe('Replacement padding value'),
        })).optional(),
        gap: z.array(z.object({
          from: z.string().describe('Gap value to match'),
          to: z.string().describe('Replacement gap value'),
        })).optional(),
        fontSize: z.array(z.object({
          from: z.string().describe('Font size to match'),
          to: z.string().describe('Replacement font size'),
        })).optional(),
        fontFamily: z.array(z.object({
          from: z.string().describe('Font family to match'),
          to: z.string().describe('Replacement font family'),
        })).optional(),
        fontWeight: z.array(z.object({
          from: z.string().describe('Font weight to match'),
          to: z.string().describe('Replacement font weight'),
        })).optional(),
      }).describe('List of replacements for each property'),
    },
    command: CommandType.REPLACE_ALL_MATCHING_PROPERTIES,
    transformParams: (params) => {
      // MCP uses parents, plugin expects parentIds
      const { parents, ...rest } = params;
      return { ...rest, parentIds: parents };
    },
  },
];
