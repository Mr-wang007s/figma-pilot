/**
 * Server-level instructions sent to the MCP client during initialization.
 * Describes available tools and recommended usage patterns.
 *
 * Shared between local and cloud packages.
 */
export const SERVER_INSTRUCTIONS = `The figma-pilot MCP server provides tools for reading and writing to Figma designs, giving you the ability to be an expert design generator and validator for web and mobile applications.

- IMPORTANT: Make sure to ONLY use the figma-pilot MCP tools when reading or searching contents of Figma files (batch_get) and making changes inside Figma files (batch_design).
- IMPORTANT: Always follow the tool definitions and formats for the figma-pilot MCP tools.

Available tools:
- "get_editor_state()": Start with this tool to understand the current Figma file, the current user selection and other essential context information.
- "batch_get(patterns, nodeIds)": Retrieve nodes by searching for matching patterns or by reading node ids in batches. Use this for discovering and understanding Figma files.
- "batch_design(operations)": Execute multiple insert/copy/update/replace/move/delete/image operations in a single call. IMPORTANT: MAKE SURE TO FOLLOW THE OPERATION SYNTAX DEFINED IN THE TOOL'S DESCRIPTION. Aim for maximum 25 operations per call. Available operations:
\t- Insert: foo=I("parent", { ... })
\t- Copy: baz=C("nodeid", "parent", { ...})
\t- Replace: foo2=R("nodeid1/nodeid2", {...})
\t- Update: U(foo+"/nodeid", {...})
\t- Delete: D("dfFAeg2")
\t- Move: M("nodeid3", "parent", 2)
\t- Set image: IMG("baz", "ai", "...")
- "snapshot_layout": Check the current layout structure. Use this tool to examine computed layout rectangles of each node, to decide where to insert new nodes.
- "get_screenshot": Returns a screenshot of a node. Use this tool to periodically validate design visually.
- "get_variables": Extract the current state of variables and themes.
- "set_variables": Add or update variables.
- "get_local_styles": Get all local paint, text, effect, and grid styles defined in the file.
- "get_local_components": Get all local components and component sets with their property definitions.
- "find_empty_space_on_canvas": Find empty space on the canvas for a given direction and desired size.
- "search_all_unique_properties": Recursively search for all unique properties on the entire node tree on provided parent ids.
- "replace_all_matching_properties": Recursively replace all matching properties on the entire node tree on provided parent ids.
- "export_nodes": Export nodes to images in PNG/JPEG/WEBP/SVG/PDF formats.
- "set_viewport": Set the viewport position and zoom level, or zoom to fit a specific node.`;
