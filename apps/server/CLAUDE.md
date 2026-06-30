# CLAUDE.md — `apps/server`（@vibe-design/server）

> **这是子包指南。** 项目整体架构、构建命令和 MCP 工具定义请参阅 [根目录 CLAUDE.md](../../CLAUDE.md)。

## 包概述

vibe-design 的 NestJS 云服务。提供面向 AI 客户端的 HTTP MCP 端点、面向 Figma 插件的 WebSocket 中继、基于 SQLite 的 Token 管理，以及支持多轮对话的 AI 设计 Agent。版本 0.2.0，仅 ESM（`"type": "module"`）。

## 构建与开发命令

```bash
# 开发模式，热重载（使用 tsx watch + .env 文件）
npm run start:dev --workspace=apps/server

# 构建（TypeScript → dist/）
npm run build --workspace=apps/server

# 生产启动（需要先构建 dist/）
npm run start --workspace=apps/server

# 仅类型检查
npm run typecheck --workspace=apps/server

# 清理构建产物
npm run clean --workspace=apps/server
```

**前置条件**：需先构建 `packages/shared` 和 `packages/mcp-server`。在 monorepo 根目录执行 `npm run build` 会自动按正确顺序构建。

## 环境变量

通过 `--env-file .env` 加载（Node.js 原生，无需 dotenv）。本地开发时复制 `.env.example` → `.env`。

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3000` | HTTP/WebSocket 端口 |
| `NODE_ENV` | `production` | 运行环境 |
| `CORS_ORIGINS` | `*` | 逗号分隔的源列表，或 `*` 允许所有 |
| `TOKEN_DB_PATH` | `./data/tokens.db` | SQLite 数据库文件路径 |
| `TOKEN_SECRET` | 硬编码回退值 | HMAC-SHA256 签名密钥（**生产环境必须覆盖**） |
| `BUILTIN_API_KEY` | — | Agent 功能的 API Key（服务端为客户端提供的回退值） |

## TypeScript 配置

- **Target**：ES2022，**Module**：ESNext，**Resolution**：bundler
- 启用装饰器：`emitDecoratorMetadata` + `experimentalDecorators`（NestJS 要求）
- 输出：`dist/`，包含声明文件和 sourcemap
- 所有导入使用 `.js` 扩展名（ESM 要求）

## 模块架构

### 模块依赖图

```
AppModule
├── HealthModule ─────── 导入：TokenModule、RelayModule
├── TokenModule ──────── 独立（无导入）
├── RelayModule ──────── 导入：TokenModule
├── BridgeModule ─────── 导入：RelayModule
├── McpModule ────────── 导入：TokenModule、BridgeModule、RelayModule
└── AgentModule ──────── 导入：TokenModule、BridgeModule、RelayModule
```

### 请求流程（MCP）

```
AI 客户端 ──HTTP POST/GET──→ McpController ──→ McpService ──→ McpServer（每 Token 一个）
                                                                    │
                                                              BridgeService（CommandSender）
                                                                    │
                                                              RelayGateway ──WS──→ Figma 插件
                                                                    │
                                                         PendingRequestManager ──→ Promise resolve
```

### 请求流程（Agent）

```
插件 UI ──POST /api/agent/:token/chat──→ AgentController（SSE 流）
                                                │
                                          AgentService.executeTurn()（AsyncGenerator）
                                                │
                                          ContextInjector.buildContext() → GET_EDITOR_STATE
                                                │
                                          AgentLoop.run()（观察→计划→执行→验证）
                                                │
                                    ┌───────────┼───────────┐
                                    │           │           │
                              AIProvider   tool-adapter   AutoVerifier
                           （LLM 流式）  （工具执行）   （截图 + 布局检查）
