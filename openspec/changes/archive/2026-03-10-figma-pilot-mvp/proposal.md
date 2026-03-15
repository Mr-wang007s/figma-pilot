## Why

AI coding assistants (Claude Code, Cursor, etc.) lack the ability to directly manipulate design tools like Figma. Designers and developers switch contexts between text-based prompts and visual design tools, creating friction. Pencil.dev has proven this is viable but is a closed SaaS. We need an open-source, self-hosted MCP server that lets any AI agent read, create, and modify Figma designs programmatically through a local Figma Plugin + WebSocket relay architecture.

## What Changes

- New MCP server (`vibe-design`) exposing 14 high-level tools for AI-driven Figma design
- New WebSocket relay server for channel-based message routing between MCP server and Figma plugin
- New Figma plugin (code.ts + ui.html) that executes Figma API commands received via WebSocket
- Shared protocol layer defining command/response message types, chunking, and error codes
- Custom DSL parser for batch design operations (I/U/R/M/D/C/IMG syntax)
- Build toolchain: tsup for server/relay ESM output, esbuild for Figma plugin bundling

## Capabilities

### New Capabilities
- `mcp-server`: MCP server skeleton with stdio transport, 14 tool registrations, and WebSocket client transport to relay
- `ws-relay`: WebSocket relay server with channel management, message routing, heartbeat, and reconnection logic
- `figma-plugin`: Figma plugin (manifest + code.ts sandbox + ui.html WS bridge) that receives commands and executes Figma API
- `shared-protocol`: Shared TypeScript types for messages (COMMAND/RESPONSE/ERROR/CHUNK/PROGRESS/HEARTBEAT/CHANNEL), error codes, and constants
- `batch-design`: Core write tool â€?DSL parser (I/U/R/M/D/C/IMG operations) and Figma API execution engine with rollback support
- `batch-get`: Core read tool â€?pattern-based search and nodeId bulk read with depth control and node serialization
- `screenshot-layout`: Screenshot capture (get_screenshot) and layout analysis (snapshot_layout) with problem detection
- `editor-viewport`: Editor state query (get_editor_state) and viewport control (set_viewport)
- `variables-styles`: Variable/theme CRUD (get_variables/set_variables) and local style/component queries (get_local_styles/get_local_components)
- `canvas-properties`: Canvas empty space finder (find_empty_space), property auditing (search_unique_properties), and bulk property replacement (replace_matching_properties)
- `export-node`: Multi-format node export (PNG/SVG/PDF) with scale parameter support
- `chunk-transport`: Large data chunking strategy for base64 payloads exceeding WebSocket message limits

### Modified Capabilities

(None - this is a greenfield project)

## Impact

- **New npm package**: `vibe-design` published to npm with `bin` entry for CLI startup
- **New Figma plugin**: Distributed via local dev install or Figma Community
- **Dependencies**: `@modelcontextprotocol/sdk@^1.27.1`, `zod@^3.25`, `ws`, `tsup`, `esbuild`, `typescript`
- **Runtime**: Must work on both Node.js (>=18) and Bun
- **Network**: Relay listens on configurable port (default 3055); plugin connects via WebSocket from Figma sandbox
- **No existing code affected**: Entirely new project at `/data/workspace/vibe-design/`
