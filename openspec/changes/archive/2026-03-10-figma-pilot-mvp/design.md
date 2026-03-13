# figma-pilot MVP Design

## Context

figma-pilot is a greenfield project to build an open-source MCP (Model Context Protocol) server that enables AI coding assistants (Claude Code, Cursor, etc.) to programmatically read and manipulate Figma designs. The architecture follows a three-layer pattern: **MCP Server <-> WebSocket Relay <-> Figma Plugin**, necessitated by Figma's plugin sandbox model where `code.ts` has no network access and `ui.html` can make WebSocket connections.

The project is inspired by pencil.dev's tool surface design philosophy: few high-powered tools over many fine-grained ones. The MCP server exposes 14 tools covering design CRUD, querying, analysis, variables, styles, export, and viewport control.

**Current state**: No existing codebase. Starting from scratch.

**Constraints**:
- MCP SDK: `@modelcontextprotocol/sdk@^1.27.1` with `server.tool()` API
- Figma plugin sandbox: `code.ts` has no DOM/XHR; `ui.html` has DOM+WebSocket; communication via `postMessage`
- Must support both Node.js (>=18) and Bun runtimes
- Build: tsup for server/relay ESM output, esbuild for plugin bundling (single-file `code.js`)
- Font loading: Must call `figma.loadFontAsync()` before any text mutation
- WebSocket: `ws` library (works in both Node.js and Bun)

## Goals / Non-Goals

**Goals:**
- Provide a fully functional MCP server with 14 tools covering read, write, and analysis of Figma designs
- Implement a robust WebSocket relay with channel-based routing, heartbeat, and reconnection
- Build a Figma plugin that bridges WebSocket messages to Figma API execution
- Design a batch operation DSL (I/U/R/M/D/C/IMG) that reduces MCP round-trips
- Support large payload chunking for screenshots and exports
- Achieve clean separation: shared protocol types -> relay -> server -> plugin

**Non-Goals:**
- Real-time collaborative editing between multiple AI agents on the same document
- Figma REST API integration (we use the Plugin API exclusively)
- SSE transport for MCP (stdio only for MVP)
- Authentication/authorization on the relay (local development focus)
- Figma Community publishing automation (manual process documented in README)
- Design system / style guide generation (pencil.dev's get_guidelines/get_style_guide -- deferred to P2)

## Decisions

### Decision 1: Three-layer architecture (MCP Server -> WS Relay -> Plugin)

**Choice**: Separate relay server instead of direct plugin-to-MCP connection.

**Rationale**: Figma plugins can only make outbound WebSocket connections from `ui.html`. The MCP server runs as a stdio process spawned by the AI client. A relay server decouples their lifecycles -- the plugin can reconnect independently of the MCP server, and vice versa. Channel-based routing allows multiple server instances or plugins to coexist.

**Alternatives considered**:
- Direct HTTP polling from plugin -> too slow, no push capability
- Embedding relay in MCP server -> tighter coupling, harder to debug, plugin reconnection affects MCP stability

### Decision 2: Operation DSL for batch_design (I/U/R/M/D/C/IMG syntax)

**Choice**: Custom DSL with 7 operation functions, parsed line-by-line with binding support.

**Rationale**: Pencil.dev proved this model works -- a compact DSL lets the AI express multiple design operations in a single tool call, reducing MCP round-trips from O(n) to O(1). The DSL is strict (whitelist of 7 functions only), avoiding arbitrary code execution risks.

**Alternatives considered**:
- JSON array of operations -> more verbose, harder for LLMs to generate concisely
- GraphQL-like mutations -> over-engineered for this use case
- Individual MCP tools per operation -> too many round-trips

### Decision 3: tsup for server/relay, esbuild for plugin

**Choice**: Dual build toolchain.

**Rationale**: tsup provides excellent TypeScript-to-ESM compilation with declaration files, ideal for the npm package. Figma plugins require a single `code.js` file with no imports -- esbuild's bundling is perfect for this. The plugin has zero npm dependencies at runtime (all inlined).

**Alternatives considered**:
- Webpack -> slower, more configuration overhead
- tsup for everything -> doesn't handle Figma's single-file requirement well
- Rollup -> viable but esbuild is faster for the plugin's simple bundling needs

### Decision 4: Channel-based routing in relay

**Choice**: Each MCP server + plugin pair joins a shared channel (identified by a channel ID). The relay routes messages only within the same channel.

**Rationale**: Supports multiple independent sessions (different AI clients or different Figma files) on the same relay instance. Channels are lightweight (just a Map of WebSocket connections).

### Decision 5: Chunk strategy for large payloads

**Choice**: Messages exceeding 512KB are split into CHUNK messages (base64 segments). The receiver reassembles them by requestId + chunkIndex.

**Rationale**: WebSocket messages have practical size limits. Screenshots and exports can be several MB. Chunking with a 512KB threshold balances overhead (few chunks for typical payloads) with reliability.

**Alternatives considered**:
- Streaming via WebSocket frames -> more complex, limited browser WS API support
- External file transfer (S3/disk) -> adds infrastructure dependency
- Compression -> helps but doesn't eliminate the need for chunking on very large payloads

### Decision 6: Node serialization with depth control and field whitelist

**Choice**: When serializing Figma nodes to JSON, use a configurable `readDepth` (default 1) and a field whitelist per node type. Circular references are handled by ID-ref replacement.

**Rationale**: Figma documents can have thousands of nodes with deeply nested children. Unrestricted serialization would timeout or produce unusably large payloads. Depth control lets the AI request exactly the detail level needed.

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Plugin WS connection instability in Figma Desktop | Medium | High | Reconnection with exponential backoff (1s->30s max), heartbeat ping/pong every 15s, manual reconnect button in plugin UI |
| Large document serialization timeout | Medium | Medium | Depth limit (default 3), field whitelist, chunking, configurable timeout (default 30s, exports 120s) |
| Font loading failures blocking text operations | Medium | Medium | Catch errors, return available font list, suggest fallback fonts |
| DSL parser edge cases | Medium | Medium | Strict whitelist (7 functions only), comprehensive unit tests, friendly error messages with line numbers |
| batch_design rollback incomplete | Medium | Medium | Use `figma.commitUndo()` for batch boundaries; worst case user can manually Ctrl+Z |
| Relay single point of failure | Low | High | Relay is stateless, easy to restart; health check endpoint at `/health` |
| Memory pressure from large export payloads | Low | Medium | Max total export size 10MB, JPEG for screenshots (smaller), configurable scale limits |

## Migration Plan

Not applicable -- greenfield project. Deployment steps:

1. `npm install -g figma-pilot` (or `npx figma-pilot`)
2. Import plugin into Figma via manifest.json (dev mode)
3. Run `figma-pilot start` (launches relay + MCP server)
4. Configure AI client to use MCP server via stdio

## Open Questions

1. Should the relay support optional TLS for remote usage scenarios? (Deferred -- local-only for MVP)
2. What is the optimal chunk size? Starting with 512KB, may need tuning based on real-world Figma payloads.
3. Should `batch_design` support transactional semantics across multiple batches? (Current: per-batch rollback only)
