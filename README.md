# vibe-design

AI-driven design control via the Model Context Protocol (MCP).

vibe-design lets AI agents (Claude Code, Cursor, etc.) programmatically read, create, and modify designs through a set of 14 high-level MCP tools. Supports Figma today, with MasterGo, Pixso and more design platforms coming soon.

## Architecture

```
              ┌─────────────────────────────────┐
              │  AI Agent (Claude Code / Cursor) │
              └──────────┬──────────────────────┘
                         │ HTTP SSE (Streamable HTTP)
                         ▼
               ┌──────────────────┐
               │   apps/server    │
               │ (NestJS + MCP +  │
               │  Relay + Token)  │
               └────────┬─────────┘
                        │ wss://host/ws/:token
                        ▼
               ┌──────────────────────────────────────┐
               │           Design Plugin               │
               │    (Figma / MasterGo / Pixso Plugin)  │
               └──────────────────────────────────────┘
```

**单一服务架构** — NestJS 服务同时支持本地开发（`localhost:3000`）和生产环境（Railway 部署），通过 HTTP SSE MCP + WebSocket Relay + Token 认证。

## Quick Start

### Prerequisites

- Node.js >= 18
- Figma Desktop app (or MasterGo / Pixso in the future)

### Build

```bash
npm install
npm run build
```

### Server

```bash
# 开发模式（热重载）
npm run start:dev --workspace=apps/server

# 构建
npm run build --workspace=apps/server

# 生产启动
npm run start --workspace=apps/server
```

**Environment Variables:**

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP/WebSocket 服务端口 |
| `NODE_ENV` | `production` | 运行环境 |
| `CORS_ORIGINS` | `*` | CORS 允许来源（逗号分隔） |

**API Endpoints:**

| Endpoint | Description |
|----------|-------------|
| `GET /health` | 健康检查 |
| `POST /api/token` | 生成 Token |
| `GET /api/token/:token` | 查询 Token 状态 |
| `DELETE /api/token/:token` | 吊销 Token |
| `POST /mcp/:token` | MCP 请求入口（AI Agent 调用） |
| `GET /mcp/:token` | MCP SSE 流（AI Agent 监听） |
| `WS /ws/:token` | WebSocket Relay（Plugin 连接） |

### Connect the Figma Plugin

1. Open Figma Desktop
2. Go to **Plugins > Development > Import plugin from manifest...**
3. Select `apps/figma-plugin/manifest.json`
4. Run the plugin from the Plugins menu
5. Plugin 自动获取 Token 并连接 WebSocket

#### Configure Your AI Tool

**Claude Desktop / Cursor** (MCP Config):

```json
{
  "mcpServers": {
    "design-pilot": {
      "url": "https://your-server-host/mcp/<token>"
    }
  }
}
```

Token 由 Plugin UI 自动生成并显示在 MCP Configuration 区域，复制即可使用。

## MCP Tools

### Design (Write)

| Tool | Description |
|------|-------------|
| `batch_design` | Batch insert/update/replace/move/delete/clone operations using DSL syntax |

### Query (Read)

| Tool | Description |
|------|-------------|
| `batch_get` | Search nodes by pattern and/or read by ID with depth control |
| `get_editor_state` | Current page, selection, viewport, file info |
| `get_screenshot` | PNG screenshot of any node (base64) |
| `snapshot_layout` | Layout analysis with overlap/clipping detection |

### Style & Variables

| Tool | Description |
|------|-------------|
| `get_variables` | All variable collections and values |
| `set_variables` | Create, update, or delete design variables and collections |
| `get_local_styles` | Local paint, text, effect, and grid styles |
| `get_local_components` | Local components and their property definitions |

### Canvas

| Tool | Description |
|------|-------------|
| `find_empty_space_on_canvas` | Find empty canvas area in a direction |
| `search_all_unique_properties` | Audit unique colors, fonts, spacing values |
| `replace_all_matching_properties` | Global find-and-replace for design properties |

### Export

| Tool | Description |
|------|-------------|
| `export_nodes` | Export as PNG, SVG, or PDF with scale control |
| `set_viewport` | Set viewport position/zoom or zoom to a node |

## batch_design DSL

The `batch_design` tool accepts a DSL string where each line is an operation:

```javascript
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

## Project Structure

```
vibe-design/
├── apps/                              ← Runnable applications (entry points)
│   ├── server/                        ← NestJS service (dev + production)
│   │   ├── src/main.ts                ←   NestJS bootstrap + WebSocket setup
│   │   ├── src/mcp/                   ←   HTTP SSE MCP (uses createVibeDesignServer)
│   │   ├── src/bridge/                ←   Command forwarding (per-token sender)
│   │   ├── src/relay/                 ←   WebSocket gateway (token-based routing)
│   │   ├── src/token/                 ←   Token generation & validation
│   │   └── src/health/                ←   Health check endpoint
│   └── figma-plugin/                  ← Figma Plugin (runs inside Figma)
│       ├── src/handlers/              ←   14 command handler modules
│       ├── src/utils/                 ←   Color, traversal, serializer, DSL parser
│       ├── src/code.ts                ←   Plugin sandbox entry
│       └── ui-src/                    ←   Plugin UI (modular: config/state/ws/token/ui/bridge)
│
├── packages/                          ← Core libraries (shared by apps)
│   ├── shared/                        ←   Protocol, types (as const), constants, errors
│   └── mcp-server/                    ←   MCP tool registration engine (transport-agnostic)
│       ├── command-sender.ts          ←     CommandSender interface
│       ├── create-server.ts           ←     createVibeDesignServer() factory
│       └── tool-presets.ts            ←     Tool overrides (getTools)
│
├── package.json                       ← Monorepo root (npm workspaces)
├── turbo.json                         ← Turborepo build orchestration
└── railway.json                       ← Railway deployment config
```

## Development

```bash
# Install all dependencies
npm install

# Build everything (shared → mcp-server → server + figma-plugin)
npm run build

# Build individual packages
npm run build:shared
npm run build:mcp-server
npm run build:figma-plugin
npm run build:server

# Type checking
npm run typecheck
```

## Deployment

### Railway

The project includes `railway.json` configured for `apps/server`:

```bash
# Deploys automatically via Railway CI/CD
# Build: Dockerfile multi-stage build
# Start: node apps/server/dist/main.js
```

### Docker

```bash
docker build -f apps/server/Dockerfile -t vibe-design-server .
docker run -p 3000:3000 vibe-design-server
```

## License

MIT
