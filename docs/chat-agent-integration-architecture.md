# Chat Agent Integration — 技术架构文档

> **功能分支**: `feature/chat-agent-integration`
> **文档日期**: 2026-03-26
> **状态**: Phase 1-2 已完成，Phase 3-4 进行中

---

## 1. 概述

### 1.1 背景与目标

Design Pilot 原有的 AI 能力依赖外部 MCP Client（Cursor、Claude Desktop 等），用户需要安装 AI 工具并配置 MCP 地址。本次变更在 Figma Plugin 中**内置 AI Design Agent**，实现零配置、所见所得的设计自动化体验。

**核心能力**：
- **自主多步执行** — 单次请求可触发多轮 LLM 推理 + 工具调用链
- **上下文感知** — 每轮自动采集 Figma 编辑器状态与选区信息
- **视觉验证** — 操作后自动截图，利用多模态 LLM 判断正确性
- **技能系统** — 可组合的 Markdown 工作流指令，按需激活
- **多提供商支持** — Anthropic Claude / DeepSeek，可插拔切换

### 1.2 设计原则

1. **最大化复用** — 70% 已有能力（ToolDefinition、CommandSender、BridgeService）直接复用
2. **通道解耦** — SSE 聊天流与 WebSocket 命令流独立，互不干扰
3. **可插拔扩展** — AI Provider 抽象层支持多模型，工具定义一处维护双模式生效
4. **安全护栏** — max_turns / Token 预算 / 连续失败限制

---

## 2. 系统架构

### 2.1 整体模块关系

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Figma Plugin (UI)                             │
│  ┌──────────┐  ┌──────────────┐  ┌────────────────────────────────┐ │
│  │ TabBar   │  │   McpPanel   │  │        ChatPanel               │ │
│  │Chat | MCP│  │(原有MCP功能) │  │ ChatMessage + ToolCallCard     │ │
│  └──────────┘  └──────────────┘  │ ThinkingBlock + ScreenshotCard │ │
│                                   │ ChatInput + ModelSelector      │ │
│                                   └───────────┬────────────────────┘ │
│                                               │                      │
│  ┌────────────────────┐  ┌────────────────────┴───────────────────┐ │
│  │ use-mcp-connection │  │           agent-manager.ts             │ │
│  │     (WebSocket)    │  │  sendChatMessage() / cancelRequest()   │ │
│  └────────┬───────────┘  └────────────────────┬───────────────────┘ │
└───────────┼────────────────────────────────────┼─────────────────────┘
            │ WebSocket                          │ HTTP SSE
            │ (命令执行通道)                       │ (聊天流通道)
            ▼                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         NestJS Server                                │
│                                                                      │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │                    AgentModule (新增)                           │  │
│  │  ┌─────────────────┐  ┌──────────────┐  ┌──────────────────┐  │  │
│  │  │ AgentController │  │ AgentService │  │  AgentLoop       │  │  │
│  │  │ POST /chat(SSE) │→ │ executeTurn()│→ │  ReAct 循环核心  │  │  │
│  │  │ GET /convs      │  │ 会话管理     │  │  run() → events  │  │  │
│  │  │ DELETE /convs   │  └──────────────┘  └───────┬──────────┘  │  │
│  │  └─────────────────┘                            │              │  │
│  │                                    ┌────────────┼────────────┐ │  │
│  │                                    ▼            ▼            ▼ │  │
│  │                            ┌─────────────┐ ┌────────┐ ┌──────┐│  │
│  │                            │ToolAdapter  │ │Context │ │AI    ││  │
│  │                            │Zod→JSON转换 │ │Injector│ │Provid││  │
│  │                            │工具执行桥接  │ │上下文   │ │er   ││  │
│  │                            └─────────────┘ │采集     │ │Factory│  │
│  │                                            └────────┘ └──┬───┘│  │
│  └──────────────────────────────────────────────────────────┼────┘  │
│                                                              │       │
│  ┌──── BridgeModule (已有) ────┐     ┌──────────────────────┼──────┐│
│  │ CommandSender → Plugin     │     │  providers/            │      ││
│  └────────────────────────────┘     │  ├─ anthropic.provider │      ││
│  ┌──── RelayModule (已有) ────┐     │  └─ openai-compat     │      ││
│  │ WebSocket 命令中继         │     │     .provider          │      ││
│  └────────────────────────────┘     └────────────────────────┘      │
│  ┌──── McpModule (已有, 不变) ┐                                      │
│  │ MCP 外部 Agent 接入       │                                       │
│  └────────────────────────────┘                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 双通道通信架构

