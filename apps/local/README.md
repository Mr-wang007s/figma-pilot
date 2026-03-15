# @figma-pilot/local-app

> 本地一键启动的 figma-pilot：内嵌 Relay + MCP Server + stdio 传输层。

## 概述

`local-app` 是面向本地开发者的一体化可执行文件。运行后自动启动内嵌 WebSocket Relay，并通过 stdio 暴露 MCP 协议接口，供 Claude Desktop、Cursor 等 AI 编辑器直接调用。

```
AI Editor (stdio/MCP)
       ▼
 ┌─────────────────────┐
 │    local-app         │
 │ ┌────────┐ ┌──────┐ │
 │ │MCP Srv │─│Relay │◄──── Figma Plugin (WS)
 │ └────────┘ └──────┘ │
 └─────────────────────┘
```

## 启动流程

1. 启动内嵌 WebSocket Relay（默认 `ws://localhost:9090`）
2. 创建 `WsTransport`，以 server 角色连接 Relay
3. 通过 `createFigmaPilotServer` 创建 MCP Server，注册本地工具集
4. 通过 `StdioServerTransport` 对外暴露 MCP 协议
5. 等待 Figma Plugin 通过 WebSocket 连接 Relay

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `FIGMA_PILOT_PORT` | `9090` | 内嵌 Relay 监听端口 |
| `FIGMA_PILOT_CHANNEL` | `figma-pilot` | 通信 Channel ID |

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

- `@figma-pilot/shared` — 通信协议、类型、常量
- `@figma-pilot/relay` — 内嵌 WebSocket Relay
- `@figma-pilot/mcp-server` — MCP Server 工厂 + 工具定义
- `@modelcontextprotocol/sdk` — MCP 协议 SDK（stdio transport）