```

## 模块详解

### TokenModule（`src/token/`）

**文件**：`token.module.ts`、`token.controller.ts`、`token.service.ts`、`token.store.ts`、`token-codec.ts`

**架构**：双层存储 — 内存 `Map<string, TokenInfo>`（热缓存）+ SQLite（持久化）。所有写操作同时写入两层。启动时从 SQLite 水合到内存。

**Token 格式**：`figma_<base64url(12字节二进制)>.<base64url(HMAC-SHA256)>`（约 66 字符）
- 二进制载荷：8 字节 userId（BigUInt64BE）+ 4 字节时间戳（UInt32BE，起点 2024-01-01）

**关键行为**：
- `generateToken()` 自动撤销同一用户的旧 Token
- `registerToken()` 在接受前验证 HMAC（服务重启恢复场景）
- `findByUser()` 在客户端 localStorage 被清除时恢复 Token
- 使用时间安全的 HMAC 比较防止计时攻击

**SQLite**（`token.store.ts`）：`better-sqlite3` 同步 API，WAL 日志模式，构造时缓存 prepared statements，首次运行自动创建 `data/` 目录和表。

**API 端点**（前缀 `/api/token`）：

| 方法 | 路径 | Body/Query | 说明 |
|------|------|------------|------|
| POST | `/api/token` | `{ platform, userId }` | 生成新 Token |
| POST | `/api/token` | `{ token }` | 重新注册已有 Token |
| GET | `/api/token/lookup` | `?platform=&userId=` | 按用户查找 Token |
| GET | `/api/token/:token` | — | 获取 Token 信息 |
| DELETE | `/api/token/:token` | — | 撤销 Token |

### RelayModule（`src/relay/`）

**文件**：`relay.module.ts`、`relay.gateway.ts`、`channel.service.ts`、`ws-setup.ts`

**为何不用 `@WebSocketGateway`？**：需要从 URL 路径提取 Token（`/ws/:token`），NestJS 装饰器不支持。使用原生 `ws.Server({ noServer: true })` 手动处理 HTTP upgrade。

**WebSocket 设置**（`ws-setup.ts`）：在 `main.ts` 的 `app.listen()` 之后附加。拦截 `upgrade` 事件，验证 URL 模式，提取 Token，委托给 `RelayGateway.handleConnection()`。

**连接生命周期**：Token 验证 → 注册到 ChannelService（替换同 Token 的已有连接）→ 发送 `CHANNEL.joined` → 每 15s 心跳 ping。

**ChannelService**：`Map<string, ChannelEntry>`，Token → WebSocket 映射。每个 Token 只有一个插件连接（新连接关闭旧连接）。

### BridgeModule（`src/bridge/`）

**文件**：`bridge.module.ts`、`bridge.service.ts`

实现 `@vibe-design/mcp-server` 的 `CommandSender` 接口。创建 Token 范围的发送器，通过 WebSocket 将命令路由到插件。

**命令流程**：`createSenderForToken(token)` → `sendCommand()` → `createCommand()` → WebSocket 发送 → `PendingRequestManager`（基于超时的 Promise）→ 插件响应解析 Promise。

**超时**：默认 30s，导出操作 120s。

**循环依赖**：`BridgeService` ↔ `RelayGateway`，通过 `@Inject(forwardRef(() => RelayGateway))` 解决。

### McpModule（`src/mcp/`）

**文件**：`mcp.module.ts`、`mcp.controller.ts`、`mcp.service.ts`

每 Token 的 `McpServer` 实例延迟创建，存储在 `Map<string, McpInstance>` 中。

**双协议支持**：

| 协议 | Transport | Session ID |
|------|-----------|------------|
| Streamable HTTP（新） | `StreamableHTTPServerTransport` | `token_<base36_timestamp>` |
| Legacy SSE（旧） | `SSEServerTransport` | 自动生成 |

Streamable HTTP 同一 Token 共享一个 McpServer。Legacy SSE 每个连接需要独立的 McpServer。

### AgentModule（`src/agent/`）

**文件**：`agent.module.ts`、`agent.controller.ts`、`agent.service.ts`、`agent-loop.ts`、`agent-instructions.ts`、`tool-adapter.ts`、`context-injector.ts`、`auto-verifier.ts`、`providers/`

**API 端点**（前缀 `/api/agent`）：

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/agent/:token/chat` | Agent 事件的 SSE 流 |
| GET | `/api/agent/:token/conversations` | 获取对话列表 |
| DELETE | `/api/agent/:token/conversations/:id` | 删除对话 |

**SSE 事件类型**：`context_loading`、`context_update`、`turn_count`、`token`、`thinking`、`tool_start`、`tool_result`、`verify_screenshot`、`verify_layout`、`error`、`done`、`needs_confirm`

**SSE 格式**：`event: <type>\ndata: <json>\n\n`，每 15s 发送 keepalive 注释。

#### AgentLoop（`agent-loop.ts`）

核心的 观察→计划→执行→验证 循环。普通类（非 NestJS 可注入），每轮实例化。

**防护栏**：`MAX_AGENT_TURNS = 20`、`MAX_TOOL_CALLS_PER_TURN = 10`、`MAX_CONSECUTIVE_FAILURES = 3`

**循环机制**：构建消息 → 流式 LLM → 若 `tool_calls`：执行 + 反馈结果 + 继续；若 `stop`：发出 `done`。视觉工具调用后：AutoVerifier 截图 + 布局检查。

#### ContextInjector（`context-injector.ts`）

