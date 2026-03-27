import type { ZodRawShape } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import { designTools } from './design-tools.js';
import { readTools } from './read-tools.js';
import { styleTools } from './style-tools.js';
import { canvasTools } from './canvas-tools.js';
import { exportTools } from './export-tools.js';

// Re-export individual tool groups for granular access
export { designTools } from './design-tools.js';
export { readTools } from './read-tools.js';
export { styleTools } from './style-tools.js';
export { canvasTools } from './canvas-tools.js';
export { exportTools } from './export-tools.js';
export { ToolDefinition, ToolResult, ToolResultContent, defaultTransformResult } from './define-tool.js';
export { createSkillTools } from './skill-tools.js';

/**
 * All MCP tool definitions, aggregated from domain-specific modules.
 *
 * Domain split:
 *   design-tools  → batch_design
 *   read-tools    → batch_get, get_screenshot, snapshot_layout, get_editor_state
 *   style-tools   → get_variables, set_variables, get_local_styles, get_local_components
 *   canvas-tools  → find_empty_space_on_canvas, search_all_unique_properties, replace_all_matching_properties
 *   export-tools  → export_nodes, set_viewport
 */
export const allTools: ToolDefinition<ZodRawShape>[] = [
  ...designTools,
  ...readTools,
  ...styleTools,
  ...canvasTools,
  ...exportTools,
];
