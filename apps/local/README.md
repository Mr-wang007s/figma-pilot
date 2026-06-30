# @vibe-design/local-app

> 本地使用的 vibe-design：Relay + MCP Server，分离式启动。

## 概述

`local-app` 提供两个独立的可执行入口：

- **`relay.ts`** — 独立的 WebSocket Relay 服务器，需要先启动
- **`index.ts`** — MCP Server，通过 stdio 暴露给 AI 编辑器，连接到已运行的 Relay

```
                       ┌────────────────────────────┐
                       │  vibe-design-relay (先启动)  │
                       │     ws://localhost:9090     │
                       └──────┬──────────────┬──────┘
                              │              │
                  WebSocket   │              │  WebSocket
                              │              │
                  ┌───────────▼──┐    ┌──────▼──────────┐
                  │ Figma Plugin │    │ MCP Server       │
                  │ (随时连接)    │    │ (AI编辑器按需启动) │
                  └──────────────┘    └─────────────────┘
                                             │
                                        stdio/MCP
                                             │
                                      ┌──────▼──────┐
                                      │  AI Editor   │
                                      └─────────────┘
```

## 启动流程

### 第 1 步：启动 Relay（长驻进程）

```bash
# 方式一：npm script
npm run relay --workspace=apps/local

# 方式二：直接执行
node apps/local/dist/relay.js

# 方式三：全局安装后
vibe-design-relay
```

Relay 启动后会监听 `ws://localhost:9090`，此时 Figma Plugin 即可连接。

### 第 2 步：AI 编辑器启动 MCP Server

在 AI 编辑器（Claude Desktop、Cursor 等）的 MCP 配置中指向 `vibe-design`：

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "node",
      "args": ["apps/local/dist/index.js"]
    }
  }
}
```

MCP Server 启动时会自动连接到已运行的 Relay。如果 Relay 尚未启动，会打印警告并通过自动重连机制等待 Relay 上线。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VIBE_DESIGN_PORT` | `3055` | Relay 监听端口（两个入口共用） |
| `VIBE_DESIGN_CHANNEL` | `default` | 通信 Channel ID |

## 开发

```bash
# 构建（会同时构建 relay.js 和 index.js）
npm run build --workspace=apps/local

# 类型检查
npm run typecheck --workspace=apps/local
```

## 源码结构

```
src/
├── relay.ts          # 入口 1：独立启动 Relay 服务器
├── index.ts          # 入口 2：MCP Server（连接已有 Relay + stdio）
└── ws-transport.ts   # WebSocket 传输层（实现 CommandSender 接口）
```

## 关键依赖

- `@vibe-design/shared` — 通信协议、类型、常量
- `@vibe-design/relay` — WebSocket Relay 服务器
- `@vibe-design/mcp-server` — MCP Server 工厂 + 工具定义
- `@modelcontextprotocol/sdk` — MCP 协议 SDK（stdio transport）