| 通道 | 协议 | 方向 | 用途 |
|------|------|------|------|
| **Chat 通道** | HTTP SSE (`POST /api/agent/:token/chat`) | Server → Client 单向流 | LLM 流式输出、工具调用状态、验证截图 |
| **命令通道** | WebSocket (`wss://host/ws/:token`) | 双向 | Figma Plugin ↔ Server 命令执行 |
| **REST API** | HTTP | 请求-响应 | Token 管理、对话列表、健康检查 |

两条通道**完全解耦**：Agent 对话中断不影响命令执行，反之亦然。

---

## 3. Server 端架构

### 3.1 AgentModule 组成

```
apps/server/src/agent/
├── agent.module.ts              # NestJS 模块声明
├── agent.controller.ts          # HTTP 端点层（SSE Chat API）
├── agent.service.ts             # 服务编排层（生命周期管理）
├── agent-loop.ts                # ReAct 循环核心引擎
├── context-injector.ts          # Figma 编辑器上下文采集
├── tool-adapter.ts              # MCP 工具 ↔ LLM Function Calling 适配
└── providers/
    ├── provider.interface.ts    # AI Provider 统一接口
    ├── provider.factory.ts      # Provider 工厂（带缓存）
    ├── anthropic.provider.ts    # Anthropic Claude 适配
    └── openai-compat.provider.ts # OpenAI 兼容协议适配（DeepSeek 等）
```

**依赖注入**：

```
AgentModule
├── imports: [TokenModule, BridgeModule, RelayModule]
├── controllers: [AgentController]
└── providers: [AgentService, AIProviderFactory, ContextInjector]
```

### 3.2 ReAct 循环引擎（AgentLoop）

AgentLoop 实现经典的 **ReAct (Reasoning + Acting)** 模式：LLM 自主决定工具调用，Server 端提供编排和护栏。

#### 循环流程

```
┌───────────────────────────────────────────────────────────┐
│                    AgentLoop.run()                          │
│                                                             │
│  while (turnCount < MAX_AGENT_TURNS) {                     │
│    │                                                        │
│    ├─ 1. yield turn_count 事件                              │
│    ├─ 2. provider.chatCompletion() 流式请求                  │
│    ├─ 3. 处理 stream chunks:                                │
│    │    ├─ text_delta     → yield token 事件                │
│    │    ├─ thinking_delta → yield thinking 事件             │
│    │    ├─ tool_call      → 收集到 pendingToolCalls        │
│    │    └─ finish         → 记录 finishReason              │
│    │                                                        │
│    ├─ 4. 构建 assistantMessage → 加入 messages              │
│    │                                                        │
│    ├─ if finishReason === 'tool_calls':                     │
│    │    ├─ yield tool_start 事件（所有工具）                  │
│    │    ├─ Promise.allSettled() 并行执行工具                  │
│    │    ├─ yield tool_result 事件                            │
│    │    ├─ 工具结果加入 messages (role: 'tool')              │
│    │    └─ continue → 回到循环顶部                           │
│    │                                                        │
│    └─ else (stop / length):                                │
│         ├─ yield done 事件                                  │
│         └─ return                                           │
│  }                                                          │
└───────────────────────────────────────────────────────────┘
```

#### 三重安全护栏

| 护栏 | 常量 | 说明 |
|------|------|------|
| 最大推理轮次 | `MAX_AGENT_TURNS = 30` | 防止无限循环 |
| 每轮工具上限 | `MAX_TOOL_CALLS_PER_TURN = 15` | 防止单轮过载 |
| 连续失败上限 | `MAX_CONSECUTIVE_FAILURES = 3` | 连续工具失败自动停止 |

#### 三层 System Prompt 构建

```
System Prompt
├── Layer 1: Base Skill (always-on)
│   └── 从 SkillRegistry 获取 alwaysOn skills
│   └── 替换 {{SKILLS_LIST}} 占位符为实际 task skill 列表
├── Layer 2: Active Skill (用户通过 /command 激活)
│   └── 技能指令 + 设计系统上下文 (components, variables, styles)
└── Layer 3: Runtime Context
    ├── User Memories (偏好记忆)
    └── Editor State (当前编辑器状态)
```

### 3.3 AI Provider 抽象层

#### 统一接口

```typescript
interface AIProvider {
  readonly name: string;
  chatCompletion(params: ChatCompletionParams): AsyncGenerator<ChatCompletionChunk>;
}
```

