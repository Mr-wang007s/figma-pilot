# Chat Agent Integration — Design

## Context

Design Pilot 是一个 AI 驱动的 Figma 设计自动化插件。当前通过 MCP 协议连接外部 AI 工具（Cursor、Claude Desktop）实现自然语言转设计操作。项目为 Turborepo monorepo 结构：

- `packages/shared` — 通信协议、类型定义、常量
- `packages/mcp-server` — MCP Server 工厂 + 15 个 Figma 工具定义（ToolDefinition with Zod schema）
- `apps/server` — NestJS 云服务（TokenModule、RelayModule、BridgeModule、McpModule）
- `apps/figma-plugin` — Figma 插件（双进程：UI React + Sandbox code.ts）

**本次变更**: 在 Plugin 中内置 AI Design Agent，用户直接对话即可操作设计，零配置、所见所得。Agent 独立于 MCP 模式，两者并存。

## Goals / Non-Goals

**Goals:**
- 在 Server 端实现完整的 Agent Loop（感知 → 规划 → 执行 → 验证）
- 复用已有的 ToolDefinition、CommandSender、BridgeService 作为 Agent 的执行层
- Plugin UI 新增 Chat 面板，支持 Tab 切换（Chat / Settings）
- 支持多 AI Provider（OpenAI、Anthropic），可插拔切换
- Agent 支持多模态——截图验证 + AI 生图
- Agent 支持长期记忆——记住用户设计偏好和操作模式
- 破坏性操作（大量删除）需要用户确认

**Non-Goals:**
- Agent 和 MCP 共享对话历史或上下文（完全独立的两个模块）
- 实时协作（多人同时对话操作同一个文件）
- Plugin 端运行 LLM（所有推理在 Server 端完成）
- 自定义 Agent 工作流编排 UI（V1 使用固定的 Agent Loop）
- 语音输入/输出

## Decisions

### Decision 1: Agent Loop 采用混合模式

**Choice**: Server 端编排 + LLM 原生 Tool Use 推理

```
AgentOrchestrator (Server 端)
├── 框架层: 生命周期管理、护栏控制、上下文窗口
├── 推理层: LLM 决定下一步工具调用（function calling）
└── 增强层: 自动上下文注入、操作后截图验证、错误重试
```

**Rationale**:
- Server 端做编排和护栏（最大轮数、Token 预算、错误恢复）——可控性强
- LLM 做推理和决策（选择工具、分析结果、判断完成）——灵活适应性强
- 增强层提供 Agent 特有能力（自动验证、上下文刷新）——普通 Chat 没有的能力
- 不硬编码执行流程，LLM 可根据具体情况灵活调整策略

**Alternatives considered**:
- 纯 LLM Agent（无 Server 编排）: 缺少护栏，可能无限循环消耗 Token
- 纯状态机 Agent（硬编码流程）: 不灵活，无法处理多样化的设计任务
- 客户端 Agent（Plugin 端推理）: Figma Plugin iframe 网络限制多，且无法运行 LLM SDK

### Decision 2: Chat 通道使用独立 HTTP SSE

**Choice**: Agent Chat 使用 `POST /api/agent/:token/chat` 返回 SSE 流，独立于已有 WebSocket 命令通道。

```
Plugin UI ──── HTTP SSE ────→ Server AgentModule (Chat 流)
Plugin UI ──── WebSocket ────→ Server RelayModule (命令执行)
```

**Rationale**:
- Figma Plugin UI（iframe）可以直接发 HTTP 请求，有完整的网络能力
- SSE 天然支持流式 token 输出（打字机效果），实现简单
- Chat 流和命令流解耦——Agent 对话中断不影响命令执行，反之亦然
- 已有的 WebSocket 链路专注于"命令执行"，无需改动

**Alternatives considered**:
- 复用 WebSocket: 消息混杂，WS 断开影响聊天，流式响应实现复杂
- 独立 WebSocket: 过度设计，SSE 已足够满足单向流式输出需求

### Decision 3: 复用 ToolDefinition 通过 Schema 转换

**Choice**: 新增 `tool-schema-converter` 将 Zod ToolDefinition 自动转换为 LLM function calling 的 JSON Schema。

