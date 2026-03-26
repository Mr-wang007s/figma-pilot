# CLAUDE.md — 项目总纲

> **这是顶层指南。** 各子包的实现细节请参阅：
> - [`apps/server/CLAUDE.md`](apps/server/CLAUDE.md) — NestJS 服务端内部实现
> - [`apps/figma-plugin/CLAUDE.md`](apps/figma-plugin/CLAUDE.md) — Figma 插件内部实现
>
> **阅读顺序**：先读本文件了解整体架构，仅在修改对应子包时再阅读其 CLAUDE.md。

## 项目概述

**vibe-design** 是一个基于 MCP（Model Context Protocol）的 AI 驱动设计控制系统。它允许 AI Agent（Claude Code、Cursor 等）通过 14 个 MCP 工具以编程方式读取、创建和修改设计稿。当前支持 Figma，计划支持 MasterGo 和 Pixso。

## Monorepo 架构

npm workspaces + Turborepo，构建顺序由 `turbo.json` 控制：

```
packages/shared          → 核心协议、类型、常量、错误（所有包共用）
packages/mcp-server      → MCP 工具注册引擎（传输层无关）
apps/server              → NestJS 云服务（中继、MCP、Token、Agent）
apps/figma-plugin        → Figma 插件（沙箱代码 + React UI）
```

### 依赖关系图

```
packages/shared ← packages/mcp-server ← apps/server
                                       ← apps/figma-plugin（仅类型引用）
```

### 各包构建工具链

| 包 | 构建工具 | 格式 | 目标 | 备注 |
|---|---------|------|------|------|
| `packages/shared` | tsup | ESM | node18 | 单入口，生成 `.d.ts` |
| `packages/mcp-server` | tsup | ESM | node18 | 外部依赖：`@vibe-design/shared`、`@modelcontextprotocol/sdk`、`zod` |
| `apps/server` | tsc | ESM | ES2022 | 启用 `emitDecoratorMetadata` + `experimentalDecorators`（NestJS 需要） |
| `apps/figma-plugin` (code.ts) | esbuild | IIFE | es2017 | `scripts/build-code.js`，打包为单文件 `code.js` |
| `apps/figma-plugin` (UI) | Vite + React | 单 HTML | esnext | `vite-plugin-singlefile` 将所有 JS/CSS 内联到 `ui.html` |

## 端到端通信流程

```
AI Agent (HTTP SSE) → NestJS Server → WebSocket 中继 → Figma 插件 → Figma API
                         ↓
                    MCP Server（每 Token 一个实例）
                         ↓
                    Bridge Service（CommandSender）
                         ↓
                    插件 Handlers（14 个命令处理器）
```

```
插件 Chat UI ──SSE/fetch──→ Agent API ──→ AgentLoop ──→ LLM + MCP 工具
```

## 核心架构概念

- **传输层无关的 CommandSender 接口**（`packages/mcp-server/src/command-sender.ts`）：所有 MCP 工具通过此接口发送命令。服务端通过 `BridgeService` 实现，经 WebSocket 路由到插件。
- **每 Token 独立的 MCP 实例**：每个连接的插件拥有独立的 McpServer 实例，支持 StreamableHTTPServerTransport（基于会话）和 SSEServerTransport（旧版）。
- **Token 系统**：HMAC-SHA256 签名的不透明 Token（`figma_<payload>.<signature>`），内存 + SQLite（`better-sqlite3`）双重存储。
- **插件双构建**：`code.ts`（esbuild，Figma 沙箱）+ UI（Vite + React，iframe），通过 `postMessage` 通信。
- **基于 DSL 的批量操作**：`batch_design` 接收自定义 DSL，支持 `I()`、`U()`、`R()`、`M()`、`D()`、`C()`、`IMG()`。每次最多 25 个操作，失败时回滚。**注意**：`IMG()` 尚未实现。
- **错误处理**：自定义 `VibeDesignError` 类，错误码包括：`DISCONNECTED`、`TIMEOUT`、`FIGMA_ERROR`、`NOT_FOUND`、`CHUNK_ERROR`、`PARSE_ERROR`、`INVALID_PARAMS`、`INTERNAL_ERROR`、`EXPORT_TOO_LARGE`。使用静态工厂方法（如 `VibeDesignError.timeout()`）。

## 构建与开发命令

```bash
# 安装依赖
npm install

# 构建全部（按依赖顺序：shared → mcp-server → server + figma-plugin）
npm run build

# 构建单个包
npm run build:shared
npm run build:mcp-server
npm run build:figma-plugin
npm run build:server

# 全包类型检查（唯一可用的自动化校验）
npm run typecheck

# 开发模式（所有包，热重载）
npm run dev

# 清理所有构建产物
npm run clean
```

项目**未配置自动化测试、Lint 或格式化工具**。`npm run typecheck` 是唯一的自动化代码质量检查。

### Changeset 工作流（版本管理/发布）

