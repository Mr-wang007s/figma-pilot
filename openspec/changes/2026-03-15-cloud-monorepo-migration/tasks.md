# Cloud Monorepo Migration �?Tasks

## Phase 1: Turborepo Monorepo 重组

### 1. 初始�?Turborepo 工作空间

- [x] 1.1 在项目根目录创建 `turbo.json`，配�?`build`/`dev`/`typecheck` pipeline 及包间依赖图
- [x] 1.2 改造根 `package.json`：添�?`"workspaces": ["packages/*"]`，添�?`turbo` dev 依赖，配�?`"scripts": { "build": "turbo build", "dev": "turbo dev", "typecheck": "turbo typecheck" }`
- [x] 1.3 创建 `packages/` 目录结构：`shared/`、`local/`、`relay/`、`plugin/`、`cloud/`（cloud 先留空骨架）
- [x] 1.4 为每�?workspace 包创建独立的 `package.json` �?`tsconfig.json`

### 2. 迁移 shared �?

- [x] 2.1 �?`src/shared/` 下的所有文件（protocol.ts, types.ts, errors.ts, constants.ts, index.ts）迁移到 `packages/shared/src/`
- [x] 2.2 配置 `packages/shared/package.json`：name `@vibe-design/shared`，使�?tsup 构建，导�?ESM
- [x] 2.3 配置 `packages/shared/tsconfig.json`，继承根 tsconfig

### 3. 迁移 relay �?

- [x] 3.1 �?`src/relay/` 下的所有文件迁移到 `packages/relay/src/`
- [x] 3.2 配置 `packages/relay/package.json`：name `@vibe-design/relay`，添�?`@vibe-design/shared` workspace 依赖，入口和构建配置
- [x] 3.3 修改所�?`import` 路径：`../shared/` �?`@vibe-design/shared`
- [x] 3.4 验证 `turbo build --filter=@vibe-design/relay` 成功

### 4. 迁移 local (MCP Server) �?

- [x] 4.1 �?`src/server/` 下的所有文件迁移到 `packages/local/src/`
- [x] 4.2 配置 `packages/local/package.json`：name `@vibe-design/local`，添�?`@vibe-design/shared` �?MCP SDK 依赖
- [x] 4.3 修改所�?`import` 路径：`../shared/` �?`@vibe-design/shared`
- [x] 4.4 保留 bin 入口 `vibe-design` 指向 `dist/index.js`
- [x] 4.5 验证 `turbo build --filter=@vibe-design/local` 成功

### 5. 迁移 plugin �?

- [x] 5.1 �?`src/plugin/` 下的所有文件迁移到 `packages/plugin/src/`，`manifest.json` 放在 `packages/plugin/` �?
- [x] 5.2 配置 `packages/plugin/package.json`：name `@vibe-design/plugin`，esbuild 构建脚本
- [x] 5.3 �?`scripts/build-plugin.js` 迁移�?`packages/plugin/scripts/build.js`，修正路�?
- [x] 5.4 验证 Plugin 构建成功，产�?`code.js` + `ui.html` 正确生成

### 6. 验证 Monorepo 整体

- [x] 6.1 根目�?`npm install` �?所�?workspace 依赖正确链接
- [x] 6.2 `turbo build` �?所有包按依赖顺序构建成功（5/5 成功�?.684s�?
- [x] 6.3 `turbo typecheck` �?零类型错误（10/10 全部通过�?
- [ ] 6.4 本地模式端到端验证：启动 relay �?启动 local server �?Plugin 连接 �?MCP Inspector 调用工具（需 Figma 环境�?

---

## Phase 2: NestJS 云端服务 (packages/cloud)

### 7. NestJS 项目骨架

- [x] 7.1 创建 `packages/cloud/package.json`：name `@vibe-design/cloud`，添�?NestJS 核心依赖（@nestjs/core, @nestjs/common, @nestjs/platform-express, @nestjs/platform-ws, reflect-metadata, rxjs）和 `@vibe-design/shared`、`@modelcontextprotocol/sdk`、`nanoid`、`ws` 依赖
- [x] 7.2 创建 `packages/cloud/tsconfig.json`：启�?`emitDecoratorMetadata` �?`experimentalDecorators`
- [x] 7.3 创建 `packages/cloud/nest-cli.json` 基本配置
- [x] 7.4 创建 `packages/cloud/src/main.ts`：NestJS bootstrap，监听端�?3000，启�?CORS，WebSocket upgrade 处理
- [x] 7.5 创建 `packages/cloud/src/app.module.ts`：导�?HealthModule, TokenModule, RelayModule, BridgeModule, McpModule
- [x] 7.6 验证 build + typecheck 通过

