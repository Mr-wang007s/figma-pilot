---
name: refactor-base-url-ws-connection
overview: 重构 BASE URL 切换功能，统一 Chat（SSE）和 MCP（WebSocket）的连接管理，使两者独立管理各自的 baseUrl 和连接生命周期，实现插件打开自动连接、切换时断开重连的流程。
todos:
  - id: extract-env-store
    content: 创建 use-env-store.ts，从 use-plugin-store.ts 提取环境管理逻辑（switchEnv、setCustomUrl、init env restore、localStorage 持久化）
    status: completed
  - id: extract-token-manager
    content: 创建 use-token-manager.ts，从 use-plugin-store.ts 提取 Token 管理逻辑（fetchToken 三步策略、getUserId、token 持久化），接收 baseUrl 参数
    status: completed
    dependencies:
      - extract-env-store
  - id: extract-mcp-connection
    content: 创建 use-mcp-connection.ts，从 use-plugin-store.ts 提取 MCP WebSocket 连接管理（connect/disconnect/reconnect/message bridge/heartbeat/uptime/log），接收 token + baseUrl 参数
    status: completed
    dependencies:
      - extract-token-manager
  - id: refactor-plugin-store
    content: 重构 use-plugin-store.ts 为组合层，聚合三个新 Hook 并保持对外接口不变，从 794 行精简到约 100 行
    status: completed
    dependencies:
      - extract-env-store
      - extract-token-manager
      - extract-mcp-connection
  - id: unify-devtoolbar
    content: 统一 DevToolbar：修改 App.tsx 将 DevToolbar 提升到全局层级；修改 ChatPanel.tsx 移除内部 agentBaseUrl 状态和 DevToolbar；修改 McpPanel.tsx 移除内部 DevToolbar
    status: completed
    dependencies:
      - refactor-plugin-store
  - id: chat-health-check
    content: 增强 Chat 连接状态：在 agent-manager.ts 新增 checkAgentHealth()；修改 use-chat.ts 新增 isServiceReachable 状态；修改 WelcomeScreen.tsx 反映真实连接状态
    status: completed
    dependencies:
      - unify-devtoolbar
  - id: verify-build
    content: 验证构建和功能：运行 npm run build 确保无编译错误，检查 Prod/Local 切换、自动连接、断开重连流程正常工作
    status: completed
    dependencies:
      - chat-health-check
---

## 产品概述

重构 Figma 插件的 BASE URL 环境切换功能（Prod / Local），使 Chat 和 MCP 两个模块的连接流程完全独立。统一 DevToolbar 为全局单一实例，切换环境时两个模块各自断开并重连。插件打开时自动建立连接。

## 核心功能

1. **全局统一 BASE URL 切换**：将 DevToolbar 从各 Tab 内部提升到 App 全局层级，一次切换同时影响 Chat 和 MCP 两个模块的 baseUrl
2. **Chat 和 MCP 连接完全独立**：

- MCP 维持现有的持久 WebSocket 连接（`ws(s)://baseUrl/ws/:token`），有心跳、重连机制
- Chat 维持现有的按需 HTTP SSE 连接（`baseUrl/api/agent/:token/chat`），但需要通过 health check 验证可达性来反映连接状态

3. **插件打开时自动连接**：初始化时 MCP 自动建立 WebSocket 连接，Chat 自动进行 health check 以确认服务可达
4. **切换时断开重连**：切换 BASE URL 时，MCP 断开 WebSocket 再重连新地址；Chat 取消正在进行的 SSE 请求并重新执行 health check
5. **独立连接状态展示**：Chat 和 MCP 各自显示独立的连接状态（Connected / Offline / Reconnecting）
6. **拆分巨型 Hook**：将 `use-plugin-store.ts`（794行）拆分为职责清晰的独立模块（环境管理、Token 管理、MCP WS 连接、消息桥接）

## 技术栈

- 前端框架：React + TypeScript
- 样式：Tailwind CSS
- 构建工具：Vite
- 状态管理：useReducer + useRef（延续现有模式）

## 实现方案

### 核心策略

将现有的 `use-plugin-store.ts`（794行巨型 Hook）拆分为 4 个独立模块，并重新设计数据流使 Chat 和 MCP 连接完全解耦：

1. **use-env-store.ts** — 全局环境管理（BASE URL、env 切换、持久化）
2. **use-token-manager.ts** — Token 获取/验证/恢复（从 use-plugin-store 中提取）
3. **use-mcp-connection.ts** — MCP WebSocket 连接管理（从 use-plugin-store 中提取 WS 相关逻辑）
4. **use-plugin-store.ts** — 精简为组合层，聚合以上 3 个模块 + 消息桥接

Chat 端不需要新增连接管理 Hook，因为 Chat 使用的是按需 HTTP SSE，不是持久连接。但需要让 Chat 在切换环境时取消进行中的请求，并通过 health check 反映服务可达状态。

### 关键技术决策

