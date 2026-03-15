# @vibe-design/local-app

> 本地一键启动的 vibe-design：内嵌 Relay + MCP Server + stdio 传输层。

## 概述

`local-app` 是面向本地开发者的一体化可执行文件。运行后自动启动内嵌 WebSocket Relay，并通过 stdio 暴露 MCP 协议接口，供 Claude Desktop、Cursor 等 AI 编辑器直接调用。

```
AI Editor (stdio/MCP)
       ▼
 ┌─────────────────────┐
 │    local-app         │
 │ ┌────────┐ ┌──────┐ │
 │ │MCP Srv │─│Relay │◄──── Design Plugin (WS)
 │ └────────┘ └──────┘ │
 └─────────────────────┘
```

## 启动流程

1. 启动内嵌 WebSocket Relay（默认 `ws://localhost:9090`）
2. 创建 `WsTransport`，以 server 角色连接 Relay
3. 通过 `createVibeDesignServer` 创建 MCP Server，注册本地工具集
4. 通过 `StdioServerTransport` 对外暴露 MCP 协议
5. 等待 Design Plugin 通过 WebSocket 连接 Relay

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VIBE_DESIGN_PORT` | `9090` | 内嵌 Relay 监听端口 |
| `VIBE_DESIGN_CHANNEL` | `default` | 通信 Channel ID |

## 开发

```bash
# 构建
npm run build --workspace=apps/local

# 类型检查
npm run typecheck --workspace=apps/local
```

## 源码结构

```
src/
├── index.ts          # 入口：启动 Relay → 连接 → 创建 MCP → stdio
└── ws-transport.ts   # WebSocket 传输层（实现 CommandSender 接口）
```

## 关键依赖

- `@vibe-design/shared` — 通信协议、类型、常量
- `@vibe-design/relay` — 内嵌 WebSocket Relay
- `@vibe-design/mcp-server` — MCP Server 工厂 + 工具定义
- `@modelcontextprotocol/sdk` — MCP 协议 SDK（stdio transport）