```bash
npx changeset status                    # 查看待处理的 changeset
npm run changeset:version               # 升版本号 + 生成 CHANGELOG
npx tsx scripts/sync-changelog.ts       # 同步 CHANGELOG → 插件 UI 的 changelog.ts
npm run release                         # changeset version + build（完整发版）
```

4 个包使用联动版本 — 保持同步。

## MCP 工具（共 14 个）

工具定义在 `packages/mcp-server/src/tools/`，使用 `ToolDefinition` 接口：

```typescript
interface ToolDefinition {
  name: string;           // MCP 工具名
  description: string;    // 注入到 Prompt 的文档
  schema: ZodRawShape;    // Zod 参数 Schema
  command: CommandType;    // 映射到插件 handler
  timeout?: number;       // 覆盖默认 30s 超时
  transformParams?: (params) => params;
  transformResult?: (result) => ToolResult;
}
```

按领域分组：
- `design-tools.ts` → `batch_design`
- `read-tools.ts` → `batch_get`、`get_screenshot`、`snapshot_layout`、`get_editor_state`
- `style-tools.ts` → `get_variables`、`set_variables`、`get_local_styles`、`get_local_components`
- `canvas-tools.ts` → `find_empty_space_on_canvas`、`search_all_unique_properties`、`replace_all_matching_properties`
- `export-tools.ts` → `export_nodes`、`set_viewport`

`tool-presets.ts` 为截图/导出工具覆盖 `transformResult`（添加 base64 内联处理）。

**新增工具步骤：**
1. 在 `packages/shared/src/types.ts` 中添加 `CommandType`
2. 在 `packages/mcp-server/src/tools/` 中添加 `ToolDefinition`
3. 在 `apps/figma-plugin/src/handlers/` 中添加处理器
4. 在 `handlers/index.ts` 中注册处理器

## 共享包关键常量

- `DEFAULT_TIMEOUT = 30_000`、`EXPORT_TIMEOUT = 120_000`
- `MAX_CHUNK_SIZE = 512KB`、`MAX_EXPORT_SIZE = 10MB`
- `MAX_BATCH_OPERATIONS = 25`、`MAX_READ_DEPTH = 10`、`DEFAULT_READ_DEPTH = 1`
- `HEARTBEAT_TIMEOUT = 30_000`、`SSE_KEEPALIVE_INTERVAL = 15_000`、`SSE_CONNECTION_TIMEOUT = 300_000`
- `MAX_AGENT_TURNS = 20`、`MAX_TOOL_CALLS_PER_TURN = 10`、`MAX_CONSECUTIVE_FAILURES = 3`
- 协议消息类型：COMMAND、RESPONSE、ERROR、HEARTBEAT、CHUNK、CHANNEL、PROGRESS

## API 端点速查

| 端点 | 说明 |
|------|------|
| `GET /health` | 健康检查 |
| `POST /api/token` | 生成/重新注册 Token |
| `GET /api/token/lookup` | 按 platform + userId 查找 Token |
| `GET /api/token/:token` | 查询 Token 状态 |
| `DELETE /api/token/:token` | 撤销 Token |
| `POST /mcp/:token` | MCP 请求（双协议） |
| `GET /mcp/:token` | MCP SSE 流 |
| `DELETE /mcp/:token` | 关闭 MCP 会话 |
| `POST /api/agent/:token/chat` | Agent 对话（SSE 流） |
| `GET /api/agent/:token/conversations` | 获取对话列表 |
| `DELETE /api/agent/:token/conversations/:id` | 删除对话 |
| `WS /ws/:token` | 插件 WebSocket 连接 |

> 端点详细参数请参阅 [`apps/server/CLAUDE.md`](apps/server/CLAUDE.md)。

## Git 工作流

- **功能分支工作流**：所有开发在分支上进行，通过 PR 合并到 `master`。
- **分支命名**：`feature/<name>`、`fix/<desc>`、`refactor/<scope>`、`docs/<topic>`、`release/v<version>`
- **提交规范**：Conventional Commits — `feat(scope): description`、`fix(scope): description`
- **作用域**：`figma-plugin`、`server`、`mcp-server`、`shared`
- **禁止**直接向 `master` 推送、`force push` 到 `master`、使用 `--no-verify` 跳过 hooks。

## 部署

- **Railway**：通过 Dockerfile 多阶段构建自动部署（`apps/server/Dockerfile`）
- **生产 URL**：`https://vibe-design.up.railway.app`
- **Docker**：`docker build -f apps/server/Dockerfile -t vibe-design-server .` — Node 20-slim，需要 python3/make/g++ 编译 `better-sqlite3` 原生模块
- **SQLite 数据卷**：挂载在 `/app/data`

## 环境变量（apps/server）

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3000` | HTTP/WebSocket 端口 |
| `NODE_ENV` | `production` | 运行环境 |
| `CORS_ORIGINS` | `*` | 允许的 CORS 源 |
| `TOKEN_DB_PATH` | `./data/tokens.db` | SQLite 数据库路径 |
| `BUILTIN_API_KEY` | — | Agent 功能的 API Key |
