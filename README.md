# vibe-design

AI-driven design control via the Model Context Protocol (MCP).

vibe-design lets AI agents (Claude Code, Cursor, etc.) programmatically read, create, and modify designs through a set of 14 high-level MCP tools. Supports Figma today, with MasterGo, Pixso and more design platforms coming soon.

## Architecture

```
                  ┌─────────────────────────────────┐
                  │  AI Agent (Claude Code / Cursor) │
                  └──────────┬──────────────────────┘
                             │
              ┌──────────────┴──────────────┐
              │ stdio                       │ HTTP SSE
              ▼                             ▼
    ┌──────────────────┐          ┌──────────────────┐
    │   apps/local     │          │   apps/cloud     │
    │ (MCP + embedded  │          │ (NestJS + MCP +  │
    │  Relay, 1进程)   │          │  Relay + Token)  │
    └────────┬─────────┘          └────────┬─────────┘
             │ ws://localhost:3055          │ wss://host/ws/:token
             ▼                             ▼
    ┌──────────────────────────────────────────────┐
    │              Design Plugin                   │
    │       (Figma / MasterGo / Pixso Plugin API)  │
    └──────────────────────────────────────────────┘
```

**两种运行模式：**

- **Local** — 本地一键启动，内嵌 Relay + MCP Server + stdio，一个进程搞定
- **Cloud** — 云端 NestJS 服务，HTTP SSE MCP + WebSocket Relay + Token 认证，适合团队/远程使用

两种模式共享相同的核心库 (`packages/`)，保证功能一致。

## Quick Start

### Prerequisites

- Node.js >= 18
- Figma Desktop app (or MasterGo / Pixso in the future)

### Build

```bash
npm install
npm run build
```

### Local Mode（推荐个人使用）

一条命令即可启动，内嵌 Relay，无需额外进程：

```bash
# 从源码运行
node apps/local/dist/index.js

# 或全局安装后
npm install -g @vibe-design/local-app
vibe-design
```

#### Configure Your AI Tool

**Claude Code** (`~/.claude.json`):

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "node",
      "args": ["/path/to/vibe-design/apps/local/dist/index.js"]
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "node",
      "args": ["/path/to/vibe-design/apps/local/dist/index.js"]
    }
  }
}
```

安装后可直接使用全局命令：

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "vibe-design"
    }
  }
}
```

### Cloud Mode（团队/远程使用）

适合多人协作或远程开发环境：

```bash
# 本地启动
cd apps/cloud
cp .env.example .env
npm run start

# Docker 部署
docker build -f apps/cloud/Dockerfile -t vibe-design-cloud .
docker run -p 3000:3000 vibe-design-cloud
```

**Cloud 环境变量：**

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP/WebSocket 服务端口 |
| `NODE_ENV` | `production` | 运行环境 |
| `CORS_ORIGINS` | `*` | CORS 允许来源（逗号分隔） |

**Cloud Endpoints：**

| Endpoint | Description |
|----------|-------------|
| `GET /health` | 健康检查 |
| `GET /token` | 获取 Token（Plugin 连接用） |
| `POST /mcp/:token` | MCP 请求入口（AI Agent 调用） |
| `GET /mcp/:token/sse` | MCP SSE 流（AI Agent 监听） |
| `ws://host/ws/:token` | WebSocket Relay（Plugin 连接） |

### Connect the Figma Plugin

1. Open Figma Desktop
2. Go to **Plugins > Development > Import plugin from manifest...**
3. Select `packages/plugin/manifest.json`
4. Run the plugin from the Plugins menu
5. **Local mode**: 插件自动连接 `ws://localhost:3055`
6. **Cloud mode**: 插件连接 `wss://your-cloud-host/ws/:token`

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `VIBE_DESIGN_PORT` | `3055` | WebSocket Relay 端口（local mode） |
| `VIBE_DESIGN_CHANNEL` | `default` | 频道 ID，用于路由 |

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
│   ├── local/                         ← Local one-click (embedded Relay + stdio MCP)
│   │   ├── src/index.ts               ←   Starts Relay + MCP Server in one process
│   │   └── src/ws-transport.ts        ←   CommandSender via local WebSocket
│   └── cloud/                         ← Cloud NestJS service
│       ├── src/main.ts                ←   NestJS bootstrap + WebSocket setup
│       ├── src/mcp/                   ←   HTTP SSE MCP (uses createVibeDesignServer)
│       ├── src/bridge/                ←   Command forwarding (per-token sender)
│       ├── src/relay/                 ←   WebSocket gateway (token-based routing)
│       ├── src/token/                 ←   Token generation & validation
│       └── src/health/                ←   Health check endpoint
│
├── packages/                          ← Core libraries (shared by apps)
│   ├── shared/                        ←   Protocol, types, tool definitions, messaging
│   ├── mcp-server/                    ←   MCP tool registration engine (transport-agnostic)
│   │   ├── command-sender.ts          ←     CommandSender interface
│   │   ├── create-server.ts           ←     createVibeDesignServer() factory
│   │   └── tool-presets.ts            ←     Local/Cloud tool overrides
│   ├── relay/                         ←   WebSocket Relay (embeddable library)
│   │   ├── index.ts                   ←     startRelay() → RelayInstance
│   │   ├── channel.ts                 ←     Channel-based message routing
│   │   ├── heartbeat.ts              ←     Connection health monitoring
│   │   └── router.ts                  ←     WebSocket message router
│   └── plugin/                        ←   Figma plugin (runs inside Figma)
│       ├── src/handlers/              ←     14 command handler modules
│       ├── src/utils/                 ←     Color, traversal, serializer, DSL parser
│       ├── src/code.ts                ←     Plugin sandbox entry
│       └── src/ui.html                ←     Plugin UI (WebSocket bridge)
│
├── package.json                       ← Monorepo root (npm workspaces)
├── turbo.json                         ← Turborepo build orchestration
└── railway.json                       ← Railway deployment config
```

## Development

```bash
# Install all dependencies
npm install

# Build everything (shared → relay + mcp-server → local + cloud + plugin)
npm run build

# Build individual packages
npm run build:shared
npm run build:relay
npm run build:mcp-server
npm run build:plugin
npm run build:local
npm run build:cloud

# Type checking
npm run typecheck
```

## Deployment

### Railway

The project includes `railway.json` configured for `apps/cloud`:

```bash
# Deploys automatically via Railway CI/CD
# Build: npm install && npm run build
# Start: node apps/cloud/dist/main.js
```

### Docker

```bash
docker build -f apps/cloud/Dockerfile -t vibe-design-cloud .
docker run -p 3000:3000 vibe-design-cloud
```

## License

MIT