```
packages/mcp-server/tools/
├── design-tools.ts    ─┐
├── read-tools.ts       │  ToolDefinition[] (Zod schema)
├── style-tools.ts      │      │
├── canvas-tools.ts     │      ├── MCP 模式: McpServer.tool() 注册
├── export-tools.ts    ─┘      └── Agent 模式: → JSON Schema → LLM functions
└── tool-schema-converter.ts (新增)
```

**Rationale**:
- 同一套工具定义同时服务两种模式，避免维护两份工具描述
- Zod schema 可以通过 `zod-to-json-schema` 库自动转换，零手动维护
- ToolDefinition 已包含 name、description、schema、command、transformParams——所有 Agent 需要的信息
- 新增工具时只需在 tools/ 中添加一处，两种模式自动生效

**Alternatives considered**:
- 手动维护 JSON Schema: 容易不同步，维护成本高
- 使用 LLM SDK 内置的 Zod 支持: OpenAI SDK 支持 Zod，但 Anthropic 不支持，不够通用

### Decision 4: AI Provider 抽象层设计

**Choice**: 定义统一的 `AIProvider` 接口，每个 Provider 独立实现。

```typescript
interface AIProvider {
  chatCompletion(params: ChatCompletionParams): AsyncGenerator<ChatCompletionChunk>;
}

interface ChatCompletionParams {
  model: string;
  messages: ChatMessage[];
  tools?: FunctionDefinition[];
  temperature?: number;
  maxTokens?: number;
}

type ChatCompletionChunk =
  | { type: 'text_delta'; content: string }
  | { type: 'tool_call'; id: string; name: string; arguments: string }
  | { type: 'tool_call_delta'; id: string; arguments: string }
  | { type: 'finish'; reason: 'stop' | 'tool_calls' | 'length' };
```

**Rationale**:
- AsyncGenerator 统一流式输出，无论底层是 OpenAI 还是 Anthropic
- 抽象差异点（消息格式、tool_call 格式、finish_reason），上层 AgentLoop 无需感知
- 新增 Provider 只需实现一个类，不影响已有代码

**Implementation**: V1 先实现 OpenAI Provider（GPT-4o / GPT-4.1），Anthropic Provider 作为 Phase 2。

### Decision 5: Agent 记忆三层架构

**Choice**: 短期记忆 + 工作记忆 + 长期记忆，SQLite 持久化。

```
┌─ 短期记忆 (Conversation Context) ──────────────────┐
│ · 当前对话消息历史                                    │
│ · 实时 Figma 状态（每轮刷新）                         │
│ · 生命周期: 单次对话                                  │
│ · 存储: 内存 + SQLite conversations/messages 表      │
└──────────────────────────────────────────────────────┘

┌─ 工作记忆 (Task State) ─────────────────────────────┐
│ · 当前任务计划和进度                                  │
│ · 已执行的工具调用列表                                │
│ · 当前 turn 数和 token 消耗                          │
│ · 生命周期: 单次对话                                  │
│ · 存储: 内存（AgentLoop 内部状态）                   │
└──────────────────────────────────────────────────────┘

┌─ 长期记忆 (User Preferences) ───────────────────────┐
│ · 用户设计偏好（颜色方案、字体、间距习惯）            │
│ · 常用组件和设计系统信息                              │
│ · 历史操作模式（"这个用户喜欢先建骨架再填内容"）      │
│ · 生命周期: 跨对话持久化                              │
│ · 存储: SQLite memories 表，按 token 隔离            │
│ · 注入方式: 每次对话开始时作为 system prompt 的一部分 │
└──────────────────────────────────────────────────────┘
```

**Rationale**:
- 长期记忆让 Agent 越用越聪明，理解用户的设计习惯
- SQLite 已在项目中使用（Token 存储），零额外基础设施
- 按 token 隔离确保多用户数据安全
- 长期记忆以摘要形式注入 system prompt，不会占用太多 context window

### Decision 6: 操作确认策略

**Choice**: 创建/修改自动执行，大量删除需要用户确认。

```
操作类型              确认策略
─────────────────────────────────
I (Insert)           自动执行
U (Update)           自动执行
C (Clone)            自动执行
M (Move)             自动执行
IMG (Set Image)      自动执行
R (Replace)          自动执行
D (Delete) ≤ 3 个    自动执行
D (Delete) > 3 个    需要确认 ← Agent 暂停，等待用户 approve/reject
```