`ChatCompletionChunk` 统一流式事件：

| 类型 | 说明 |
|------|------|
| `text_delta` | 文本增量 |
| `thinking_delta` | 思维链增量（Claude Extended Thinking） |
| `thinking_done` | 思维链结束 |
| `tool_call` | 工具调用开始 |
| `tool_call_delta` | 工具调用参数增量 |
| `finish` | 完成 (stop / tool_calls / length) |

#### Provider 实现

| Provider | SDK | 特点 |
|----------|-----|------|
| **AnthropicProvider** | `@anthropic-ai/sdk` | Extended Thinking 支持、消息交替规则合并、system 消息顶层提取 |
| **OpenAICompatProvider** | 原生 `fetch` + SSE 解析 | 兼容所有 OpenAI API 兼容服务（DeepSeek 等）、流式 tool_call ID 追踪 |

#### 工厂模式

```typescript
AIProviderFactory.create(config: AgentConfig) → AIProvider
// 按 "provider:apiKey:baseUrl" 缓存实例
// 'anthropic' → AnthropicProvider
// 'deepseek'  → OpenAICompatProvider
```

所有请求默认通过 AiCodeWith 中继（`https://api.aicodewith.com`）进行原生透传。

### 3.4 上下文注入器（ContextInjector）

两步采集 Figma 编辑器状态：

```
Step 1: GET_EDITOR_STATE
  → 获取文件名、当前页面、选区信息
  → 失败 → return null（非致命）

Step 2: SNAPSHOT_LAYOUT（仅当有选区时）
  → 获取选区节点的布局信息
  → 失败 → 仅 warn 日志（非致命）
```

设计系统详情（components/variables/styles）**不在此处预加载**，由 LLM 按需通过 MCP 工具获取，减少每轮上下文体积。

### 3.5 工具适配器（ToolAdapter）

桥接 **MCP 工具定义** 与 **LLM Function Calling**：

```
ToolDefinition<ZodRawShape>[]
        │
        ├── MCP 模式: McpServer.tool() 原生注册
        │
        └── Agent 模式: → zodToFunctionSchema()
                        → JSON Schema FunctionDefinition[]
                        → LLM function calling
```

**智能结果压缩**：工具返回超过 4000 字符时，针对不同结果类型（batch_design / batch_get / 其他）进行结构化压缩，防止多轮迭代中上下文窗口爆炸。

### 3.6 SSE 事件协议

| 事件 | 触发时机 | 数据结构 |
|------|----------|----------|
| `context_loading` | 开始采集上下文 | `{ message: string }` |
| `context_update` | 上下文采集完成 | `{ editorState, selection? }` |
| `turn_count` | 每轮开始 | `{ current: number, max: number }` |
| `thinking` | Claude 思维链 | `{ content: string, done: boolean }` |
| `token` | LLM 文本输出 | `{ content: string }` |
| `tool_start` | 工具开始执行 | `{ id, name, arguments }` |
| `tool_result` | 工具执行完成 | `{ id, success, summary, duration?, screenshotBase64? }` |
| `verify_screenshot` | 设计验证截图 | `{ base64, nodeId, analysis? }` |
| `verify_layout` | 布局验证结果 | `{ problems: LayoutProblem[], analysis? }` |
| `error` | 错误 | `{ code: string, message: string }` |
| `done` | 整轮结束 | `{ conversationId, turns, toolCalls }` |

SSE 格式：
```
event: <type>
data: <json>

```

Keep-alive：每 15 秒发送 `:keepalive\n\n` 防止代理/防火墙超时。

### 3.7 API 端点

| 方法 | 路径 | 功能 |
|------|------|------|
| `POST` | `/api/agent/:token/chat` | SSE 流式聊天（核心端点） |
| `GET` | `/api/agent/:token/conversations` | 列出对话列表 |
| `DELETE` | `/api/agent/:token/conversations/:id` | 删除指定对话 |

`/chat` 端点在插件未连接时会轮询等待最多 5 秒（500ms × 10），解决 WebSocket 自动连接的时序问题。

---

## 4. Plugin 端架构

### 4.1 组件树

