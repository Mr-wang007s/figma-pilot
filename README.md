# figma-pilot

AI-driven Figma design control via the Model Context Protocol (MCP).

figma-pilot lets AI agents (Claude Code, Cursor, etc.) programmatically read, create, and modify Figma designs through a set of 14 high-level MCP tools.

## Architecture

```
AI Agent (Claude Code / Cursor / etc.)
  | stdio (MCP Protocol)
MCP Server (src/server/)
  | WebSocket client
WebSocket Relay (src/relay/, port 3055)
  | WebSocket server
Figma Plugin (src/plugin/)
  | Figma Plugin API
Figma Canvas
```

Three independently-runnable processes communicate over WebSocket with channel-based routing. The relay decouples the MCP server and Figma plugin lifecycles - either side can restart without losing the other.

## Quick Start

### Prerequisites

- Node.js >= 18
- Figma Desktop app

### Build

```bash
npm install
npm run build
```

### Run

**Option 1: Start script**

```bash
npm start
# or: bash scripts/start.sh
```

This starts the relay, then prints instructions for connecting the MCP server and Figma plugin.

**Option 2: Manual start**

```bash
# Terminal 1: Start the relay
node dist/relay/index.js

# Terminal 2: MCP server (used by AI agent, not run manually)
# Configure your AI tool to run: node dist/server/index.js
```

**Option 3: Dev mode (auto-rebuild on changes)**

```bash
npm run dev
```

### Connect the Figma Plugin

1. Open Figma Desktop
2. Go to **Plugins > Development > Import plugin from manifest...**
3. Select `dist/plugin/manifest.json`
4. Run the plugin from the Plugins menu
5. The plugin UI will connect to `ws://localhost:3055` automatically

### Configure Your AI Tool

Add figma-pilot as an MCP server in your AI tool's configuration:

**Claude Code** (`~/.claude.json` or project settings):

```json
{
  "mcpServers": {
    "figma-pilot": {
      "command": "node",
      "args": ["/path/to/figma-pilot/dist/server/index.js"],
      "env": {
        "FIGMA_PILOT_PORT": "3055",
        "FIGMA_PILOT_CHANNEL": "default"
      }
    }
  }
}
```

## MCP Tools

### Design (Write)

| Tool | Description |
|------|-------------|
| `batch_design` | Batch insert/update/replace/move/delete/clone operations using DSL syntax |
| `set_variables` | Create, update, or delete design variables and collections |
| `replace_matching_properties` | Global find-and-replace for design properties |
| `set_viewport` | Set viewport position/zoom or zoom to a node |

### Query (Read)

| Tool | Description |
|------|-------------|
| `batch_get` | Search nodes by pattern and/or read by ID with depth control |
| `get_editor_state` | Current page, selection, viewport, file info |
| `get_variables` | All variable collections and values |
| `get_local_styles` | Local paint, text, effect, and grid styles |
| `get_local_components` | Local components and their property definitions |

### Analysis (Read)

| Tool | Description |
|------|-------------|
| `get_screenshot` | PNG screenshot of any node (base64) |
| `snapshot_layout` | Layout analysis with overlap/clipping detection |
| `search_unique_properties` | Audit unique colors, fonts, spacing values |
| `find_empty_space` | Find empty canvas area in a direction |

### Export (Read)

| Tool | Description |
|------|-------------|
| `export_node` | Export as PNG, SVG, or PDF with scale control |

## batch_design DSL

The `batch_design` tool accepts a DSL string where each line is an operation:

```
frame1=I(body, {type: "FRAME", x: 0, y: 0, width: 400, height: 300, name: "Card"})
rect1=I(frame1, {type: "RECTANGLE", width: 400, height: 200, fills: [{type: "SOLID", color: {r: 0.95, g: 0.95, b: 0.95}}]})
text1=I(frame1, {type: "TEXT", x: 20, y: 220, content: "Hello World", fontSize: 24})
U(text1, {fontFamily: "Inter", fontWeight: 700})
D(oldNodeId)
copy1=C(existingNodeId)
M(copy1, {parentId: frame1, index: 0})
```

**Operations:**

| Op | Name | Description |
|----|------|-------------|
| `I(parent, props)` | Insert | Create a new node under parent |
| `U(target, props)` | Update | Modify properties of existing node |
| `R(target, props)` | Replace | Delete and recreate a node |
| `M(target, props)` | Move | Move node to new parent/position |
| `D(target)` | Delete | Remove a node |
| `C(target)` | Clone | Duplicate a node |
| `IMG(target, url)` | Image | Set image fill from URL |

- `body` refers to the current page root
- Bindings (`name=OP(...)`) can be referenced by subsequent operations
- Max 25 operations per call
- Operations roll back on failure

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `FIGMA_PILOT_PORT` | `3055` | WebSocket relay port |
| `FIGMA_PILOT_CHANNEL` | `default` | Channel ID for routing |

## Project Structure

```
figma-pilot/
├── src/
│   ├── shared/           # Types, constants, protocol, errors
│   ├── server/           # MCP server + 14 tool definitions
│   │   ├── tools/        # Tool schemas and registration
│   │   └── transport.ts  # WebSocket client to relay
│   ├── relay/            # WebSocket relay server
│   │   ├── channel.ts    # Channel-based routing
│   │   ├── heartbeat.ts  # Connection health monitoring
│   │   └── router.ts     # Message routing logic
│   └── plugin/           # Figma plugin
│       ├── handlers/     # 10 command handler modules
│       ├── utils/        # Color, traversal, serializer, DSL parser
│       ├── code.ts       # Plugin sandbox entry
│       ├── ui.html       # Plugin UI (WebSocket bridge)
│       └── manifest.json # Figma plugin manifest
├── scripts/
│   ├── start.sh          # Production start script
│   ├── dev.ts            # Dev mode with file watching
│   └── build-plugin.js   # esbuild config for plugin
├── dist/                 # Build output
├── package.json
├── tsconfig.json
└── tsup.config.ts
```

## Development

```bash
# Dev mode (watches for changes, auto-rebuilds)
npm run dev

# Manual builds
npm run build          # Build everything
npm run build:server   # Build server + relay only
npm run build:plugin   # Build plugin only

# Type checking
npm run typecheck
```

## License

MIT