**Rationale**:
- 大部分设计操作是"可逆"的（Figma 支持 Cmd+Z），自动执行提高效率
- 大量删除可能造成不可逆损失，需要人类确认
- 阈值 3 是一个合理的平衡点——删除 1-3 个节点通常是正常操作，超过 3 个通常意味着批量清理

### Decision 7: 多模态支持

**Choice**: 全面支持多模态——截图作为视觉验证输入，IMG 操作支持 AI 生图。

```
多模态能力矩阵:

输入 (Plugin → LLM):
├─ 文本消息 ✅
├─ 选区截图 ✅ (get_screenshot → base64 → LLM vision)
└─ 布局快照 ✅ (snapshot_layout → 结构化数据)

输出 (LLM → Plugin):
├─ 文本回复 ✅ (流式 token)
├─ 工具调用 ✅ (batch_design, batch_get, etc.)
├─ AI 生图 ✅ (IMG 操作 → AI 生成图片 → 填充到节点)
└─ 验证截图 ✅ (自动截图 → 回传 Chat UI 展示)
```

**Rationale**:
- GPT-4o 和 Claude 都已支持 vision（图片输入），Agent 可以"看到"设计结果
- 已有的 `get_screenshot` 工具返回 base64 图片，直接可作为多模态输入
- 已有的 `IMG` DSL 操作支持 AI 生图（"ai" 类型）和 stock 图片，直接复用
- 视觉验证是 Agent 和简单 Chat 的核心差异——Agent 能真正判断设计结果是否正确

### Decision 8: Plugin UI Tab 布局

**Choice**: 双 Tab 布局——Chat 和 MCP 两个完全独立的功能面板。

```
┌─ Tab Bar ──────────────────────┐
│  💬 Chat (默认)  │  🔌 MCP      │
└────────────────────────────────┘

Chat Tab:                MCP Tab:
┌────────────────────┐  ┌────────────────────┐
│ Agent 状态栏 [⚙]   │  │ ConnectionCard     │
│ 消息列表           │  │ McpConfigCard      │
│ · 用户消息         │  │ ActivityLog        │
│ · Agent 回复       │  └────────────────────┘
│ · ToolCallCard     │
│ · ScreenshotCard   │
│ 输入框             │
└────────────────────┘

首次使用（无 API Key）:
┌────────────────────┐
│ Agent 状态栏 [⚙]   │
│                    │
│ Welcome 引导       │
│ AgentConfigCard    │
│   · Provider       │
│   · API Key        │
│   · Model          │
│   · Save           │
│                    │
│ 输入框 (disabled)  │
└────────────────────┘
```

**Rationale**:
- Chat 和 MCP 是两个完全独立的功能，互不干扰
- Chat Tab 内嵌 Agent 配置（首次引导 + 状态栏设置图标），无需切 Tab 即可配置
- MCP Tab 保留原有的连接管理、MCP 配置和活动日志
- Tab 切换避免界面拥挤——Figma Plugin 宽度仅 350px，空间有限

## Architecture: Agent Module 在 NestJS 中的位置

```
AppModule
  │
  ├── HealthModule (已有)
  ├── TokenModule (已有)
  ├── RelayModule (已有)
  ├── BridgeModule (已有) ◄──── Agent 和 MCP 共享
  ├── McpModule (已有, 完全不变)
  │
  └── AgentModule (新增)
       ├── AgentController         POST /api/agent/:token/chat (SSE)
       │                           GET  /api/agent/:token/conversations
       │                           DELETE /api/agent/:token/conversations/:id
       │                           GET  /api/agent/:token/config
       │                           PUT  /api/agent/:token/config
       ├── AgentService            executeTurn() → AgentLoop
       ├── AgentLoop               run() → AsyncGenerator<AgentEvent>
       ├── ContextInjector         buildContext() → 采集 Figma 状态
       ├── AutoVerifier            verify() → 截图 + 布局检查
       ├── ToolAdapter             toFunctions() → ToolDef → JSON Schema
       ├── ConversationStore       SQLite: conversations + messages
       ├── MemoryStore             SQLite: memories (长期记忆)
       ├── AIProviderFactory       创建 Provider 实例
       │   ├── OpenAIProvider      GPT-4o / GPT-4.1
       │   └── AnthropicProvider   Claude Sonnet 4 / Opus 4
       └── imports: [TokenModule, BridgeModule, RelayModule]
```

