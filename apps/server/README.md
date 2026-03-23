# @vibe-design/server

> NestJS 服务：HTTP Streamable MCP + WebSocket Relay + Token 管理（dev + production 统一架构）。

## 概述

`server` 是 vibe-design 的服务端应用。基于 NestJS 框架，提供 HTTP SSE 方式的 MCP 接口，支持多用户通过 Token 隔离同时使用。Design Plugin 通过 WebSocket 连接，AI 客户端通过 HTTP 调用 MCP 工具。

```
AI Client (HTTP/SSE)         Design Plugin (WS)
     ▼                            ▼
┌──────────────────────────────────────┐
│           server (NestJS)            │
│ ┌────────┐ ┌───────┐ ┌───────────┐  │
│ │  MCP   │─│Bridge │─│  Relay    │  │
│ │Controller│Service │ │ Gateway   │  │
│ └────────┘ └───────┘ └───────────┘  │
│ ┌────────┐ ┌───────────┐            │
│ │ Token  │ │  Health   │            │
│ │Service │ │ Controller│            │
│ └────────┘ └───────────┘            │
└──────────────────────────────────────┘
```

## API 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| `POST` | `/token` | 生成连接 Token |
| `GET` | `/token/:token` | 查询 Token 状态 |
| `DELETE` | `/token/:token` | 吊销 Token |
| `POST` | `/mcp/:token` | MCP 请求（Streamable HTTP） |
| `GET` | `/mcp/:token` | MCP SSE 流 |
| `DELETE` | `/mcp/:token` | 关闭 MCP 会话 |
| `WS` | `/ws/:token` | Design Plugin WebSocket 连接 |
| `GET` | `/health` | 健康检查 |

## 模块架构

| 模块 | 职责 |
|---|---|
| **TokenModule** | Token 生成、验证、吊销、活跃跟踪 |
| **RelayModule** | WebSocket Gateway + Channel 管理，处理 Plugin 连接 |
| **BridgeModule** | 命令转发桥接层，将 MCP 工具调用路由到 Plugin |
| **McpModule** | MCP Server 实例管理，每个 Token 独立 Server |
| **HealthModule** | 运行状态、版本、活跃连接数 |

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3000` | HTTP 服务监听端口 |
| `NODE_ENV` | `production` | 运行环境 |
| `CORS_ORIGINS` | `*` | CORS 允许的域名（逗号分隔） |

## 开发

```bash
# 开发模式（热重载）
npm run start:dev --workspace=apps/server

# 构建
npm run build --workspace=apps/server

# 生产启动
npm run start --workspace=apps/server
```

## Docker 部署

```bash
docker build -f apps/server/Dockerfile -t vibe-design-server .
docker run -p 3000:3000 vibe-design-server
```

## 源码结构

```
src/
├── main.ts                     # NestJS 启动入口
├── app.module.ts               # 根模块
├── bridge/
│   ├── bridge.module.ts
│   └── bridge.service.ts       # MCP ↔ Plugin 命令桥接
├── health/
│   ├── health.module.ts
│   └── health.controller.ts    # 健康检查端点
├── mcp/
│   ├── mcp.module.ts
│   ├── mcp.controller.ts       # HTTP MCP 端点
│   └── mcp.service.ts          # MCP Server 实例管理
├── relay/
│   ├── relay.module.ts
│   ├── relay.gateway.ts        # WebSocket 连接管理
│   ├── channel.service.ts      # Token-Plugin 映射
│   └── ws-setup.ts             # WS upgrade 配置
└── token/
    ├── token.module.ts
    ├── token.controller.ts     # Token CRUD 端点
    └── token.service.ts        # Token 生命周期管理
```

## 关键依赖

- `@vibe-design/shared` — 通信协议、类型、常量
- `@vibe-design/mcp-server` — MCP Server 工厂 + 工具定义
- `@nestjs/*` — NestJS 框架全家桶
- `@modelcontextprotocol/sdk` — MCP 协议 SDK（Streamable HTTP transport）