```
App.tsx
├── TabBar (Chat | MCP)
├── ResizeHandle (窗口拖拽缩放)
├── AmbientGlow (环境光效)
│
├── [Chat Tab] ChatPanel
│   ├── WelcomeScreen (无消息时的欢迎页)
│   ├── ChatMessageBubble (消息气泡)
│   │   ├── ThinkingBlock (AI 思考过程可视化)
│   │   └── MarkdownRenderer (Markdown 渲染)
│   ├── ToolCallCard (工具调用状态卡片)
│   ├── ScreenshotCard (验证截图卡片)
│   ├── ChatInput (输入框 + 工具栏)
│   │   └── ModelSelector (模型选择下拉)
│   └── SettingsModal (设置弹窗)
│
└── [MCP Tab] McpPanel
    ├── ConnectionCard (连接状态)
    ├── McpConfigCard (MCP 配置)
    └── ActivityLog (活动日志)
```

### 4.2 状态管理

#### Hooks 架构

```
usePluginStore() ← 组合 Hook（向后兼容）
├── useEnvStore()         → 环境配置（production/local/custom）
├── useTokenManager()     → Token 认证（三步策略）
└── useMcpConnection()    → WebSocket 连接管理

useChat(token, baseUrl)   → Chat 功能核心状态
```

#### useChat — 核心状态机

使用 `useReducer` 管理复杂聊天状态：

```typescript
interface ChatState {
  messages: ChatMessageItem[];          // 消息列表
  toolCalls: ToolCallItem[];            // 工具调用（关联 afterMessageIndex）
  screenshots: ScreenshotItem[];        // 验证截图
  layoutVerifications: LayoutVerifyItem[]; // 布局验证
  isStreaming: boolean;                 // 流式状态
  isGatheringContext: boolean;          // 上下文收集中
  thinkingContent: string;             // 思考内容
  isThinking: boolean;                 // 思考中
  conversationId: string | null;       // 会话 ID
  turnInfo: { current, max } | null;   // 当前轮次
}
```

**18 种 Actions** 覆盖所有 SSE 事件到 UI 状态的映射。

### 4.3 通信层（agent-manager.ts）

```typescript
// 发送聊天消息，解析 SSE 流
sendChatMessage(options: {
  baseUrl, token, message, conversationId?, config?,
  onEvent: (event: AgentSSEEvent) => void
}) → Promise<void>

// 取消当前请求
cancelChatRequest() → void

// 健康检查
checkAgentHealth(baseUrl) → Promise<boolean>
```

使用 `fetch()` + `response.body.getReader()` 手动解析 SSE 流，支持 `AbortController` 取消。

### 4.4 数据流

```
用户输入
  │
  ├─ dispatch(ADD_USER_MESSAGE)
  ├─ dispatch(START_STREAMING)
  │
  ▼
agent-manager.sendChatMessage()
  │
  ├─ POST /api/agent/:token/chat
  │
  ▼ SSE 事件流
  │
  ├─ token       → dispatch(APPEND_TOKEN)      → ChatMessageBubble 更新
  ├─ thinking    → dispatch(APPEND_THINKING)   → ThinkingBlock 更新
  ├─ tool_start  → dispatch(ADD_TOOL_CALL)     → ToolCallCard 显示
  ├─ tool_result → dispatch(UPDATE_TOOL_CALL)  → ToolCallCard 状态变化
  ├─ verify_*    → dispatch(ADD_SCREENSHOT)    → ScreenshotCard 显示
  ├─ done        → dispatch(STOP_STREAMING)    → 完成
  └─ error       → dispatch(SET_ERROR)         → 错误提示
```

---

## 5. Skills 系统

### 5.1 概念

Skills 是**可组合的指令模块**，以 Markdown 文件形式定义，包含 YAML 元数据和工作流指令。

```
┌────────────────────────────────────────────────────┐
│  Markdown Skill 文件                                │
│  ---                                                │
│  id: generate-design                                │
│  name: Generate Design from Components              │
│  type: task                                         │
│  context: [components, variables]                   │
│  ---                                                │
│  # Generate Design from Components                  │
│  ## Workflow                                        │
│  ### Step 1: Understand the Design System           │
│  ...                                                │
└────────────────────────────────────────────────────┘
```

### 5.2 两种技能类型

| 类型 | 特征 | 示例 |
|------|------|------|
| **core** | `alwaysOn: true`，始终注入 System Prompt | `base.md` — Agent 核心角色和规则 |
| **task** | 按需激活（`/command` 或 `activate_skill` 工具） | `generate-design.md`, `audit-design-system.md` |

### 5.3 已有技能

