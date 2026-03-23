## 1. Project Scaffolding

- [x] 1.1 Initialize package.json with name "vibe-design", type "module", bin entry, and dependencies (@modelcontextprotocol/sdk, zod, ws, uuid)
- [x] 1.2 Create tsconfig.json with strict mode, ESM target, path aliases for src/*
- [x] 1.3 Create tsup.config.ts for server and relay ESM builds (two entry points)
- [x] 1.4 Create scripts/build-plugin.ts using esbuild to bundle plugin code.ts into single code.js
- [x] 1.5 Create .gitignore (node_modules, dist, *.js in plugin output)
- [x] 1.6 Verify `npm run build` compiles server, relay, and plugin without errors

## 2. Shared Protocol and Types

- [x] 2.1 Create src/shared/protocol.ts â€?Message, CommandMessage, ResponseMessage, ChunkMessage, ProgressMessage, ChannelMessage, HeartbeatMessage interfaces
- [x] 2.2 Create src/shared/types.ts â€?CommandType enum (14 commands), FigmaNodeType enum, serialized node types
- [x] 2.3 Create src/shared/errors.ts â€?ErrorCode enum (DISCONNECTED, TIMEOUT, FIGMA_ERROR, NOT_FOUND, CHUNK_ERROR, PARSE_ERROR, INVALID_PARAMS, INTERNAL_ERROR), VibeDesignError class
- [x] 2.4 Create src/shared/constants.ts â€?DEFAULT_TIMEOUT, EXPORT_TIMEOUT, MAX_CHUNK_SIZE, MAX_EXPORT_SIZE, MAX_BATCH_OPERATIONS, DEFAULT_READ_DEPTH, MAX_READ_DEPTH, HEARTBEAT_INTERVAL, DEFAULT_RELAY_PORT
- [x] 2.5 Create src/shared/index.ts barrel export

## 3. WebSocket Relay Server

- [x] 3.1 Create src/relay/index.ts â€?HTTP server on configurable port, WebSocket upgrade, GET /health endpoint
- [x] 3.2 Create src/relay/channel.ts â€?Channel class managing client sets, join/leave/list operations, role tracking (server vs plugin)
- [x] 3.3 Create src/relay/router.ts â€?Message routing: COMMAND from serverâ†’plugin, RESPONSE/CHUNK/PROGRESS from pluginâ†’server, within same channel only
- [x] 3.4 Create src/relay/heartbeat.ts â€?Ping/pong every 15s, terminate unresponsive clients after 30s
- [ ] 3.5 Integration test: two WS clients connect, join same channel, exchange COMMANDâ†’RESPONSE messages

## 4. MCP Server Skeleton and Transport

- [x] 4.1 Create src/server/transport.ts â€?WsTransport class: connect to relay, join channel, send commands, correlate responses by requestId, handle timeout, reconnect with exponential backoff
- [x] 4.2 Create src/server/tools/define-tool.ts â€?defineFigmaTool() helper that wraps server.tool() with Zod schema, sends command via WsTransport, returns response
- [x] 4.3 Create src/server/index.ts â€?Create McpServer, register all 14 tools (stub implementations), start stdio transport, connect WsTransport to relay
- [ ] 4.4 Verify MCP Inspector lists all 14 tools with correct schemas

## 5. Figma Plugin Skeleton

- [x] 5.1 Create src/plugin/manifest.json â€?id, name, main "code.js", ui "ui.html", networkAccess for localhost
- [x] 5.2 Create src/plugin/ui.html â€?WebSocket connection to relay, postMessage bridge to code.ts, connection status display, reconnect button
- [x] 5.3 Create src/plugin/code.ts â€?Listen for postMessage from ui.html, command handler registry, dispatch to handlers, send response back via postMessage
- [x] 5.4 Create src/plugin/handlers/index.ts â€?Handler registry mapping CommandType to handler functions
- [ ] 5.5 Verify plugin loads in Figma, connects to relay, echo command round-trip works

## 6. Core Read Tool: batch_get

- [x] 6.1 Create src/plugin/utils/serializer.ts â€?serializeNode() with depth control, field whitelist per node type, circular reference detection (ID-ref replacement)
- [x] 6.2 Create src/plugin/utils/traversal.ts â€?traverseTree() with depth limit, matchPattern() for type/name(regex)/visible/locked matching
- [x] 6.3 Create src/plugin/handlers/batch-get.ts â€?Pattern search across document/subtree, nodeId bulk read, depth control, resolveInstances/resolveVariables flags
- [x] 6.4 Create src/server/tools/batch-get.ts â€?Zod schema for patterns/nodeIds/parentId/searchDepth/readDepth/resolveInstances/resolveVariables, tool registration
- [ ] 6.5 Test: pattern search returns matching nodes, nodeId read returns correct JSON, non-existent ID returns NOT_FOUND entry

## 7. Editor State and Viewport

- [x] 7.1 Create src/plugin/handlers/editor.ts â€?getEditorState: current page, selection, file name, viewport bounds; setViewport: x/y/zoom or zoom-to-node
- [x] 7.2 Create src/server/tools/editor.ts â€?Zod schemas and tool registrations for get_editor_state and set_viewport
- [ ] 7.3 Test: get_editor_state returns page info and selection, set_viewport changes viewport

## 8. Styles, Components, and Variables Query

- [x] 8.1 Create src/plugin/handlers/styles.ts â€?getLocalStyles: iterate figma.getLocalPaintStyles/TextStyles/EffectStyles/GridStyles, serialize; getLocalComponents: iterate figma.root.findAll for COMPONENT/COMPONENT_SET, extract property definitions
- [x] 8.2 Create src/plugin/handlers/variables.ts â€?getVariables: iterate variable collections, modes, serialize variable values per mode
- [x] 8.3 Create src/server/tools/styles.ts â€?Zod schemas and tool registrations for get_local_styles and get_local_components
- [x] 8.4 Create src/server/tools/variables.ts â€?Zod schema and tool registration for get_variables
- [ ] 8.5 Test: styles/components/variables queries return correct data structures

## 9. DSL Parser

- [x] 9.1 Create src/plugin/utils/dsl-parser.ts â€?parseBatchDSL(): line-by-line parsing of `[binding=]OP(args)` format, whitelist I/U/R/M/D/C/IMG
- [x] 9.2 Implement binding resolution: track bindings map, resolve `body` to current page, resolve user-defined bindings to created node IDs
- [x] 9.3 Implement JSON-like argument parsing for props objects (support nested objects, arrays, strings, numbers, booleans)
- [x] 9.4 Error handling: report line number, expected format, unrecognized function names
- [ ] 9.5 Unit tests: parse each operation type, binding references, syntax errors, edge cases (empty lines, comments)

## 10. Core Write Tool: batch_design

- [x] 10.1 Create src/plugin/handlers/batch-design.ts â€?Execute parsed operations: Iâ†’figma.createXXX, Uâ†’setProps, Râ†’remove+create, Mâ†’insertChild, Dâ†’remove, Câ†’clone, IMGâ†’createImage
- [x] 10.2 Implement font loading: before TEXT operations call figma.loadFontAsync(), catch failures and return available font list
- [x] 10.3 Implement batch limit validation (max 25 operations)
- [x] 10.4 Implement rollback on failure: track executed operations, undo on error
- [x] 10.5 Implement progress reporting: send PROGRESS messages every 5 operations
- [x] 10.6 Create src/server/tools/batch-design.ts â€?Zod schema for operations string, tool registration
- [ ] 10.7 Test: insert frame+rect+text, update props, move node, delete node, clone, font failure handling, rollback on error

## 11. Screenshot and Layout Analysis

- [x] 11.1 Create src/plugin/handlers/screenshot.ts â€?Find node by ID, call node.exportAsync({format:"PNG"}), encode as base64, chunk if > MAX_CHUNK_SIZE
- [x] 11.2 Create src/plugin/handlers/layout.ts â€?Analyze layout structure: positions, sizes, auto-layout config, constraints; problemsOnly mode: detect overlap/clipping/misalignment
- [x] 11.3 Create src/server/tools/screenshot.ts â€?Zod schema for nodeId, tool registration for get_screenshot
- [x] 11.4 Create src/server/tools/layout.ts â€?Zod schema for nodeId + problemsOnly, tool registration for snapshot_layout
- [ ] 11.5 Test: screenshot returns base64 PNG, layout analysis returns structure, problemsOnly filters correctly

## 12. Canvas and Property Tools

- [x] 12.1 Create src/plugin/handlers/canvas.ts â€?find_empty_space: scan node bounding boxes in target direction, compute available position with padding
- [x] 12.2 Create src/plugin/handlers/properties.ts â€?search_unique_properties: recursive traversal collecting unique values per property; replace_matching_properties: recursive find-and-replace with font loading for text props
- [x] 12.3 Create src/plugin/utils/color.ts â€?hexâ†”RGB conversion, color comparison with tolerance
- [x] 12.4 Create src/server/tools/canvas.ts â€?Zod schema for direction/width/height/padding/nodeId, tool registration
- [x] 12.5 Create src/server/tools/properties.ts â€?Zod schemas for search and replace tools, tool registrations
- [ ] 12.6 Test: find_empty_space returns valid coordinates, property search returns unique values, replace updates matching nodes

## 13. Export and Variables Mutation

- [x] 13.1 Create src/plugin/handlers/export.ts â€?export_node: call node.exportAsync with format (PNG/SVG/PDF) and scale, enforce MAX_EXPORT_SIZE, chunk large outputs
- [x] 13.2 Create src/server/tools/export.ts â€?Zod schema for nodeId/format/scale, tool registration
- [x] 13.3 Extend src/plugin/handlers/variables.ts â€?set_variables: create/update/delete variables and collections
- [x] 13.4 Extend src/server/tools/variables.ts â€?Zod schema and tool registration for set_variables
- [ ] 13.5 Test: PNG/SVG/PDF export at various scales, variable CRUD operations

## 14. Chunk Transport Layer

- [x] 14.1 Implement chunking in plugin: when response base64 exceeds MAX_CHUNK_SIZE, split into CHUNK messages with chunkIndex/totalChunks
- [x] 14.2 Implement chunk reassembly in server transport: collect CHUNK messages by requestId, concatenate in order, deliver on completion
- [x] 14.3 Implement chunk timeout: if not all chunks received within DEFAULT_TIMEOUT, reject with CHUNK_ERROR
- [ ] 14.4 Test: 1.5MB payload correctly splits into chunks, reassembles, and missing chunk triggers CHUNK_ERROR

## 15. Error Handling and Reconnection Hardening

- [x] 15.1 Server transport: reject all pending requests on disconnect, exponential backoff reconnection (1sâ†?0s max), re-join channel on reconnect
- [x] 15.2 Plugin ui.html: reconnection with exponential backoff, visual status indicator (connected/disconnected/reconnecting), manual reconnect button
- [x] 15.3 Relay: clean up channel membership on client disconnect, log connection events
- [x] 15.4 All handlers: consistent error wrapping using VibeDesignError, never throw unhandled exceptions
- [ ] 15.5 Test: disconnect/reconnect scenarios, pending request rejection, channel cleanup

## 16. Build, Scripts, and Documentation

- [x] 16.1 Create scripts/start.sh â€?Start relay server and MCP server, handle SIGTERM for cleanup
- [x] 16.2 Create scripts/dev.ts â€?Development mode: watch server/relay with tsup, watch plugin with esbuild, auto-restart relay
- [x] 16.3 Finalize package.json scripts: build, dev, start, build:plugin, clean
- [x] 16.4 Create README.md â€?Project overview, architecture diagram, installation, usage with Claude Code/Cursor, MCP config example, plugin install guide
- [x] 16.5 Full build verification: clean install â†?build â†?start relay â†?MCP Inspector connects and lists 14 tools
