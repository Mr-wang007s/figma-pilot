# Agent 模块技术文档

> **模块路径**: `apps/server/src/agent/`
>
> **最后更新**: 2026-04-09

---

## 目录

- [1. 模块概述](#1-模块概述)
- [2. 架构设计](#2-架构设计)
  - [2.1 整体架构图](#21-整体架构图)
  - [2.2 核心设计模式](#22-核心设计模式)
- [3. 文件结构](#3-文件结构)
- [4. 核心组件详解](#4-核心组件详解)
  - [4.1 AgentModule](#41-agentmodule)
  - [4.2 AgentController](#42-agentcontroller)
  - [4.3 AgentService](#43-agentservice)
  - [4.4 AgentLoop](#44-agentloop)
  - [4.5 ContextInjector](#45-contextinjector)
  - [4.6 ToolAdapter](#46-tooladapter)
- [5. AI Provider 子系统](#5-ai-provider-子系统)
  - [5.1 AIProvider 接口](#51-aiprovider-接口)
  - [5.2 AIProviderFactory](#52-aiproviderfactory)
  - [5.3 AnthropicProvider](#53-anthropicprovider)
  - [5.4 OpenAICompatProvider](#54-openaicompatprovider)
- [6. 数据流与时序](#6-数据流与时序)
  - [6.1 请求生命周期](#61-请求生命周期)
  - [6.2 SSE 事件流协议](#62-sse-事件流协议)
  - [6.3 Agent Loop 循环流程](#63-agent-loop-循环流程)
- [7. System Prompt 三层架构](#7-system-prompt-三层架构)
- [8. 护栏机制](#8-护栏机制)
- [9. 会话管理](#9-会话管理)
- [10. 技能系统集成](#10-技能系统集成)
- [11. 依赖关系](#11-依赖关系)
- [12. 配置与环境变量](#12-配置与环境变量)
- [13. API 参考](#13-api-参考)

---

## 1. 模块概述

Agent 模块是 Figma Pilot 服务端的 **AI 智能代理核心**，负责：

- 接收用户的自然语言指令
- 通过 LLM（大语言模型）进行推理
- 自主调用 Figma 设计工具完成任务
- 以 SSE（Server-Sent Events）流式方式将结果实时推送给前端

该模块采用 **ReAct（Reasoning + Acting）** 模式，让 LLM 在推理与行动之间循环迭代，直到完成用户任务或触发护栏限制。

---

## 2. 架构设计

### 2.1 整体架构图

```
┌─────────────────────────────────────────────────────────┐
│                      Client (Web UI)                    │
│                    POST /api/agent/:token/chat          │
└───────────────────────────┬─────────────────────────────┘
                            │ HTTP (SSE)
                            ▼
┌───────────────────────────────────────────────────────────┐
│                    AgentController                         │
│  - Token 验证                                              │
│  - Plugin 连接检查（含 5s 轮询等待）                         │
│  - SSE 响应头设置 & Keepalive                               │
│  - 事件流转发                                               │
└───────────────────────────┬───────────────────────────────┘
                            │ AsyncGenerator<AgentSSEEvent>
                            ▼
┌───────────────────────────────────────────────────────────┐
│                     AgentService                           │
│  - 会话管理（创建/恢复/存储）                                │
│  - 配置合并（用户配置 + 默认值 + 环境变量）                   │
│  - 技能激活（/command 解析）                                 │
│  - 编辑器上下文收集（ContextInjector）                       │
│  - 构建 AgentContext → 启动 AgentLoop                       │
└───────────────────────────┬───────────────────────────────┘
                            │ AsyncGenerator<AgentSSEEvent>
                            ▼
┌───────────────────────────────────────────────────────────┐
│                      AgentLoop                             │
│  ┌─────────────────────────────────────────────────┐      │
│  │ while (turnCount < MAX_AGENT_TURNS)             │      │
│  │   1. 构建消息数组（System Prompt 三层架构）       │      │
│  │   2. 调用 AIProvider.chatCompletion() 流式      │      │
│  │   3. 收集 text_delta / tool_call 事件           │      │
│  │   4. 并行执行 tool calls（ToolAdapter）          │      │
│  │   5. 将工具结果反馈给 LLM                       │      │
│  │   6. 重复直到 LLM stop 或护栏触发               │      │
│  └─────────────────────────────────────────────────┘      │
└──────────┬──────────────────────────┬─────────────────────┘
           │                          │
           ▼                          ▼
┌──────────────────┐    ┌──────────────────────────────┐
│   AIProvider     │    │      ToolAdapter              │
│ (Anthropic/      │    │  - Zod → JSON Schema 转换    │
│  OpenAI-compat)  │    │  - 工具调用执行               │
│                  │    │  - 结果格式化 & 压缩           │
└──────────────────┘    └──────────────┬───────────────┘
                                       │ CommandSender
                                       ▼
                              ┌─────────────────┐
                              │  Figma Plugin    │
                              │  (via Bridge)    │
                              └─────────────────┘
```

### 2.2 核心设计模式

| 模式 | 应用场景 |
|------|---------|
| **ReAct Loop** | AgentLoop 中 LLM 的推理-行动循环 |
| **Strategy Pattern** | AIProvider 接口 + 多 Provider 实现 |
| **Factory Pattern** | AIProviderFactory 根据配置创建 Provider |
| **AsyncGenerator / Streaming** | 全链路 SSE 流式传输 |
| **Dependency Injection** | NestJS IoC 容器管理服务依赖 |
| **Adapter Pattern** | ToolAdapter 将 MCP 工具定义适配为 LLM Function Calling 格式 |

---

## 3. 文件结构

```
apps/server/src/agent/
├── agent.module.ts          # NestJS 模块定义
├── agent.controller.ts      # HTTP 控制器（SSE 端点）
├── agent.service.ts         # 核心业务逻辑（会话 & 编排）
├── agent-loop.ts            # ReAct 循环核心
├── context-injector.ts      # Figma 编辑器状态收集
├── tool-adapter.ts          # MCP 工具 → LLM Function 适配
└── providers/
    ├── provider.interface.ts      # AIProvider 统一接口
    ├── provider.factory.ts        # Provider 工厂
    ├── anthropic.provider.ts      # Anthropic (Claude) 实现
    └── openai-compat.provider.ts  # OpenAI 兼容 API 实现
```

---

## 4. 核心组件详解

### 4.1 AgentModule

**文件**: `agent.module.ts`

NestJS 模块定义，聚合 Agent 相关的所有依赖：

```typescript
@Module({
  imports: [TokenModule, BridgeModule, RelayModule],
  controllers: [AgentController],
  providers: [AgentService, AIProviderFactory, ContextInjector],
})
export class AgentModule {}
```

**依赖模块**:

| 模块 | 用途 |
|------|------|
| `TokenModule` | Token 验证服务 |
| `BridgeModule` | 与 Figma Plugin 的桥接通信（CommandSender） |
| `RelayModule` | WebSocket 通道管理（Plugin 连接状态检查） |

### 4.2 AgentController

**文件**: `agent.controller.ts`

HTTP 控制器，暴露 3 个 REST 端点：

| 方法 | 路径 | 功能 |
|------|------|------|
| `POST` | `/api/agent/:token/chat` | SSE 流式对话（核心端点） |
| `GET` | `/api/agent/:token/conversations` | 列出会话 |
| `DELETE` | `/api/agent/:token/conversations/:id` | 删除会话 |

#### Chat 端点处理流程

1. **Token 验证**: 调用 `TokenService.validateToken()`，失败返回 401
2. **消息校验**: 检查 `body.message` 非空，否则返回 400
3. **Plugin 连接检查**: 调用 `ChannelService.hasPlugin()`，若未连接则轮询等待最多 5 秒（500ms 间隔，共 10 次）
4. **SSE 响应配置**:
   - `Content-Type: text/event-stream`
   - `Cache-Control: no-cache`
   - `Connection: keep-alive`
   - `X-Accel-Buffering: no`（禁用 Nginx 缓冲）
5. **Keepalive 心跳**: 定时发送 `:keepalive\n\n` 注释帧，防止代理/防火墙超时
6. **事件流转发**: 迭代 `AgentService.executeTurn()` 返回的 AsyncGenerator，逐个写入 SSE 事件
7. **错误处理**: 捕获异常后通过 SSE `error` 事件通知客户端

#### SSE 事件格式

```
event: <event_type>
data: <json_payload>

```

### 4.3 AgentService

**文件**: `agent.service.ts`

Agent 模块的核心编排服务，实现 `OnModuleInit` 接口。

#### 初始化

- **构造函数**: 加载 MCP 工具定义（`getTools()`），检查 `BUILTIN_API_KEY` 环境变量
- **`onModuleInit()`**: 从 `{cwd}/skills` 目录加载技能注册表

#### `executeTurn()` — 核心方法

`async *executeTurn()` 返回 `AsyncGenerator<AgentSSEEvent>`，完整处理一次对话轮次：

```
┌─ 1. 解析/创建会话 ─────────────────────────────────┐
│   - conversationId 不存在 → 新建（nanoid）          │
│   - 存在 → 恢复历史消息                             │
├─ 2. 添加用户消息到会话 ────────────────────────────┤
├─ 3. 合并配置 ─────────────────────────────────────┤
│   - provider / model / baseUrl / temperature / maxTokens │
│   - 优先级: 用户配置 > 环境变量 > 默认值             │
├─ 4. API Key 校验 ────────────────────────────────┤
│   - 无 Key → yield error + done, return           │
├─ 5. 创建 Provider & Sender ──────────────────────┤
├─ 6. 技能激活（/command 解析）───────────────────────┤
│   - 匹配 /^\/([a-zA-Z][a-zA-Z0-9-]*)\s*([\s\S]*)$/ │
│   - 找到技能 → activate → 注入上下文               │
├─ 7. 收集编辑器上下文 ────────────────────────────┤
│   - yield context_loading                         │
│   - ContextInjector.buildContext()                 │
│   - yield context_update                          │
├─ 8. 构建 AgentContext → 启动 AgentLoop ──────────┤
│   - loop.run(context) → yield 所有事件             │
│   - 捕获 assistant 文本用于历史记录                 │
├─ 9. 保存 assistant 回复到会话历史 ──────────────┤
└───────────────────────────────────────────────────┘
```

#### 会话管理（Phase 1 — 内存存储）

```typescript
Map<string, {
  id: string;
  token: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}>
```

> **注意**: 当前为内存存储，服务重启后数据丢失。计划在 Phase 3 迁移到 SQLite。

### 4.4 AgentLoop

**文件**: `agent-loop.ts`

**ReAct 循环引擎** — 模块中最核心的组件。

#### 构造参数

| 参数 | 类型 | 说明 |
|------|------|------|
| `provider` | `AIProvider` | LLM 提供者 |
| `sender` | `CommandSender` | Figma Plugin 命令发送器 |
| `tools` | `ToolDefinition[]` | MCP 工具定义 |
| `contextInjector` | `ContextInjector` | 编辑器上下文注入器（可选） |
| `skillRegistry` | `SkillRegistry` | 技能注册表（可选） |

#### `run()` 方法 — 核心循环

```
while (turnCount < MAX_AGENT_TURNS):
  ┌─ 1. yield turn_count 事件 ────────────────────┐
  │                                                │
  ├─ 2. 调用 LLM (streaming) ────────────────────┤
  │   provider.chatCompletion({                    │
  │     model, messages, tools,                    │
  │     temperature, maxTokens                     │
  │   })                                           │
  │                                                │
  ├─ 3. 处理流式响应 ─────────────────────────────┤
  │   text_delta    → yield token 事件            │
  │   thinking_delta → yield thinking 事件         │
  │   thinking_done → yield thinking(done) 事件    │
  │   tool_call     → 收集到 pendingToolCalls     │
  │   tool_call_delta → 追加参数到对应 tool_call  │
  │   finish        → 记录结束原因                 │
  │                                                │
  ├─ 4. 构建 assistant 消息 ──────────────────────┤
  │   - 文本 + tool_calls 合并为一条消息           │
  │                                                │
  ├─ 5. 如果有 tool_calls ──────────────────────┤
  │   a. yield tool_start 事件（每个工具）         │
  │   b. Promise.allSettled() 并行执行所有工具     │
  │   c. yield tool_result 事件（每个结果）        │
  │   d. 工具结果消息加入 messages                 │
  │   e. 检查连续失败计数 → 可能中止               │
  │   f. continue → 进入下一轮                     │
  │                                                │
  ├─ 6. 如果无 tool_calls（LLM stop）─────────────┤
  │   - finishReason === 'length' → yield error    │
  │   - yield done 事件 → return                   │
  └────────────────────────────────────────────────┘

// 超出最大轮次 → yield error + done
```

#### System Prompt 构建 (`buildInitialMessages`)

三层 System Prompt 架构（详见 [第 7 节](#7-system-prompt-三层架构)）。

### 4.5 ContextInjector

**文件**: `context-injector.ts`

在每次 Agent 轮次开始前，收集 Figma 编辑器的轻量级状态。

#### `buildContext()` 流程

```
Step 1: GET_EDITOR_STATE
  → 获取文件名、当前页面、选中节点列表

Step 2: SNAPSHOT_LAYOUT（条件执行）
  → 如果有选中节点，获取第一个选中节点的布局快照
  → maxDepth=1（仅一层深度）
```

#### `formatContextForPrompt()` 输出格式

```markdown
## Current Editor State
```json
{ "fileName": "...", "currentPage": "...", "selection": [...] }
```

## Selected Node Layout
```json
[{ "id": "...", "type": "FRAME", ... }]
```
```

#### EditorContext 接口

```typescript
interface EditorContext {
  editorState: Record<string, unknown>;  // 编辑器状态
  selection?: unknown[];                 // 选中节点布局信息
}
```

> **设计决策**: 设计系统详情（组件、变量、样式）不在此预加载，而是由 LLM 按需通过 MCP 工具获取，避免不必要的上下文膨胀。

### 4.6 ToolAdapter

**文件**: `tool-adapter.ts`

MCP 工具定义与 LLM Function Calling 之间的适配层。

#### 三大功能

**1. `getFunctionDefinitions()`** — 工具定义转换

```
Zod ToolDefinition[] → JSON Schema FunctionDefinition[]
```

- 使用模块级缓存（`cachedDefinitions`），因工具定义是静态的
- 底层调用 `toFunctionDefinitions()` 来自 `@vibe-design/mcp-server`

**2. `executeToolCall()`** — 工具执行

```
LLM tool_call → 解析参数 → 查找工具 → transformParams → sendCommand → transformResult
```

处理流程：
1. 按名称查找 `ToolDefinition`，未找到返回 `isError: true`
2. 解析 JSON 参数（空/空白字符串容错为 `{}`）
3. 应用 `transformParams`（MCP 参数名 → Plugin 参数名映射）
4. 通过 `CommandSender.sendCommand()` 发送命令
5. 应用 `transformResult`（默认使用 `defaultTransformResult`）

**3. `toolResultToText()`** — 结果转文本

将 `ToolResult` 转换为纯文本字符串，供 LLM 消费：

- 文本类型 → 直接提取
- 图片类型 → `[Image: image/png]`
- 超过 4000 字符 → 调用 `summarizeLargeResult()` 压缩

#### 大结果智能压缩 (`summarizeLargeResult`)

| 场景 | 压缩策略 |
|------|---------|
| `batch_design` 结果 | 保留 nodeId/nodeType/error，裁剪节点详情 |
| `batch_get` 结果 | 保留 id/name/type/childCount，裁剪完整节点树 |
| 其他 | 前 3500 字符 + 截断提示 |

---

## 5. AI Provider 子系统

### 5.1 AIProvider 接口

**文件**: `providers/provider.interface.ts`

```typescript
interface AIProvider {
  readonly name: string;
  chatCompletion(params: ChatCompletionParams): AsyncGenerator<ChatCompletionChunk>;
}
```

统一的流式输出格式 `ChatCompletionChunk`:

| `type` | 说明 |
|--------|------|
| `text_delta` | 文本增量 |
| `thinking_delta` | 思考过程增量（Anthropic Extended Thinking） |
| `thinking_done` | 思考过程结束 |
| `tool_call` | 新工具调用（含 id, name, arguments） |
| `tool_call_delta` | 工具调用参数增量 |
| `finish` | 响应结束（reason: stop / tool_calls / length） |

### 5.2 AIProviderFactory

**文件**: `providers/provider.factory.ts`

工厂类，根据 `AgentConfig.provider` 创建对应的 Provider 实例。

| Provider Type | 实现类 | 适用模型 |
|--------------|--------|---------|
| `anthropic` | `AnthropicProvider` | Claude 系列 |
| `deepseek` | `OpenAICompatProvider` | DeepSeek 系列 |

**缓存策略**: 按 `provider:apiKey:baseUrl` 缓存实例，避免重复创建 SDK client。

### 5.3 AnthropicProvider

**文件**: `providers/anthropic.provider.ts`

使用官方 `@anthropic-ai/sdk`，支持 Anthropic Messages API 原生格式。

#### 特性

- **Extended Thinking**: 对 `claude-sonnet-4+` / `claude-opus-4+` 自动启用
  - `budget_tokens = max(1024, maxTokens * 0.6)`
  - 强制 `temperature = 1`（Extended Thinking 要求）
- **消息格式转换**: 统一 `ChatMessage[]` → Anthropic 格式
  - `system` 消息提取为顶层 `system` 参数
  - `tool` 结果 → `role: 'user'` + `type: 'tool_result'`
  - 连续同角色消息自动合并（Anthropic 要求严格交替）
- **多模态支持**: base64 图片和 URL 图片
- **流式事件映射**:
  - `content_block_start(tool_use)` → `tool_call`
  - `content_block_start(thinking)` → 标记 thinking 块
  - `content_block_delta(text_delta)` → `text_delta`
  - `content_block_delta(input_json_delta)` → `tool_call_delta`
  - `content_block_delta(thinking_delta)` → `thinking_delta`
  - `content_block_stop` (thinking) → `thinking_done`
  - `message_delta` → `finish`

### 5.4 OpenAICompatProvider

**文件**: `providers/openai-compat.provider.ts`

基于原生 `fetch` 实现的 OpenAI Chat Completions API 兼容 Provider。

#### 特性

- **通用兼容**: 支持所有 OpenAI 格式 API（DeepSeek、OpenAI、其他兼容服务）
- **SSE 流解析**: 自定义 `parseSSEStream()` 解析 `data:` 行
- **Tool Call ID 跟踪**: 使用 `indexToId` Map 跟踪 tool_call 的 index → id 映射
  - OpenAI 流式模式中，`id` 仅在第一个 chunk 发送
  - 后续 delta chunk 使用 `index` 关联
  - DeepSeek 可能发送空字符串 `id`，做了兼容处理
- **多模态支持**: 用户消息支持 `image_url` 格式
- **API 路径**: `{baseUrl}/v1/chat/completions`

---

## 6. 数据流与时序

### 6.1 请求生命周期

```
Client                Controller           Service              Loop                Provider          Plugin
  │                      │                    │                   │                    │                 │
  │─ POST /chat ────────>│                    │                   │                    │                 │
  │                      │─ validateToken ───>│                   │                    │                 │
  │                      │─ hasPlugin ───────>│(ChannelService)   │                    │                 │
  │                      │<── true ──────────-│                   │                    │                 │
  │<── SSE headers ─────-│                    │                   │                    │                 │
  │                      │─ executeTurn() ───>│                   │                    │                 │
  │                      │                    │─ buildContext() ─>│(ContextInjector)   │                 │
  │                      │                    │                   │                    │─ GET_EDITOR ───>│
  │                      │                    │                   │                    │<── state ───────│
  │<── context_loading ──│<───────────────────│                   │                    │                 │
  │<── context_update ───│<───────────────────│                   │                    │                 │
  │                      │                    │─── run() ────────>│                    │                 │
  │                      │                    │                   │─ chatCompletion ──>│                 │
  │<── token ────────────│<───────────────────│<── text_delta ────│<── stream ────────-│                 │
  │<── tool_start ───────│<───────────────────│<── tool_call ─────│                    │                 │
  │                      │                    │                   │─ executeToolCall ─────────────────>│
  │                      │                    │                   │<── result ────────────────────────-│
  │<── tool_result ──────│<───────────────────│<──────────────────│                    │                 │
  │                      │                    │                   │─ chatCompletion ──>│ (with results)  │
  │<── token ────────────│<───────────────────│<── text_delta ────│<── stream ────────-│                 │
  │<── done ─────────────│<───────────────────│<── finish ────────│                    │                 │
  │                      │── res.end() ──────>│                   │                    │                 │
```

### 6.2 SSE 事件流协议

客户端接收的 SSE 事件类型：

| 事件名 | 数据结构 | 说明 |
|--------|---------|------|
| `context_loading` | `{ message: string }` | 正在收集编辑器上下文 |
| `context_update` | `{ editorState, selection }` | 编辑器状态快照 |
| `turn_count` | `{ current: number, max: number }` | 当前推理轮次 |
| `thinking` | `{ content: string, done: boolean }` | LLM 思考过程（Claude Extended Thinking） |
| `token` | `{ content: string }` | LLM 文本输出增量 |
| `tool_start` | `{ id, name, arguments }` | 工具调用开始 |
| `tool_result` | `{ id, success, summary, duration, screenshotBase64? }` | 工具执行结果 |
| `error` | `{ code: string, message: string }` | 错误信息 |
| `done` | `{ conversationId, turns, toolCalls }` | 对话完成 |

**错误码**:

| Code | 含义 |
|------|------|
| `PLUGIN_DISCONNECTED` | Figma 插件未连接 |
| `NO_API_KEY` | 缺少 API Key |
| `AGENT_ERROR` | Agent 循环内部错误 |
| `INTERNAL_ERROR` | 控制器层错误 |
| `MAX_FAILURES` | 连续工具失败次数超限 |
| `MAX_TOKENS` | LLM 输出被 token 限制截断 |
| `MAX_TURNS` | 超出最大推理轮次 |

### 6.3 Agent Loop 循环流程

```
                    ┌──────────────┐
                    │  Turn Start  │
                    └──────┬───────┘
                           ▼
                    ┌──────────────┐
                    │ Call LLM     │
                    │ (streaming)  │
                    └──────┬───────┘
                           ▼
                   ┌───────────────┐
                   │ Process Stream│
                   │ text_delta    │
                   │ tool_call(s)  │
                   └───────┬───────┘
                           ▼
                  ┌─────────────────┐
                  │ finish_reason?  │
                  └────┬──────┬─────┘
                       │      │
              tool_calls│      │stop/length
                       ▼      ▼
            ┌──────────────┐ ┌─────┐
            │Execute Tools │ │Done │
            │(parallel)    │ └─────┘
            └──────┬───────┘
                   │
                   ▼
          ┌────────────────┐
          │ Check Failures │
          │ >= MAX?        │
          └───┬──────┬─────┘
              │      │
           No │   Yes│
              ▼      ▼
         ┌────────┐ ┌─────────┐
         │Continue│ │Stop +   │
         │Loop    │ │Error    │
         └────────┘ └─────────┘
```

---

## 7. System Prompt 三层架构

AgentLoop 中的 `buildInitialMessages()` 方法构建三层 System Prompt：

```
┌──────────────────────────────────────────┐
│ Layer 1: Base Skill (Always-On)          │
│ - Agent 角色定义                          │
│ - 方法论和规则                            │
│ - 可用技能列表（{{SKILLS_LIST}} 占位符）   │
│ - 如无技能加载，使用最小化 fallback prompt │
├──────────────────────────────────────────┤
│ Layer 2: Active Skill (可选)             │
│ - /command 显式激活的技能                  │
│ - 任务工作流指令                          │
│ - Design System Context (预加载):         │
│   - Components                           │
│   - Variables                            │
│   - Styles                               │
├──────────────────────────────────────────┤
│ Layer 3: Runtime Context                 │
│ - User Preferences (from memory)         │
│ - Current Editor State (JSON)            │
│ - Selected Node Layout (JSON)            │
└──────────────────────────────────────────┘
```

所有层合并为一条 `role: system` 消息，后接会话历史消息。

---

## 8. 护栏机制

| 护栏 | 常量 | 作用 |
|------|------|------|
| 最大推理轮次 | `MAX_AGENT_TURNS` | 防止无限循环 |
| 单轮最大工具调用数 | `MAX_TOOL_CALLS_PER_TURN` | 限制单次 LLM 轮次中的工具调用数量 |
| 最大连续失败数 | `MAX_CONSECUTIVE_FAILURES` | 连续工具执行失败后自动停止 |
| SSE Keepalive | `SSE_KEEPALIVE_INTERVAL` | 防止代理/防火墙超时断连 |
| Plugin 等待超时 | 5 秒 (500ms × 10) | 等待 Figma Plugin 自动连接 |
| 大结果压缩 | 4000 字符阈值 | 防止工具结果撑爆上下文窗口 |

---

## 9. 会话管理

**当前阶段**: Phase 1 — 内存存储

```typescript
// 会话数据结构
{
  id: string;            // nanoid 生成
  token: string;         // 关联的 token
  messages: ChatMessage[]; // 完整消息历史
  createdAt: number;     // 创建时间戳
  updatedAt: number;     // 最后更新时间戳
}
```

**API**:

| 操作 | 方法 |
|------|------|
| 创建/恢复会话 | `executeTurn()` 内部自动处理 |
| 列出会话 | `listConversations(token)` → 按 updatedAt 降序 |
| 删除会话 | `deleteConversation(token, conversationId)` → token 鉴权 |

> **演进计划**: Phase 3 将引入 SQLite `ConversationStore` 实现持久化。

---

## 10. 技能系统集成

Agent 模块与技能系统的集成包含两个方面：

### 技能加载

- `AgentService.onModuleInit()` 从 `{cwd}/skills` 目录加载技能
- 使用 `SkillRegistry` 管理技能注册和激活

### 技能激活

- 用户消息以 `/command` 格式触发显式技能激活
- 正则匹配: `/^\/([a-zA-Z][a-zA-Z0-9-]*)\s*([\s\S]*)$/`
- 激活流程:
  1. 从消息中提取 `skillId`
  2. `skillRegistry.get(skillId)` 查找技能
  3. `skillRegistry.activate(skillId, sender)` 激活（可能预加载设计上下文）
  4. 激活后的 `ActivatedSkill` 注入 `AgentContext`
  5. 在 System Prompt Layer 2 中注入技能指令和设计上下文

---

## 11. 依赖关系

### 内部依赖

| 依赖 | 来源 | 用途 |
|------|------|------|
| `TokenService` | `TokenModule` | Token 验证 |
| `BridgeService` | `BridgeModule` | 创建 CommandSender（与 Plugin 通信） |
| `ChannelService` | `RelayModule` | 检查 Plugin 连接状态 |

### 外部依赖

| 包 | 用途 |
|---|------|
| `@vibe-design/shared` | 共享类型定义、常量（SSE 事件、配置默认值、护栏常量） |
| `@vibe-design/mcp-server` | MCP 工具定义、`CommandSender`、`SkillRegistry` |
| `@anthropic-ai/sdk` | Anthropic Claude API SDK |
| `nanoid` | 会话 ID 生成 |
| `zod` | 工具参数 Schema 定义 |

---

## 12. 配置与环境变量

### 环境变量

| 变量 | 必须 | 说明 |
|------|------|------|
| `BUILTIN_API_KEY` | 推荐 | 内置 API Key，客户端未提供时使用 |

### 默认配置（来自 `@vibe-design/shared`）

| 配置项 | 常量 | 说明 |
|--------|------|------|
| `provider` | `DEFAULT_PROVIDER` | 默认 AI Provider |
| `model` | `DEFAULT_MODEL` | 默认模型 |
| `baseUrl` | `DEFAULT_BASE_URL` | 默认 API 基础 URL |
| `temperature` | `DEFAULT_TEMPERATURE` | 默认温度 |
| `maxTokens` | `DEFAULT_MAX_TOKENS` | 默认最大 token 数 |

### 配置优先级

```
客户端配置 (body.config) > 环境变量 (BUILTIN_API_KEY) > 共享默认值 (DEFAULT_*)
```

---

## 13. API 参考

### POST /api/agent/:token/chat

**请求**:

```typescript
interface AgentChatRequest {
  message: string;                    // 用户消息（必填）
  conversationId?: string;            // 会话 ID（可选，新建时自动生成）
  config?: Partial<AgentConfig>;      // AI 配置（可选）
}

interface AgentConfig {
  provider: AIProviderType;           // 'anthropic' | 'deepseek'
  apiKey: string;                     // API Key
  model: string;                      // 模型名称
  baseUrl: string;                    // API 基础 URL
  temperature: number;                // 温度
  maxTokens: number;                  // 最大 token 数
}
```

**响应**: `Content-Type: text/event-stream`（SSE 流，事件类型见 [6.2 节](#62-sse-事件流协议)）

### GET /api/agent/:token/conversations

**响应**:

```json
[
  {
    "id": "abc123",
    "createdAt": 1712649600000,
    "updatedAt": 1712649900000,
    "messageCount": 4
  }
]
```

### DELETE /api/agent/:token/conversations/:id

**响应**:

```json
{ "deleted": true }
```

**错误响应**:

| 状态码 | 场景 |
|--------|------|
| 401 | Token 无效 |
| 400 | 消息为空 |
| 404 | 会话不存在 |
