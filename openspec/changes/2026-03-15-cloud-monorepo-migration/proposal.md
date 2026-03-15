# Proposal: Cloud Monorepo Migration

## Why

当前 vibe-design 是一�?本地三件�?架构——用户需要在本地安装 Node.js、构建项目、分别启�?MCP Server �?Relay Server、再安装 Figma Plugin，步骤繁琐，对非技术用户门槛极高�?

我们的目标是�?MCP Server �?Relay 合并为一个可远程部署�?NestJS 云端服务，用户只需�?
1. �?Figma 中安�?Plugin（自动生成连接码�?
2. �?MCP 配置地址复制�?AI 工具（Claude Desktop、Cursor 等）

**零本地安装、零命令行操�?*——让设计师和产品经理也能直接使用�?

同时，项目结构从单体迁移�?**Turborepo monorepo**，为后续扩展（CLI 工具、Dashboard、SDK 等）打下基础�?

## What Changes

### 1. 项目结构重组�?Turborepo Monorepo

```
vibe-design/
├── turbo.json
├── package.json                   (workspace root)
├── packages/
�?  ├── shared/                    (共享协议、类型、常�?
�?  �?  ├── src/
�?  �?  �?  ├── protocol.ts
�?  �?  �?  ├── types.ts
�?  �?  �?  ├── errors.ts
�?  �?  �?  └── constants.ts
�?  �?  ├── package.json
�?  �?  └── tsconfig.json
�?  �?
�?  ├── cloud/                     (NestJS 云端服务: MCP + Relay 合一)
�?  �?  ├── src/
�?  �?  �?  ├── main.ts
�?  �?  �?  ├── app.module.ts
�?  �?  �?  ├── mcp/              (Streamable HTTP MCP 模块)
�?  �?  �?  ├── relay/            (WebSocket Gateway 模块)
�?  �?  �?  ├── token/            (连接码管理模�?
�?  �?  �?  ├── bridge/           (MCP �?Relay 内部桥接)
�?  �?  �?  └── health/           (健康检�?
�?  �?  ├── Dockerfile
�?  �?  ├── package.json
�?  �?  └── tsconfig.json
�?  �?
�?  ├── local/                     (保留: 本地 stdio MCP Server)
�?  �?  ├── src/
�?  �?  �?  ├── index.ts
�?  �?  �?  └── transport.ts
�?  �?  ├── package.json
�?  �?  └── tsconfig.json
�?  �?
�?  ├── relay/                     (保留: 独立 Relay Server)
�?  �?  ├── src/
�?  �?  �?  ├── index.ts
�?  �?  �?  ├── channel.ts
�?  �?  �?  ├── router.ts
�?  �?  �?  └── heartbeat.ts
�?  �?  ├── package.json
�?  �?  └── tsconfig.json
�?  �?
�?  └── plugin/                    (Figma Plugin)
�?      ├── src/
�?      �?  ├── code.ts
�?      �?  ├── ui.html
�?      �?  └── handlers/
�?      ├── manifest.json
�?      ├── package.json
�?      └── tsconfig.json
```

### 2. MCP Server + Relay 合并�?NestJS 云端服务 (`packages/cloud`)

- 使用 NestJS 框架，单进程、单端口部署
- MCP 使用 **Streamable HTTP** transport（MCP 2025 新规范）
- Relay 使用 NestJS `@WebSocketGateway`（底�?`ws` 库）
- 内部通过 **BridgeService** 直接内存通信，零网络开销
- 部署目标: Railway / Fly.io / 任意 Docker 主机

### 3. UUID 连接码机�?

- Plugin 启动时自动请求生成一个唯一连接码（`fp_` + 12�?nanoid�?
- 同一�?token 同时用于 Plugin WebSocket 连接�?AI 工具 MCP 连接
- 无需注册、无需登录，简单安�?
- 内存 Map 存储（V1），后续可迁移到 Redis

### 4. Plugin UI 改进

- 新增 "连接�? 显示区域
- 新增 "一键复�?MCP 配置" 按钮（支�?Claude Desktop / Cursor / 通用格式�?
- Relay URL 默认指向云端服务（保留手动配置选项�?
- WebSocket 连接升级�?`wss://`

## Capabilities

### New Capabilities

- `cloud-service`: NestJS 云端服务，合�?MCP Server + Relay，支�?Streamable HTTP transport �?WebSocket Gateway
- `token-system`: 无注册连接码系统，Plugin 自动生成 + AI 工具通过 URL path 传入
- `bridge-service`: MCP �?Relay 进程内桥接，替代原来�?WebSocket 客户端跳�?
- `monorepo-structure`: Turborepo monorepo 项目结构，共享代码独立包�?
- `docker-deploy`: Dockerfile + Railway 部署配置，一键云端部�?
- `plugin-mcp-config-ui`: Plugin UI 中展�?MCP 配置信息和一键复制功�?

### Modified Capabilities

- `plugin-ui`: 默认连接远程 Relay，新增连接码 UI �?MCP 配置复制
- `shared-protocol`: �?`src/shared/` 迁移�?`packages/shared/`，作为独�?npm workspace �?

### Preserved Capabilities

- `local-server`: 保留原有本地 stdio MCP Server 模式（`packages/local/`），向后兼容
- `local-relay`: 保留独立 Relay Server（`packages/relay/`），用于本地开发调�?

## Impact

- **新增 npm workspace �?*: `@vibe-design/shared`, `@vibe-design/cloud`, `@vibe-design/local`, `@vibe-design/relay`, `@vibe-design/plugin`
- **新增依赖**: `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/platform-ws`, `@modelcontextprotocol/sdk` (Streamable HTTP), `nanoid`, `turbo`
- **构建系统变更**: tsup �?Turborepo + 各包独立构建
- **部署**: 新增 `packages/cloud/Dockerfile` �?`railway.json`
- **向后兼容**: 原有本地模式（`packages/local/` + `packages/relay/`）完整保�?
- **Plugin manifest.json**: 需更新 `networkAccess.allowedDomains` 允许云端域名