每轮 Agent 之前运行：`GET_EDITOR_STATE` → 若有选中节点则 `SNAPSHOT_LAYOUT`（depth 1）→ 格式化为 JSON 注入系统提示。

#### AutoVerifier（`auto-verifier.ts`）

视觉修改工具（`batch_design`、`set_variables`、`replace_all_matching_properties`）执行后运行：截图 + `SNAPSHOT_LAYOUT(problemsOnly)` → SSE 事件 → 注入 LLM 历史用于自我纠正。

#### Tool Adapter（`tool-adapter.ts`）

将 MCP `ToolDefinition`（Zod）桥接到 LLM 函数调用（JSON Schema）。通过 `toFunctionDefinitions` 缓存转换结果。

#### AI Providers（`providers/`）

`AIProvider` 接口，`chatCompletion() → AsyncGenerator<ChatCompletionChunk>`。工厂按 `provider:apiKey:baseUrl` 缓存实例。

| Provider | SDK | 默认 Base URL | 备注 |
|----------|-----|--------------|------|
| `anthropic` | `@anthropic-ai/sdk` | `https://api.aicodewith.com`（中继） | 处理 thinking blocks、消息角色交替 |
| `deepseek` | 原生 `fetch` | `https://api.deepseek.com` | 自定义 SSE 解析器 |

### HealthModule（`src/health/`）

`GET /health` → `{ status, version, uptime, activeTokens, activeConnections }`

## 关键模式与约定

### NestJS 模式
- **未使用 guards、filters、pipes 或 middleware** — Token 验证在 controllers 内联处理
- **未使用 `@WebSocketGateway`** — 手动 WebSocket upgrade 以支持 URL 路由
- **`forwardRef`** 解决 BridgeService ↔ RelayGateway 循环依赖
- **生命周期钩子**：`OnModuleInit`、`OnModuleDestroy`
- **AsyncGenerators** 用于流式 SSE 响应

### 文件命名
- `*.module.ts`、`*.controller.ts`、`*.service.ts`、`*.gateway.ts`
- `*-codec.ts`（编解码）、`*.store.ts`（持久化）、`*.provider.ts`（AI）、`*.interface.ts`

### 错误处理
- Controller 抛出 `HttpException`
- BridgeService 抛出 `VibeDesignError`
- Agent 循环 yield `error` SSE 事件（非致命）
- AutoVerifier 失败为非致命（记录为 warning）

### 日志
- `console.log/warn/error` 带标签前缀：`[Cloud]`、`[Relay]`、`[Channel]`、`[MCP]`、`[Bridge]`
- 可注入服务使用 NestJS `Logger`

## 新增模块

```
src/my-feature/
├── my-feature.module.ts
├── my-feature.controller.ts
└── my-feature.service.ts
```

1. 创建模块 `@Module({ controllers, providers, exports })`
2. 导入所需模块（TokenModule 用于认证、RelayModule 用于 WS、BridgeModule 用于命令转发）
3. 在 `app.module.ts` 中注册
4. 所有相对导入使用 `.js` 扩展名（ESM 要求）

## 部署

**Railway**：从 Dockerfile 自动部署。SQLite 卷挂载在 `/app/data`。

```bash
docker build -f apps/server/Dockerfile -t vibe-design-server .
docker run -p 3000:3000 -e TOKEN_SECRET=your_secret -v ./data:/app/data vibe-design-server
```

多阶段构建：builder（node:20-slim + python3/make/g++）→ runner（仅生产依赖）。

## 内部依赖

| 包 | 使用的内容 |
|---|----------|
| `@vibe-design/shared` | 协议类型、Agent 类型、常量、错误、`VERSION` |
| `@vibe-design/mcp-server` | `createVibeDesignServer`、`getTools`、`CommandSender`、`PendingRequestManager`、`ToolDefinition`、`toFunctionDefinitions` |
| `@modelcontextprotocol/sdk` | `McpServer`、`StreamableHTTPServerTransport`、`SSEServerTransport` |

## 安全注意事项

- **TOKEN_SECRET**：默认为硬编码值 — 生产环境必须通过环境变量覆盖
- **无速率限制**：建议添加 `@nestjs/throttler`
- **Token 创建无认证**：`POST /api/token` 是开放的
- **CORS 默认 `*`**：生产环境通过 `CORS_ORIGINS` 限制

## 数据库

**路径**：`./data/tokens.db`（本地）、`/app/data/tokens.db`（Docker）

```sql
CREATE TABLE tokens (
  token        TEXT PRIMARY KEY,
  platform     TEXT NOT NULL,
  user_id      TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX idx_tokens_user ON tokens (platform, user_id);
```

无迁移系统 — 启动时通过 `CREATE TABLE IF NOT EXISTS` 创建。