### 8. HealthModule

- [x] 8.1 创建 `src/health/health.module.ts` �?`src/health/health.controller.ts`
- [x] 8.2 实现 `GET /health` 返回 JSON：status, version, uptime, activeTokens, activeConnections

### 9. TokenModule �?连接码管�?

- [x] 9.1 创建 `src/token/token.module.ts` �?`src/token/token.service.ts`
- [x] 9.2 实现 TokenService：generateToken(), validateToken(), getTokenInfo(), refreshLastSeen(), revokeToken(), getActiveCount()
- [x] 9.3 创建 `src/token/token.controller.ts`：POST/GET/DELETE /api/token
- [ ] 9.4 单元测试：token 生成唯一性、验证、过期逻辑（deferred to QA phase�?

### 10. RelayModule �?WebSocket Gateway

- [x] 10.1 创建 `src/relay/relay.module.ts`，导�?TokenModule
- [x] 10.2 创建 `src/relay/channel.service.ts`：token→Plugin WS 映射管理，NestJS Injectable
- [x] 10.3 创建 `src/relay/relay.gateway.ts`：handleConnection(token 验证 + channel 注册), handlePluginMessage(转发�?BridgeService), heartbeat
- [x] 10.4 创建 `src/relay/ws-setup.ts`：raw ws.Server 挂载�?HTTP server�?ws/:token 路径路由
- [ ] 10.5 验证：Plugin 通过 `ws://localhost:3000/ws/fp_test` 能连接（需运行时验证）

### 11. BridgeModule �?MCP �?Relay 桥接

- [x] 11.1 创建 `src/bridge/bridge.module.ts` �?`src/bridge/bridge.service.ts`
- [x] 11.2 实现 BridgeService：sendCommand(), pending Map + timeout + chunk 重组, handlePluginMessage()
- [x] 11.3 BridgeService.onModuleInit() 自动注册�?RelayGateway �?plugin message handler
- [ ] 11.4 单元测试（deferred to QA phase�?

### 12. McpModule �?Streamable HTTP MCP

- [x] 12.1 创建 `src/mcp/mcp.module.ts`，导�?TokenModule, BridgeModule, RelayModule
- [x] 12.2 创建 `src/mcp/mcp.service.ts`：per-token McpServer 实例�?+ StreamableHTTPServerTransport + 14 �?tools 注册
- [x] 12.3 创建 `src/mcp/mcp.controller.ts`：POST/GET/DELETE /mcp/:token, 401/503 错误处理
- [x] 12.4 创建 `src/mcp/tools/` 目录：cloud �?tool 定义（design/read/style/canvas/export），移除文件系统操作
- [ ] 12.5 端到端验证（需运行时验证）

### 13. 集成验证

- [x] 13.1 build + typecheck 全量通过�?0/10 tasks, 5.964s�?
- [ ] 13.2 �?token 隔离验证（需运行时验证）
- [ ] 13.3 断连恢复验证（需运行时验证）

---

## Phase 3: Plugin UI + 部署

### 14. Plugin UI 改进

- [x] 14.1 修改 `packages/plugin/src/ui.html`：连接码显示（大字体）、重新生成按钮、MCP 配置展示（Claude/Cursor 两种格式）、一键复制、云�?本地模式切换、Channel ID 隐藏
- [x] 14.2 实现 token 获取逻辑：POST /api/token 获取 �?localStorage 保存 �?GET 验证 �?失效重生�?
- [x] 14.3 实现一键复制功能：Claude Desktop JSON 格式 + Cursor �?URL 格式 + clipboard API
- [x] 14.4 更新 `manifest.json`：allowedDomains 添加 vibe-design.up.railway.app

### 15. Docker 和部署配�?

- [x] 15.1 创建 `packages/cloud/Dockerfile`：multi-stage build, node:20-slim, 端口 3000, healthcheck
- [x] 15.2 创建 `packages/cloud/.dockerignore`
- [x] 15.3 创建根目�?`railway.json`：Dockerfile builder, healthcheck /health
- [x] 15.4 创建 `packages/cloud/.env.example`：PORT, NODE_ENV, CORS_ORIGINS
- [ ] 15.5 本地 Docker 构建 + 运行验证（需 Docker 环境�?

### 16. 端到端部署验�?

- [ ] 16.1 部署�?Railway（或本地 Docker�?
- [ ] 16.2 Plugin 连接远程 WSS �?生成 token �?一键复制配�?
- [ ] 16.3 Claude Desktop / Cursor 配置 MCP URL �?调用 tool �?结果正确返回
- [ ] 16.4 延迟和稳定性验证：连续操作 20 �?batch_get + 5 �?get_screenshot，无超时无错�?