**1. 为什么不给 Chat 加 WebSocket？**

Chat 当前使用 HTTP SSE（`fetch()` + `ReadableStream`），这是正确的架构选择：

- SSE 是请求-响应模式，每次 sendMessage 发起一个新的 SSE 流
- 不需要持久连接，也不需要心跳机制
- Chat 的"连接状态"实际是"token 是否可用 + 服务是否可达"

**2. DevToolbar 提升到全局**

当前 Chat 和 MCP 各有一个 DevToolbar 实例控制不同的 URL，这导致两个 Tab 的环境可能不一致。重构后 DevToolbar 移到 TabBar 下方、Tab 内容上方，作为全局唯一实例，一次切换同时影响两个模块。

**3. 环境切换时的断开重连流程**

```mermaid
sequenceDiagram
    participant User
    participant DevToolbar
    participant EnvStore
    participant McpConn as MCP Connection
    participant ChatPanel as Chat Panel

    User->>DevToolbar: 点击 Prod/Local
    DevToolbar->>EnvStore: setBaseUrl(newUrl)
    EnvStore->>EnvStore: 更新 env + baseUrl + 持久化

    par MCP 重连
        EnvStore-->>McpConn: baseUrl 变化
        McpConn->>McpConn: disconnect()
        McpConn->>McpConn: fetchToken (if needed)
        McpConn->>McpConn: connect(newWsUrl)
    and Chat 重置
        EnvStore-->>ChatPanel: baseUrl 变化
        ChatPanel->>ChatPanel: cancelChatRequest()
        ChatPanel->>ChatPanel: health check (新 baseUrl)
    end
```

**4. 初始化流程**

```mermaid
sequenceDiagram
    participant App
    participant EnvStore
    participant TokenMgr as Token Manager
    participant McpConn as MCP Connection
    participant ChatPanel as Chat Panel

    App->>EnvStore: 恢复 localStorage env 偏好
    EnvStore->>TokenMgr: fetchToken(baseUrl)
    TokenMgr-->>EnvStore: token ready

    par MCP 自动连接
        EnvStore-->>McpConn: token + baseUrl ready
        McpConn->>McpConn: connect(wsUrl)
    and Chat 就绪
        EnvStore-->>ChatPanel: token + baseUrl ready
        ChatPanel->>ChatPanel: health check
    end
```

## 实现注意事项

### 模块拆分策略

- `use-env-store` 使用 `useReducer` 管理 `{ currentEnv, cloudBaseUrl, isDevMode }` 并暴露 `switchEnv` / `setCustomUrl`
- `use-token-manager` 接收 `baseUrl` 参数，封装 `fetchToken` 三步策略和 `getUserId` Figma 桥接
- `use-mcp-connection` 接收 `token` + `baseUrl`，封装 WebSocket 生命周期（connect / disconnect / reconnect / message bridge）
- 当 `baseUrl` 或 `token` 变化时，各模块通过 `useEffect` 响应变化自动处理

### 性能考量

- `useRef` 存储 WebSocket 实例和 timer，避免不必要的 re-render
- 环境切换时先 disconnect 再 dispatch state 更新，避免中间状态导致多余的重连
- Token 获取加锁（`fetchingTokenRef`），防止并发请求
- Chat health check 使用 `AbortController` 支持取消

### 向后兼容

- 旧版 DOM 架构文件（main.ts, ws-manager.ts, token-manager.ts, message-bridge.ts, state.ts, ui-renderer.ts）本次不删除，仅标记为 deprecated，后续单独清理
- 保留 localStorage key 命名不变，确保用户升级后 token 和环境偏好无缝恢复

### 日志

- 复用现有的 `log()` 回调模式，各模块通过参数接收 log 函数
- MCP 连接日志保持现有格式和级别

## 架构设计

### 模块依赖关系

```mermaid
graph TD
    App["App.tsx"]
    EnvStore["use-env-store"]
    TokenMgr["use-token-manager"]
    McpConn["use-mcp-connection"]
    ChatHook["use-chat"]
    PluginStore["use-plugin-store (组合层)"]

    App --> PluginStore
    App --> ChatHook
    PluginStore --> EnvStore
    PluginStore --> TokenMgr
    PluginStore --> McpConn
    TokenMgr -.->|依赖 baseUrl| EnvStore
    McpConn -.->|依赖 token + baseUrl| TokenMgr
    McpConn -.->|依赖 baseUrl| EnvStore
    ChatHook -.->|依赖 token + baseUrl| App
```

### 数据流

```
ENV_CONFIG (config.ts)
    |
    v
use-env-store  ── currentEnv, cloudBaseUrl ──> use-token-manager ── token ──> use-mcp-connection (WS)
    |                                                |                              |
    +── cloudBaseUrl ─────────────────────────────────+── token ──> ChatPanel (SSE)
    |
    +── cloudBaseUrl ──> DevToolbar (UI)
```

## 目录结构

