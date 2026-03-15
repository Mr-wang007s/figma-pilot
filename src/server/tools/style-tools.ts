import { z } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import { CommandType } from '../../shared/types.js';

/**
 * Style & variable tools: get_variables, set_variables, get_local_styles, get_local_components
 */
export const styleTools: ToolDefinition<ZodRawShape>[] = [
  // ── get_variables ──────────────────────────────
  {
    name: 'get_variables',
    description: `Get the variables and themes defined in the current Figma file (Design Tokens).

- Use the result of this tool to understand global styling rules associated with the design.
- When generating code from a design, use this tool to get the global styling rules.`,
    schema: {},
    command: CommandType.GET_VARIABLES,
  },

  // ── set_variables ──────────────────────────────
  {
    name: 'set_variables',
    description: `Update the variables and themes defined in the current Figma file.

- Don't specify themes separately! If a variable is using theming, theme axes and values that aren't yet present in the document will be automatically registered.
- IMPORTANT: variable names are arbitrary strings. They don't have to begin with a dollar sign!`,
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

  // ── get_local_styles ───────────────────────────
  {
    name: 'get_local_styles',
    description: 'Get all local paint, text, effect, and grid styles defined in the file.',
    schema: {},
    command: CommandType.GET_LOCAL_STYLES,
  },

  // ── get_local_components ───────────────────────
  {
    name: 'get_local_components',
    description: 'Get all local components and component sets with their property definitions.',
    schema: {},
    command: CommandType.GET_LOCAL_COMPONENTS,
  },
];