| 技能 ID | 类型 | 预加载上下文 | 用途 |
|---------|------|-------------|------|
| `base` | core (alwaysOn) | 无 | Agent 核心角色、Figma 属性指南、操作规则 |
| `generate-design` | task | components + variables | 用组件创建新设计 |
| `apply-design-system` | task | components + variables + styles | 连接设计到设计系统 |
| `audit-design-system` | task | components + variables + styles | 审计设计一致性 |
| `sync-tokens` | task | variables | 同步代码 ↔ Figma 设计 Token |

### 5.4 SkillRegistry

```
SkillRegistry
├── loadFromDirectory(path)      # 递归加载 .md 文件
├── list() → SkillSummary[]     # 轻量摘要（用于 list_skills）
├── get(id) → Skill             # 完整技能
├── getAlwaysOnSkills() → Skill[] # 始终注入的核心技能
├── activate(id, sender?)       # 激活 + 并行预加载设计系统上下文
└── size → number               # 已注册数量
```

激活技能时，如果声明了 context 需求，通过 Figma 插件命令**并行加载** components/variables/styles。

### 5.5 双通道暴露

Skills 同时通过两条路径可用：

```
内置 Chat Agent:  /command → SkillRegistry.activate()
外部 MCP Agent:   activate_skill() MCP Tool → 同一个 SkillRegistry
```

Skill 工具使用 `command: '__SKILL__'` 标记，在 Server 端本地处理，不路由到 Figma 插件。

---

## 6. Shared 类型层

### 6.1 包结构

```
packages/shared/src/
├── agent-types.ts        # Agent 完整类型定义
├── agent-constants.ts    # 安全护栏 + 默认配置常量
├── provider-presets.ts   # AI 模型/提供商预设
└── index.ts              # 统一导出
```

### 6.2 核心类型

| 类型 | 说明 |
|------|------|
| `ChatMessage` | 对话消息（支持 text + image 多模态内容） |
| `ChatCompletionChunk` | 统一流式事件联合类型（6 种） |
| `AgentSSEEvent` | SSE 事件联合类型（12 种） |
| `AgentConfig` | AI 配置（provider / model / apiKey / baseUrl / temperature / maxTokens） |
| `AgentContext` | Agent 上下文（含 activatedSkill 集成点） |
| `AIProviderType` | `'anthropic' \| 'deepseek'` |

### 6.3 Provider 预设

| 提供商 | 中继 | 模型 |
|--------|------|------|
| Anthropic | AiCodeWith | claude-sonnet-4-6, claude-opus-4-6, claude-haiku-4-5 |
| DeepSeek | AiCodeWith | deepseek-v3.2 (默认), deepseek-v3.2-fast, deepseek-r1-0528 |

### 6.4 默认配置

| 常量 | 值 | 说明 |
|------|-----|------|
| `DEFAULT_PROVIDER` | `'deepseek'` | 默认 AI 提供商 |
| `DEFAULT_MODEL` | `'deepseek-v3.2'` | 默认模型 |
| `DEFAULT_BASE_URL` | `'https://api.aicodewith.com'` | AiCodeWith 中继 |
| `DEFAULT_TEMPERATURE` | `0.7` | LLM 温度 |
| `DEFAULT_MAX_TOKENS` | `4096` | 最大输出 Token |
| `SSE_KEEPALIVE_INTERVAL` | `15000` | 心跳间隔 (ms) |

---

## 7. 完整请求时序

```
Plugin UI                   Plugin code.ts           Server AgentModule              LLM Provider
   │                            │                        │                              │
   │ 用户输入消息                 │                        │                              │
   ├─ POST /api/agent/:token/chat ─────────────────────►│                              │
   │  { message, conversationId, config }               │                              │
   │                                                     │                              │
   │ ◄─ SSE: context_loading ─────────────────────────  │                              │
   │                                                     │                              │
   │                            │◄── GET_EDITOR_STATE ──│                              │
   │                            │── response ──────────►│                              │
   │                            │◄── SNAPSHOT_LAYOUT ───│                              │
   │                            │── response ──────────►│                              │
   │                                                     │                              │
   │ ◄─ SSE: context_update ──────────────────────────  │                              │
   │ ◄─ SSE: turn_count ─────────────────────────────   │                              │
   │                                                     │                              │
   │                                                     ├── chatCompletion() ────────►│
   │ ◄─ SSE: thinking ────────────────────────────────  │◄── thinking_delta ──────────│
   │ ◄─ SSE: token ───────────────────────────────────  │◄── text_delta ──────────────│
   │                                                     │◄── tool_call ──────────────│
   │                                                     │◄── finish ──────────────────│
   │                                                     │                              │
   │ ◄─ SSE: tool_start ─────────────────────────────   │                              │
   │                                                     │                              │
   │                            │◄── BATCH_DESIGN ──────│                              │
   │    (Figma 实时变化)         │── response ──────────►│                              │
   │                                                     │                              │
   │ ◄─ SSE: tool_result ────────────────────────────   │                              │
   │                                                     │                              │
   │                                                     ├── 工具结果反馈 → LLM ───────►│
   │ ◄─ SSE: token ───────────────────────────────────  │◄── text_delta ──────────────│
   │ ◄─ SSE: done ────────────────────────────────────  │◄── finish(stop) ────────────│
```

