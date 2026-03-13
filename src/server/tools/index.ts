import { z } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import { CommandType } from '../../shared/types.js';
import { EXPORT_TIMEOUT } from '../../shared/constants.js';

export const allTools: ToolDefinition<ZodRawShape>[] = [
  // 1. batch_design
  {
    name: 'batch_design',
    description: 'Batch execute design operations using DSL syntax. Operations: I(insert), U(update), R(replace), M(move), D(delete), C(clone), IMG(set image). Max 25 operations per call.',
    schema: {
      operations: z.string().describe('DSL operations string, one per line. Format: [binding=]OP(args)'),
    },
    command: CommandType.BATCH_DESIGN,
  },
  // 2. batch_get
  {
    name: 'batch_get',
    description: 'Search nodes by pattern and/or read nodes by ID. Supports depth control, instance resolution, and variable resolution.',
    schema: {
      patterns: z.array(z.object({
        type: z.string().optional().describe('Node type filter (FRAME, TEXT, COMPONENT, etc.)'),
        name: z.string().optional().describe('Name regex pattern'),
        visible: z.boolean().optional().describe('Visibility filter'),
        locked: z.boolean().optional().describe('Lock state filter'),
      })).optional().describe('Search patterns'),
      nodeIds: z.array(z.string()).optional().describe('Node IDs to read directly'),
      parentId: z.string().optional().describe('Limit search to this subtree'),
      searchDepth: z.number().optional().describe('Max depth for pattern search'),
      readDepth: z.number().optional().default(1).describe('Depth for serializing matched/read nodes (default 1, max 10)'),
      resolveInstances: z.boolean().optional().default(false).describe('Expand component instances'),
      resolveVariables: z.boolean().optional().default(false).describe('Resolve variable bindings to values'),
    },
    command: CommandType.BATCH_GET,
  },
  // 3. get_screenshot
  {
    name: 'get_screenshot',
    description: 'Capture a PNG screenshot of a node. Returns base64-encoded image data.',
    schema: {
      nodeId: z.string().describe('ID of the node to screenshot'),
      scale: z.number().optional().default(1).describe('Export scale (0.5 to 4)'),
    },
    command: CommandType.GET_SCREENSHOT,
    timeout: EXPORT_TIMEOUT,
  },
  // 4. snapshot_layout
  {
    name: 'snapshot_layout',
    description: 'Analyze layout structure of a node subtree. Detects overlaps, clipping, misalignment, and overflow issues.',
    schema: {
      nodeId: z.string().describe('ID of the root node to analyze'),
      problemsOnly: z.boolean().optional().default(false).describe('Only return nodes with layout problems'),
    },
    command: CommandType.SNAPSHOT_LAYOUT,
  },
  // 5. get_editor_state
  {
    name: 'get_editor_state',
    description: 'Get current Figma editor state: active page, selection, file info, and viewport bounds.',
    schema: {},
    command: CommandType.GET_EDITOR_STATE,
  },
  // 6. get_variables
  {
    name: 'get_variables',
    description: 'Get all variable collections, variables, and modes defined in the file (Design Tokens).',
    schema: {},
    command: CommandType.GET_VARIABLES,
  },
  // 7. set_variables
  {
    name: 'set_variables',
    description: 'Create, update, or delete variables and variable collections.',
    schema: {
      operations: z.array(z.object({
        action: z.enum(['create', 'update', 'delete']).describe('Operation type'),
        collectionName: z.string().optional().describe('Collection name'),
        collectionId: z.string().optional().describe('Collection ID (for update/delete)'),
        variableName: z.string().optional().describe('Variable name'),
        variableId: z.string().optional().describe('Variable ID (for update/delete)'),
        variableType: z.enum(['COLOR', 'FLOAT', 'STRING', 'BOOLEAN']).optional().describe('Variable type'),
        value: z.unknown().optional().describe('Variable value'),
        modeName: z.string().optional().describe('Mode name for the value'),
      })).describe('Array of variable operations'),
    },
    command: CommandType.SET_VARIABLES,
  },
  // 8. get_local_styles
  {
    name: 'get_local_styles',
    description: 'Get all local paint, text, effect, and grid styles defined in the file.',
    schema: {},
    command: CommandType.GET_LOCAL_STYLES,
  },
  // 9. get_local_components
  {
    name: 'get_local_components',
    description: 'Get all local components and component sets with their property definitions.',
    schema: {},
    command: CommandType.GET_LOCAL_COMPONENTS,
  },
  // 10. find_empty_space
  {
    name: 'find_empty_space',
    description: 'Find an empty area on the canvas in a specified direction.',
    schema: {
      direction: z.enum(['top', 'right', 'bottom', 'left']).describe('Direction to search'),
      width: z.number().describe('Required width'),
      height: z.number().describe('Required height'),
      padding: z.number().optional().default(100).describe('Min padding from other nodes'),
      nodeId: z.string().optional().describe('Search relative to this node (default: all canvas content)'),
    },
    command: CommandType.FIND_EMPTY_SPACE,
  },
  // 11. search_unique_properties
  {
    name: 'search_unique_properties',
    description: 'Recursively search a node tree for all unique property values (color audit, font audit, etc.).',
    schema: {
      parentIds: z.array(z.string()).describe('Root node IDs to search within'),
      properties: z.array(z.enum([
        'fillColor', 'textColor', 'strokeColor', 'strokeThickness',
        'cornerRadius', 'padding', 'gap', 'fontSize', 'fontFamily', 'fontWeight',
      ])).describe('Properties to collect unique values for'),
    },
    command: CommandType.SEARCH_UNIQUE_PROPERTIES,
  },
  // 12. replace_matching_properties
  {
    name: 'replace_matching_properties',
    description: 'Recursively find and replace matching property values across node trees (global style replacement).',
    schema: {
      parentIds: z.array(z.string()).describe('Root node IDs to process'),
      properties: z.record(
        z.array(z.object({
          from: z.string().describe('Value to match'),
          to: z.string().describe('Replacement value'),
        }))
      ).describe('Map of property names to replacement pairs'),
    },
    command: CommandType.REPLACE_MATCHING_PROPERTIES,
  },
  // 13. export_node
  {
    name: 'export_node',
    description: 'Export a node as PNG, SVG, or PDF with configurable scale.',
    schema: {
      nodeId: z.string().describe('ID of the node to export'),
      format: z.enum(['PNG', 'SVG', 'PDF']).describe('Export format'),
      scale: z.number().optional().default(1).describe('Export scale (1-4, default 1)'),
    },
    command: CommandType.EXPORT_NODE,
    timeout: EXPORT_TIMEOUT,
  },
  // 14. set_viewport
  {
    name: 'set_viewport',
    description: 'Set the viewport position and zoom level, or zoom to fit a specific node.',
    schema: {
      x: z.number().optional().describe('Viewport X position'),
      y: z.number().optional().describe('Viewport Y position'),
      zoom: z.number().optional().describe('Zoom level (0.01 to 256)'),
      nodeId: z.string().optional().describe('Zoom to fit this node (overrides x/y/zoom)'),
    },
    command: CommandType.SET_VIEWPORT,
  },
];