```
apps/figma-plugin/ui-src/
├── hooks/
│   ├── use-env-store.ts         # [NEW] 全局环境管理 Hook。管理 currentEnv、cloudBaseUrl、isDevMode 状态。
│   │                            # 提供 switchEnv()、setCustomUrl() 方法。处理 localStorage 持久化和恢复。
│   │                            # 从 use-plugin-store.ts 中提取 env switch / custom URL / init env restore 逻辑。
│   │
│   ├── use-token-manager.ts     # [NEW] Token 管理 Hook。封装 fetchToken 三步策略（validate -> lookup -> generate）、
│   │                            # getUserId Figma 桥接、token localStorage 持久化。
│   │                            # 接收 baseUrl 参数，baseUrl 变化时自动重新获取 token。
│   │                            # 从 use-plugin-store.ts 行 171-302 提取。
│   │
│   ├── use-mcp-connection.ts    # [NEW] MCP WebSocket 连接管理 Hook。封装 connect/disconnect/reconnect/
│   │                            # message bridge/heartbeat/uptime 逻辑。接收 token + baseUrl，
│   │                            # 当 baseUrl 变化时自动断开重连。包含连接状态、命令计数、日志等。
│   │                            # 从 use-plugin-store.ts 行 304-706 提取。
│   │
│   ├── use-plugin-store.ts      # [MODIFY] 精简为组合层。聚合 use-env-store + use-token-manager + use-mcp-connection，
│   │                            # 保持对外接口不变（state, mcpUrl, toggleConnection, switchEnv 等），
│   │                            # 确保 App.tsx 和 McpPanel 无需修改接口。从 794 行精简到约 80-100 行。
│   │
│   └── use-chat.ts              # [MODIFY] 微调：Chat health check 逻辑。在 hook 初始化时（token + baseUrl 就绪）
│                                # 执行轻量 health check（HEAD /health）以反映服务可达状态。
│                                # 新增 isServiceReachable 状态。baseUrl 变化时取消进行中请求并重新 check。
│
├── components/
│   ├── App.tsx                  # [MODIFY] 将 DevToolbar 从 ChatPanel/McpPanel 内部提升到全局层级，
│   │                           # 放在 TabBar 下方。传递统一的 cloudBaseUrl 和 setCustomUrl。
│   │
│   ├── DevToolbar.tsx           # [MODIFY] 接口不变，但移除在 ChatPanel 和 McpPanel 中的重复渲染，
│   │                           # 改为在 App.tsx 中统一渲染。
│   │
│   ├── ChatPanel.tsx            # [MODIFY] 移除内部的 agentBaseUrl 独立状态和 DevToolbar 渲染。
│   │                           # 直接使用 props 传入的全局 baseUrl。移除 localStorage AGENT_URL_KEY 逻辑。
│   │                           # 新增 isServiceReachable 状态展示（传递给 WelcomeScreen）。
│   │
│   ├── McpPanel.tsx             # [MODIFY] 移除内部的 DevToolbar 渲染（已提升到 App 层）。
│   │
│   └── WelcomeScreen.tsx        # [MODIFY] 将 isConnected prop 改为更精确的含义：
│                                # token 存在 + 服务可达时显示 Connected。
│
├── agent-manager.ts             # [MODIFY] 新增 checkAgentHealth() 函数，发送 HEAD 请求到 /health 端点
│                                # 验证 Chat 服务可达性。支持 AbortController 取消。
│
└── config.ts                    # 不变
```

## 关键代码结构

### use-env-store 接口

```typescript
interface EnvState {
  currentEnv: string;        // 'production' | 'local' | 'custom'
  cloudBaseUrl: string;      // 当前 baseUrl
  isDevMode: boolean;        // __DEV_MODE__
}

interface UseEnvStoreReturn {
  envState: EnvState;
  switchEnv: (env: string, silent?: boolean) => void;
  setCustomUrl: (url: string) => void;
}
```

### use-token-manager 接口

```typescript
interface UseTokenManagerReturn {
  token: string | null;
  fetchingToken: boolean;
  fetchToken: () => Promise<void>;
}
```

### use-mcp-connection 接口

```typescript
interface UseMcpConnectionReturn {
  status: ConnectionStatus;
  editorInfo: EditorInfo | null;
  cmdTotal: number;
  errTotal: number;
  uptime: string;
  logEntries: LogEntry[];
  connect: () => void;
  disconnect: () => void;
  toggleConnection: () => void;
  clearLog: () => void;
}
```

## Agent Extensions

### SubAgent

- **code-explorer**
- 用途：在实现每个步骤时，深入探索相关文件的具体代码细节，确保提取和重构逻辑的准确性
- 预期结果：准确定位需要提取的代码块边界、依赖关系和接口签名

### Skill

- **openspec-propose**
- 用途：将本次重构设计生成为 OpenSpec 变更提案，记录设计决策和任务分解
- 预期结果：在 openspec/changes/ 下生成完整的 proposal.md + design.md + tasks.md