---

## 8. 关键设计决策

### 8.1 Agent Loop 混合模式

- **Server 端编排**（护栏、生命周期、上下文管理） + **LLM 原生 Tool Use 推理**（自主决策工具调用）
- 不硬编码执行流程，LLM 可灵活调整策略

### 8.2 AsyncGenerator 全链路流式

从 Provider → AgentLoop → Service → Controller → SSE，全程使用 `AsyncGenerator`：

```
AIProvider.chatCompletion()  →  async *
AgentLoop.run()              →  async *
AgentService.executeTurn()   →  async * (透传)
AgentController.chat()       →  for await → res.write()
```

### 8.3 工具定义一处维护

通过 `tool-schema-converter`（Zod → JSON Schema），同一套 `ToolDefinition` 同时服务 MCP 和 Agent 两种模式：

```
ToolDefinition[] (Zod schema)
├── MCP 模式: McpServer.tool() 原生注册
└── Agent 模式: toFunctionDefinitions() → JSON Schema → LLM functions
```

### 8.4 并行工具执行

`Promise.allSettled()` 并行执行多个工具调用，提升效率。结果按顺序处理以保持消息时序。

---

## 9. 文件变更清单

### 新增文件

| 路径 | 说明 |
|------|------|
| `apps/server/src/agent/*.ts` (7 文件) | Agent 服务端完整模块 |
| `apps/server/src/agent/providers/*.ts` (4 文件) | AI Provider 抽象层 |
| `apps/server/skills/**/*.md` (5 文件) | Skill Markdown 定义 |
| `apps/figma-plugin/ui-src/components/*.tsx` (14 文件) | Chat UI 组件 |
| `apps/figma-plugin/ui-src/hooks/use-chat.ts` | Chat 状态管理 Hook |
| `apps/figma-plugin/ui-src/hooks/use-env-store.ts` | 环境配置 Hook |
| `apps/figma-plugin/ui-src/hooks/use-token-manager.ts` | Token 管理 Hook |
| `apps/figma-plugin/ui-src/agent-manager.ts` | Agent SSE 通信管理 |
| `packages/mcp-server/src/skills/*.ts` (3 文件) | Skill 注册表系统 |
| `packages/mcp-server/src/tools/skill-tools.ts` | Skill MCP 工具 |
| `packages/mcp-server/src/tool-schema-converter.ts` | Zod → JSON Schema 转换器 |
| `packages/shared/src/agent-types.ts` | Agent 类型定义 |
| `packages/shared/src/agent-constants.ts` | Agent 常量配置 |
| `packages/shared/src/provider-presets.ts` | Provider 预设 |

### 修改文件

| 路径 | 变更内容 |
|------|----------|
| `apps/server/src/app.module.ts` | 导入 AgentModule |
| `apps/server/src/main.ts` | CORS 配置调整 |
| `apps/figma-plugin/ui-src/App.tsx` | 双 Tab 布局重构 |
| `apps/figma-plugin/ui-src/hooks/use-plugin-store.ts` | 拆分为组合 Hook |
| `packages/mcp-server/src/create-server.ts` | 集成 SkillRegistry |
| `packages/shared/src/index.ts` | 导出新增模块 |

---

## 10. 后续规划

### Phase 3: 记忆系统 + 多 Provider（进行中）

- [ ] **ConversationStore** — SQLite 对话持久化（替换内存 Map）
- [ ] **MemoryStore** — 用户长期记忆（设计偏好、操作模式）
- [ ] **Anthropic Provider** — 原生 Claude API 支持

### Phase 4: 体验打磨

- [ ] **操作确认机制** — 删除 > 3 个节点需用户确认
- [ ] **快捷指令** — `/clear`, `/new`, `/undo`
- [ ] **错误恢复** — 工具超时重试、网络断开恢复
- [ ] **对话切换** — 历史对话列表与切换
