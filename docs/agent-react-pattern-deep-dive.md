# Agent ReAct 模式深度分析

> **核心文件**: `apps/server/src/agent/agent-loop.ts`
>
> **最后更新**: 2026-04-09

---

## 目录

- [1. ReAct 模式简介](#1-react-模式简介)
- [2. 实现原理](#2-实现原理)
  - [2.1 三阶段循环](#21-三阶段循环)
  - [2.2 代码映射](#22-代码映射)
- [3. 核心循环详解](#3-核心循环详解)
  - [3.1 循环入口](#31-循环入口)
  - [3.2 Reasoning 阶段](#32-reasoning-阶段)
  - [3.3 Acting 阶段](#33-acting-阶段)
  - [3.4 Observation 阶段](#34-observation-阶段)
  - [3.5 循环终止条件](#35-循环终止条件)
- [4. 流式处理机制](#4-流式处理机制)
  - [4.1 LLM 流式响应处理](#41-llm-流式响应处理)
  - [4.2 Tool Call 流式参数拼装](#42-tool-call-流式参数拼装)
- [5. 并行工具执行](#5-并行工具执行)
- [6. 护栏机制](#6-护栏机制)
- [7. System Prompt 三层架构](#7-system-prompt-三层架构)
- [8. 消息历史演进示例](#8-消息历史演进示例)
- [9. 与经典 ReAct 的差异](#9-与经典-react-的差异)

---

## 1. ReAct 模式简介

ReAct（**Re**asoning + **Act**ing）是 2022 年由 Yao et al. 提出的 LLM Agent 范式（[论文链接](https://arxiv.org/abs/2210.03629)），其核心思想是让 LLM 交替执行 **推理（Thought）** 和 **行动（Action）**，并将行动的结果作为 **观测（Observation）** 反馈给 LLM，形成闭环迭代：

```
Thought → Action → Observation → Thought → Action → Observation → ... → Final Answer
```

与传统的 Chain-of-Thought（纯推理）或直接 Tool-Use（纯行动）不同，ReAct 结合了两者的优势：
- **推理** 帮助 LLM 规划、跟踪进度、处理异常
- **行动** 让 LLM 与外部环境（Figma 画布）交互获取真实信息
- **观测** 让 LLM 根据真实结果调整后续策略

---

## 2. 实现原理

### 2.1 三阶段循环

在 `agent-loop.ts` 中，ReAct 的三个阶段通过 LLM Function Calling 协议隐式实现：

```
┌─────────────────────────────────────────────────────────┐
│                    ReAct 循环                             │
│                                                          │
│  ┌──────────────┐                                        │
│  │  Reasoning   │  LLM 接收消息历史，进行推理              │
│  │  (Thought)   │  输出：文本回答 或 tool_call 决策       │
│  └──────┬───────┘                                        │
│         │                                                │
│         ├── finish_reason = 'stop'  ──→ 最终回答，退出    │
│         │                                                │
│         ├── finish_reason = 'tool_calls' ──┐             │
│         │                                  ▼             │
│         │                        ┌──────────────┐        │
│         │                        │   Acting     │        │
│         │                        │   (Action)   │        │
│         │                        │  执行工具调用  │       │
│         │                        └──────┬───────┘        │
│         │                               │                │
│         │                               ▼                │
│         │                     ┌───────────────┐          │
│         │                     │  Observation  │          │
│         │                     │  工具结果反馈   │         │
│         │                     │  → messages   │          │
│         │                     └───────┬───────┘          │
│         │                             │                  │
│         └─────────────────────────────┘ (continue loop)  │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

**关键点**: LLM **自主决定**何时调用工具、何时直接回答。代码不强制每轮都必须有工具调用 —— 这完全取决于 LLM 的推理判断。

### 2.2 代码映射

| ReAct 阶段 | 代码位置 | 实现方式 |
|-----------|---------|---------|
| **Thought** (推理) | 第 79-134 行 | `provider.chatCompletion()` 流式调用 LLM |
| **Action** (行动) | 第 153-256 行 | `executeToolCall()` + `Promise.allSettled()` 并行执行 |
| **Observation** (观测) | 第 232-236 行 | 工具结果以 `role: 'tool'` 消息追加到 `messages` |
| **循环控制** | 第 71 行 | `while (turnCount < MAX_AGENT_TURNS)` |
| **终止判断** | 第 258-271 行 | `finishReason === 'stop'` 或 `'length'` 时退出 |

---

## 3. 核心循环详解

### 3.1 循环入口

```typescript
// agent-loop.ts 第 63-68 行
async *run(context: AgentContext): AsyncGenerator<AgentSSEEvent> {
  const messages: ChatMessage[] = this.buildInitialMessages(context);
  let turnCount = 0;
  let totalToolCalls = 0;
  let consecutiveFailures = 0;
```

- `messages` 是**可变数组**，在循环中不断追加 assistant 和 tool 消息
- `turnCount` 追踪推理轮次（每调一次 LLM 算一轮）
- `consecutiveFailures` 追踪连续工具失败数

### 3.2 Reasoning 阶段

```typescript
// agent-loop.ts 第 79-134 行
const stream = this.provider.chatCompletion({
  model: context.config.model,
  messages,           // ← 包含完整历史：system + user + 之前的 tool 结果
  tools: this.functionDefs,
  temperature: context.config.temperature,
  maxTokens: context.config.maxTokens,
});
```

LLM 收到的 `messages` 包含了所有之前轮次的工具结果（Observations），基于完整上下文进行推理。

LLM 的输出通过流式方式接收，分为几种 chunk 类型：

| Chunk Type | 含义 | 对应 ReAct |
|-----------|------|-----------|
| `text_delta` | 文本增量（推理文字/最终回答） | Thought / Final Answer |
| `thinking_delta` | 深度思考过程（Claude Extended Thinking） | Internal Thought |
| `tool_call` | 工具调用决策（name + arguments 开始） | Action Decision |
| `tool_call_delta` | 工具参数增量（流式追加） | Action Decision (续) |
| `finish` | 响应结束，携带 `reason` | 阶段转换信号 |

**`finishReason` 决定下一步**:
- `'tool_calls'` → 进入 Acting 阶段
- `'stop'` → 任务完成，退出循环
- `'length'` → Token 上限截断，强制退出

### 3.3 Acting 阶段

当 `finishReason === 'tool_calls'` 时，进入行动阶段：

```typescript
// agent-loop.ts 第 153-193 行
if (finishReason === 'tool_calls' && pendingToolCalls.size > 0) {
  const toExecute = toolCallsList.slice(0, MAX_TOOL_CALLS_PER_TURN);

  // 1. 先通知前端所有工具开始执行
  for (const tc of toExecute) {
    yield { event: 'tool_start', data: { id, name, arguments } };
  }

  // 2. 并行执行所有工具调用
  const results = await Promise.allSettled(
    toolCallInfos.map(({ info }) => executeToolCall(this.sender, info, this.tools)),
  );
}
```

**执行链路**: `LLM tool_call` → `ToolAdapter.executeToolCall()` → `CommandSender.sendCommand()` → **Figma Plugin**

工具调用最终通过 WebSocket Bridge 发送到 Figma Plugin 执行真实的画布操作（创建节点、修改属性、读取布局等）。

### 3.4 Observation 阶段

工具执行结果被格式化并追加到消息历史中：

```typescript
// agent-loop.ts 第 232-236 行
messages.push({
  role: 'tool',
  content: resultText,       // 工具执行结果的文本表示
  tool_call_id: tc.id,       // 关联到对应的 tool_call
});
```

然后通过 `continue` 回到 while 循环顶部，**带着新的 Observation 再次调用 LLM**，开启下一轮 Reasoning。

**关键**: 这里的 `messages` 数组是整个 ReAct 模式的"记忆"，它完整记录了：
```
[system] → [user] → [assistant + tool_calls] → [tool result] → [assistant + tool_calls] → [tool result] → ...
```

### 3.5 循环终止条件

| 条件 | 代码位置 | 触发场景 |
|------|---------|---------|
| LLM 主动停止 | 第 258-271 行 | `finishReason === 'stop'` — LLM 认为任务完成 |
| Token 限制 | 第 260-265 行 | `finishReason === 'length'` — 输出被截断 |
| 连续失败 | 第 238-251 行 | `consecutiveFailures >= MAX_CONSECUTIVE_FAILURES` |
| 轮次耗尽 | 第 71 行 + 274-285 行 | `turnCount >= MAX_AGENT_TURNS` |

---

## 4. 流式处理机制

### 4.1 LLM 流式响应处理

整个 AgentLoop 通过 `async *run()` (AsyncGenerator) 实现流式输出，每个中间步骤都可以实时推送给前端：

```
LLM Stream          AgentLoop              SSE to Client
  │                    │                       │
  ├─ text_delta ──────>├─ yield token ────────>│  用户看到文字逐字出现
  ├─ text_delta ──────>├─ yield token ────────>│
  ├─ thinking_delta ──>├─ yield thinking ─────>│  用户看到思考过程
  ├─ tool_call ───────>├─ (收集到 Map)          │
  ├─ tool_call_delta ─>├─ (追加 arguments)     │
  ├─ finish ──────────>├─ yield tool_start ───>│  用户看到工具开始
  │                    ├─ (执行工具)            │
  │                    ├─ yield tool_result ──>│  用户看到工具结果
```

### 4.2 Tool Call 流式参数拼装

LLM 的 tool_call 参数是流式发送的，需要累积拼装：

```typescript
// 第一个 chunk: tool_call (包含 id, name, 部分 arguments)
case 'tool_call': {
  const tc = { id: chunk.id, name: chunk.name, arguments: chunk.arguments };
  pendingToolCalls.set(chunk.id, tc);
  break;
}

// 后续 chunks: tool_call_delta (仅包含 arguments 增量)
case 'tool_call_delta': {
  const existing = pendingToolCalls.get(chunk.id);
  if (existing) {
    existing.arguments += chunk.arguments;  // 累积拼接
  }
  break;
}
```

使用 `Map<id, toolCall>` 结构确保多个并行 tool_call 的参数不会混淆。

---

## 5. 并行工具执行

本实现的一个重要优化：**单轮多工具并行执行**。

```typescript
// agent-loop.ts 第 189-191 行
const results = await Promise.allSettled(
  toolCallInfos.map(({ info }) => executeToolCall(this.sender, info, this.tools)),
);
```

使用 `Promise.allSettled()`（而非 `Promise.all()`）的原因：
- **不因单个工具失败而中断其他工具** — 即使某个工具超时或报错，其他工具的结果仍然可用
- **所有结果都能反馈给 LLM** — LLM 可以看到哪些成功、哪些失败，据此调整策略

典型场景：LLM 可能在一轮中同时调用 `create_frame` + `set_properties`，两个操作并行发送到 Figma Plugin 执行。

---

## 6. 护栏机制

ReAct 循环如果不加限制，可能陷入无限循环。本实现有三重护栏：

### 6.1 最大轮次限制 (`MAX_AGENT_TURNS`)

```typescript
while (turnCount < MAX_AGENT_TURNS) {
  turnCount++;
  // ...
}
// 超出 → yield error(MAX_TURNS) + done
```

防止 LLM 在复杂任务中无限推理。

### 6.2 单轮工具数量限制 (`MAX_TOOL_CALLS_PER_TURN`)

```typescript
const toExecute = toolCallsList.slice(0, MAX_TOOL_CALLS_PER_TURN);
```

防止 LLM 在单轮中生成过多工具调用导致并发过高。

### 6.3 连续失败熔断 (`MAX_CONSECUTIVE_FAILURES`)

```typescript
if (isSuccess) {
  consecutiveFailures = 0;       // 成功时重置计数
} else {
  consecutiveFailures++;          // 失败时累加
}

if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
  yield { event: 'error', data: { code: 'MAX_FAILURES', ... } };
  return;                         // 熔断退出
}
```

防止 LLM 反复调用失败的工具（例如 Plugin 断连后工具全部超时），避免无效循环浪费资源。

**注意**: 成功一次即重置计数器，只有**连续**失败才会触发熔断。

---

## 7. System Prompt 三层架构

`buildInitialMessages()` 方法构建三层 System Prompt，为 ReAct 循环提供充分的上下文：

```
┌─────────────────────────────────────────────────────┐
│ Layer 1: Base Skill (Always-On)                     │
│ ─────────────────────────────                       │
│ 来源: skillRegistry.getAlwaysOnSkills()             │
│ 内容:                                               │
│   - Agent 角色定义（你是 Figma Design Agent）        │
│   - 方法论和行为规则                                 │
│   - 可用技能列表（动态替换 {{SKILLS_LIST}}）          │
│ 回退: 无技能时使用最小化 prompt                      │
├─────────────────────────────────────────────────────┤
│ Layer 2: Active Skill (可选，/command 触发)          │
│ ─────────────────────────────                       │
│ 来源: context.activatedSkill                        │
│ 内容:                                               │
│   - 技能特定指令（工作流、约束）                      │
│   - 预加载的设计系统上下文:                           │
│     - Components (组件库)                           │
│     - Variables (设计变量)                           │
│     - Styles (样式定义)                             │
├─────────────────────────────────────────────────────┤
│ Layer 3: Runtime Context (动态)                     │
│ ─────────────────────────────                       │
│ 来源: contextInjector + context.memories            │
│ 内容:                                               │
│   - 用户偏好 (memory)                               │
│   - 当前编辑器状态 (文件名、页面、选中节点)           │
│   - 选中节点布局快照                                 │
└─────────────────────────────────────────────────────┘
          ↓ 合并为一条 system 消息
[system] + [历史 user/assistant/tool 消息] = messages[]
          ↓ 传入 LLM
```

这确保了 LLM 在每轮 Reasoning 时都拥有：角色认知 + 任务指令 + 实时环境信息。

---

## 8. 消息历史演进示例

以"创建一个蓝色按钮"任务为例，展示 `messages` 数组的演进过程：

### 初始状态

```
messages = [
  { role: 'system', content: '[Layer1 + Layer2 + Layer3]' },
  { role: 'user', content: '帮我创建一个蓝色的按钮' }
]
```

### Turn 1: LLM 决定创建画框

```
messages = [
  { role: 'system', content: '...' },
  { role: 'user', content: '帮我创建一个蓝色的按钮' },
  { role: 'assistant', content: '', tool_calls: [
    { id: 'call_1', function: { name: 'create_frame', arguments: '{"width":120,"height":40}' } }
  ]},
  { role: 'tool', tool_call_id: 'call_1', content: '{"nodeId":"1:23","type":"FRAME"}' }
]
```

### Turn 2: LLM 设置蓝色背景 + 添加文字

```
messages = [
  ...上面所有消息...,
  { role: 'assistant', content: '', tool_calls: [
    { id: 'call_2', function: { name: 'batch_design', arguments: '...' } }
  ]},
  { role: 'tool', tool_call_id: 'call_2', content: '{"results":[...]}' }
]
```

### Turn 3: LLM 认为完成，给出最终回答

```
messages = [
  ...上面所有消息...,
  { role: 'assistant', content: '已为您创建了一个蓝色按钮，...' }
  // finishReason = 'stop' → 循环结束
]
```

每一轮 `messages` 都在增长，LLM 能"看到"自己之前做了什么、结果如何，从而做出合理的下一步决策。

---

## 9. 与经典 ReAct 的差异

| 维度 | 经典 ReAct（论文） | 本实现 |
|------|------------------|--------|
| **Thought 表达** | 显式文本标签 `Thought:` | 隐式 — LLM 通过 Function Calling 协议的 `text_delta` 和 `tool_call` 分支表达 |
| **Action 执行** | 单工具串行 | 多工具并行（`Promise.allSettled`） |
| **Observation 格式** | 纯文本 | 结构化 JSON + 智能压缩（大结果自动摘要） |
| **输出方式** | 批量返回 | 全链路流式 SSE（`AsyncGenerator`） |
| **安全机制** | 无 | 三重护栏（轮次 / 工具数 / 连续失败） |
| **上下文管理** | 简单拼接 | 三层 System Prompt + 编辑器状态注入 |
| **深度思考** | 不支持 | 支持 Claude Extended Thinking 透传 |
| **环境** | 文本问答 / Web 搜索 | Figma 画布实时操控 |

**总结**: 本实现保留了 ReAct 的核心思想（推理-行动循环），但通过 Function Calling、流式传输、并行执行等工程手段进行了大量增强，使其适用于实时设计工具交互的场景。