## Data Flow: Agent Chat 完整时序

```
 Plugin UI          Plugin code.ts       Server AgentModule         LLM Provider
     │                    │                    │                       │
     │ 用户输入消息        │                    │                       │
     ├──── POST /api/agent/:token/chat ───────►│                       │
     │     { message, conversationId }         │                       │
     │                                          │                       │
     │ ◄── SSE: context_loading ───────────── │                       │
     │                                          │                       │
     │                    │ ◄── sendCommand ── │ GET_EDITOR_STATE      │
     │                    │ ── response ─────► │                       │
     │                                          │                       │
     │ ◄── SSE: context_update ───────────── │                       │
     │                                          │                       │
     │                                          ├── chatCompletion ───►│
     │                                          │   (stream + tools)   │
     │ ◄── SSE: token ──────────────────────  │ ◄── text_delta ──────│
     │ ◄── SSE: token ──────────────────────  │ ◄── text_delta ──────│
     │                                          │ ◄── tool_call ───────│
     │                                          │                       │
     │ ◄── SSE: tool_start ─────────────────  │                       │
     │     { name: "batch_design", args }      │                       │
     │                                          │                       │
     │                    │ ◄── sendCommand ── │ BATCH_DESIGN          │
     │    (Figma实时变化)  │                    │                       │
     │                    │ ── response ─────► │                       │
     │                                          │                       │
     │ ◄── SSE: tool_result ─────────────────  │                       │
     │     { success, summary }                │                       │
     │                                          │                       │
     │                    │ ◄── sendCommand ── │ GET_SCREENSHOT (验证) │
     │                    │ ── response ─────► │                       │
     │                                          │                       │
     │ ◄── SSE: verify_screenshot ──────────  │                       │
     │     { base64, analysis }                │                       │
     │                                          │── tool result ───────►│
     │                                          │ ◄── text_delta ──────│
     │ ◄── SSE: token ──────────────────────  │                       │
     │     "设计已完成，效果如截图所示"           │                       │
     │                                          │                       │
     │ ◄── SSE: done ───────────────────────  │                       │
     │     { turns, toolCalls, usage }         │                       │
```

## Agent Loop 状态机

```
                         ┌──────────────┐
                         │    IDLE      │
                         └──────┬───────┘
                                │ user message
                                ↓
                    ┌───────────────────────┐
                    │  CONTEXT_GATHERING    │ 采集 Figma 上下文
                    └───────────┬───────────┘
                                │
                                ↓
                    ┌───────────────────────┐
              ┌────►│   LLM_REASONING      │ LLM 推理+决策
              │     └───────────┬───────────┘
              │        ┌───────┴───────┐
              │        ↓               ↓
              │  ┌──────────┐  ┌──────────────┐
              │  │TEXT_ONLY │  │TOOL_CALLING  │
              │  └────┬─────┘  └──────┬───────┘
              │       │               ↓
              │       │        ┌──────────────┐
              │       │        │ EXECUTING    │ 执行工具
              │       │        └──────┬───────┘
              │       │               ↓
              │       │        ┌──────────────┐
              │       │        │ VERIFYING    │ 自动验证
              │       │        └──────┬───────┘
              │       │        ┌──────┴──────┐
              │       │        ↓             ↓
              │       │  ┌──────────┐ ┌──────────┐
              │       │  │NEEDS_    │ │CONTINUE  │──┐
              │       │  │CONFIRM   │ └──────────┘  │
              │       │  └────┬─────┘               │
              │       │       │ user confirms       │
              │       │       └──────────┐          │
              │       │                  │          │
              │       └──────────────────┴──────────┘
              │                          │
              └──────────────────────────┘ (feed back to LLM)

  护栏:
  · max_turns = 20 (单次对话最大循环数)
  · max_tool_calls_per_turn = 10
  · 连续失败 3 次 → 停止并报告
  · Token 预算控制
```

