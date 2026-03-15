import { z } from 'zod';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { CommandType } from '../../shared/types.js';
import { EXPORT_TIMEOUT } from '../../shared/constants.js';

/** Save base64 image to a temp file and return its path */
function saveScreenshotToFile(base64: string, format: string): string {
  const dir = join(tmpdir(), 'figma-pilot-screenshots');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const ext = format.toLowerCase();
  const filename = `screenshot-${Date.now()}.${ext}`;
  const filePath = join(dir, filename);
  writeFileSync(filePath, Buffer.from(base64, 'base64'));
  return filePath;
}

/**
 * Read / query tools: batch_get, get_screenshot, snapshot_layout, get_editor_state
 */
export const readTools: ToolDefinition<ZodRawShape>[] = [
  // ── batch_get ──────────────────────────────────
  {
    name: 'batch_get',
    description: `Retrieve nodes by searching for matching patterns and by node ids in batches.

- IMPORTANT: Combine multiple search patterns and node ID searches into one call.
- IMPORTANT: When you want to perform multiple searches and node id reads after another, combine them into one call.
- If neither patterns nor nodeIds is specified, returns the top-level children of the document.
- When using design system components, AVOID reading each component one-by-one. Instead list all of the available components in a single tool call.
- To list components of a design system, search for reusable nodes inside the design systems frame.
- Use this tool in the beginning to list components of a design system or design kit to understand its available components.
- This tool will return the searched nodes and its direct children. Use searchDepth to define how many levels to search in.
- Be careful using readDepth > 3, because it can return large amounts of data overflowing the context. Prefer using low numbers.
- Path geometry is abbreviated by default; set includePathGeometry=true for full geometry data.
- Set resolveVariables=true to see computed values instead of variable references.

Traversing large documents:
1. Start by reading top-level nodes, or nodes you already know the IDs of to understand overall structure
2. Decide if the nodes you have already read are sufficient for your task
3. If you need more data and you see "..." for children, make new read calls with those specific child IDs

## Example

To search for the reusable components in the design system:
{
  "patterns": [{ "reusable": true }],
  "readDepth": 2,
  "searchDepth": 3
}`,
    schema: {
      patterns: z.array(z.object({
        type: z.string().optional().describe('Node type filter (FRAME, TEXT, COMPONENT, etc.)'),
        name: z.string().optional().describe('Only return nodes whose name matches this Regex pattern'),
        visible: z.boolean().optional().describe('Visibility filter'),
        locked: z.boolean().optional().describe('Lock state filter'),
        reusable: z.boolean().optional().describe('Only return nodes with reusable equal to this value'),
      })).optional().describe('List of search patterns'),
      nodeIds: z.array(z.string()).optional().describe('Array of node IDs to read. Prefer reading multiple node IDs to read at once rather than separately.'),
      parentId: z.string().optional().describe('Parent node ID to search within. If omitted, will search the whole document.'),
      searchDepth: z.number().optional().describe('Limit how deep the search should descend in the node tree. If omitted, the search is unlimited in depth.'),
      readDepth: z.number().optional().default(1).describe('Limit how deep to descend in the node tree for a read node. If omitted, set to 1, meaning only the node itself is returned and its direct children.'),
      resolveInstances: z.boolean().optional().default(false).describe('If true, ref nodes won\'t appear in the output; component instances will be fully expanded.'),
      resolveVariables: z.boolean().optional().default(false).describe('If true, node properties bound to variables will show computed values instead of variable references.'),
      includePathGeometry: z.boolean().optional().describe('By default the geometry property of path nodes is replaced with "...". Pass true for full geometry data.'),
    },
    command: CommandType.BATCH_GET,
  },

  // ── get_screenshot ─────────────────────────────
  {
    name: 'get_screenshot',
    description: `Capture a PNG screenshot of a node. Returns base64-encoded image data.

Usage:
- IMPORTANT: Always analyze the returned screenshot image to make sure that the generated result looks correct, satisfies the design requirements and doesn't contain any visual errors, glitches or misalignment.
- IMPORTANT: Think carefully after you received a screenshot to detect any possible design issues or inconsistencies in the generated design.
- Use this tool to get a screenshot image representation of specific nodes, frames or other elements based on their IDs. This is useful to verify and compare the generated layout with the original design.
- You can also use this tool to check elements and design system components, to verify their layout and look.`,
    schema: {
      nodeId: z.string().describe('The ID of the node to get a screenshot of'),
      scale: z.number().optional().default(1).describe('Export scale (0.5 to 4)'),
    },
    command: CommandType.GET_SCREENSHOT,
    timeout: EXPORT_TIMEOUT,
    transformResult: (result): CallToolResult => {
      const { base64, format, size } = result as { base64: string; format: string; size: number };
      const mimeType = `image/${format.toLowerCase()}`;

      // Save to temp file so clients that don't render ImageContent can still access it
      let filePath: string | undefined;
      try {
        filePath = saveScreenshotToFile(base64, format);
      } catch {
        // Ignore file-save errors; image content is still returned below
      }

      return {
        content: [
          {
            type: 'image' as const,
            data: base64,
            mimeType,
          },
          {
            type: 'text' as const,
            text: filePath
              ? `Screenshot captured (${size} bytes, ${format}). Saved to: ${filePath}`
              : `Screenshot captured (${size} bytes, ${format}).`,
          },
        ],
      };
    },
  },

  // ── snapshot_layout ────────────────────────────
  {
    name: 'snapshot_layout',
    description: `Check the current layout structure of a Figma file.

Returns a lightweight layout tree with:
- Node identity (id, name, type)
- Absolute bounding box (canvas coordinates) and relative position
- Auto-layout properties (mode, padding, gap, alignment)
- Clip/overflow status and constraints
- Text content (for TEXT nodes) and component references (for INSTANCE nodes)
- Layout problems (overlapping siblings, clipped overflow)

Key behaviors:
- maxDepth=0: target node fully expanded, children shown as position/size stubs. Useful for finding space on the canvas.
- maxDepth=1 (default): target node + children fully expanded, grandchildren as stubs.
- If parentId is omitted, scans the current page.
- Use problemsOnly=true to only get overlap/overflow issues.`,
    schema: {
      parentId: z.string().optional().describe('Root node ID for the layout snapshot. If omitted, uses the current page.'),
      maxDepth: z.number().optional().describe('How deep to fully expand children (0 = target only with child stubs, 1 = default). Deeper values return more data.'),
      problemsOnly: z.boolean().optional().default(false).describe('Only return layout problems (overlaps, overflows) without the full tree.'),
    },
    command: CommandType.SNAPSHOT_LAYOUT,
    transformParams: (params) => {
      // MCP uses parentId, plugin expects nodeId
      const { parentId, ...rest } = params;
      if (parentId !== undefined) {
        return { ...rest, nodeId: parentId };
      }
      return rest;
    },
  },

  // ── get_editor_state ───────────────────────────
  {
    name: 'get_editor_state',
    description: `Get the currently active Figma editor state, the current user selection and other essential design information to get started on a design task.`,
    schema: {
      include_schema: z.boolean().optional().default(true).describe('Include additional schema information. Set to false if already loaded in this conversation.'),
    },
    command: CommandType.GET_EDITOR_STATE,
  },
];
