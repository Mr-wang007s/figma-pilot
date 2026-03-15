import { z } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import { CommandType } from '@figma-pilot/shared';

/**
 * Canvas operation tools: find_empty_space_on_canvas, search_all_unique_properties, replace_all_matching_properties
 */
export const canvasTools: ToolDefinition<ZodRawShape>[] = [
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
      const { parents, ...rest } = params;
      return { ...rest, parentIds: parents };
    },
  },
  {
    name: 'replace_all_matching_properties',
    description: 'Recursively replace all matching properties on the entire node tree on provided parent ids.',
    schema: {
      parents: z.array(z.string()).describe('IDs of all parent nodes to search'),
      properties: z.object({
        fillColor: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        textColor: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        strokeColor: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        strokeThickness: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        cornerRadius: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        padding: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        gap: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        fontSize: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        fontFamily: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
        fontWeight: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      }).describe('List of replacements for each property'),
    },
    command: CommandType.REPLACE_ALL_MATCHING_PROPERTIES,
    transformParams: (params) => {
      const { parents, ...rest } = params;
      return { ...rest, parentIds: parents };
    },
  },
];