## SSE Event Types

```typescript
type AgentSSEEvent =
  // 流式文本 token
  | { event: 'token';             data: { content: string } }
  // 上下文加载中
  | { event: 'context_loading';   data: { message: string } }
  // 上下文更新
  | { event: 'context_update';    data: { editorState: unknown; selection?: unknown[] } }
  // 工具调用开始
  | { event: 'tool_start';        data: { id: string; name: string; arguments: unknown } }
  // 工具调用结果
  | { event: 'tool_result';       data: { id: string; success: boolean; summary: string } }
  // 验证截图
  | { event: 'verify_screenshot'; data: { base64: string; nodeId: string; analysis?: string } }
  // 验证布局
  | { event: 'verify_layout';     data: { problems: LayoutProblem[]; analysis?: string } }
  // Agent 状态
  | { event: 'turn_count';        data: { current: number; max: number } }
  // 需要确认
  | { event: 'needs_confirm';     data: { action: string; reason: string } }
  // 完成
  | { event: 'done';              data: { conversationId: string; turns: number; toolCalls: number } }
  // 错误
  | { event: 'error';             data: { code: string; message: string } };
```

## SQLite Schema Extensions

```sql
-- 对话
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  title TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  status TEXT DEFAULT 'active'  -- active | archived
);

-- 消息
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  role TEXT NOT NULL,           -- user | assistant | tool
  content TEXT,                 -- 文本内容 or JSON
  tool_calls TEXT,              -- JSON: tool call array
  tool_call_id TEXT,            -- 关联的 tool call ID
  created_at INTEGER NOT NULL
);

-- 长期记忆
CREATE TABLE memories (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  category TEXT NOT NULL,       -- preference | component | pattern
  content TEXT NOT NULL,        -- 记忆内容
  relevance REAL DEFAULT 1.0,  -- 相关性权重
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL
);

CREATE INDEX idx_conversations_token ON conversations(token);
CREATE INDEX idx_messages_conversation ON messages(conversation_id);
CREATE INDEX idx_memories_token ON memories(token);
```

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| LLM API 调用成本高（多轮 Agent Loop） | High | Medium | 护栏控制 max_turns=20；Token 预算管理；用户自带 Key |
| 截图验证增加延迟（每轮+1-2s） | High | Low | 仅视觉修改后验证；用户可在设置中关闭自动验证 |
| 长期记忆可能引入偏见 | Medium | Low | 记忆有 relevance 权重衰减；用户可手动清除记忆 |
| 多 Provider 接口差异 | Medium | Medium | 统一的 AIProvider 抽象层；V1 仅实现 OpenAI |
| Figma Plugin iframe 网络限制 | Low | High | HTTP SSE 在 iframe 中工作良好；已验证 fetch API 可用 |
| Agent 死循环（工具不断失败重试） | Medium | High | 连续 3 次失败自动停止；max_turns 硬限制 |
| 用户 API Key 安全性 | Medium | High | Key 仅在请求中携带，Server 不持久化用户 Key |

## Implementation Strategy

分 4 个 Phase 推进，每个 Phase 可独立交付价值：

### Phase 1: MVP Agent Loop + Chat UI (核心价值)
Server: AgentModule 骨架、AgentLoop、ToolAdapter、OpenAI Provider
Plugin: ChatPanel、ChatInput、ChatMessage、agent-manager、Tab 布局
目标: 用户可以在 Figma 中和 Agent 对话，Agent 能调用工具操作设计

### Phase 2: 上下文增强 + 验证 (所见所得)
Server: ContextInjector、AutoVerifier
Plugin: ToolCallCard、ScreenshotCard
目标: Agent 自动感知设计状态，操作后自动验证，Chat UI 展示验证截图

### Phase 3: 记忆 + 多 Provider (智能化)
Server: ConversationStore、MemoryStore、AnthropicProvider
Plugin: AgentConfigCard（配置 Key/模型/Provider）
目标: 对话历史持久化，Agent 长期记忆，支持多模型切换

### Phase 4: 体验打磨 (差异化)
确认机制、快捷指令、Markdown 渲染优化、错误恢复策略
目标: 生产级体验，处理各种边缘情况
