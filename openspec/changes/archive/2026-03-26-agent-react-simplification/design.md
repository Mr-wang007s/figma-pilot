# Agent ReAct Simplification — Design

## Context

vibe-design Agent 模块当前架构：

```
AgentService.executeTurn()
  → ContextInjector.buildContext()     [4 次 CommandSender 调用]
  → AgentLoop.run()
      → LLM streaming
      → tool_calls → executeToolCall() [串行]
      → AutoVerifier.verify()          [每次视觉修改 +2 次调用]
      → feed back to LLM
      → loop
```

目标架构（ReAct Pattern）：

```
AgentService.executeTurn()
  → 轻量 context (GET_EDITOR_STATE only)
  → AgentLoop.run()
      → LLM streaming
      → tool_calls → executeToolCall() [并行]
      → feed back to LLM
      → loop (LLM 自主决定是否 get_screenshot)
```

## Goals / Non-Goals

**Goals:**
- 移除 AutoVerifier（整个类 + 所有引用）
- 精简 ContextInjector（去掉设计系统摘要预加载）
- 重写 base.md 为 ReAct 风格（引导式而非指令式）
- 支持并行工具调用
- 调整 Agent 常量

**Non-Goals:**
- 修改 Skills 系统（SkillRegistry 不变）
- 修改 AI Provider 实现
- 修改插件 UI 渲染逻辑（独立 PR）
- 新增任何组件或抽象层

## Decisions

### Decision 1: 完全移除 AutoVerifier，而非改为可选

**Choice**: 删除 `auto-verifier.ts`，而非增加开关。

**Alternatives Considered:**
- 保留 AutoVerifier 但默认关闭（增加配置复杂性）
- 改为 LLM 触发式验证（需要新的工具定义）

**Rationale:**
- `get_screenshot` 和 `snapshot_layout` 已经是 MCP 工具，LLM 可以直接调用
- AutoVerifier 做的事情 = 替 LLM 调这两个工具 + 注入结果。LLM 自己做更灵活
- 消除"Verification Screenshot"这个非标准 UI 元素
- 符合原则："MCP 工具是唯一的能力接口"

### Decision 2: 并行工具执行而非串行

**Choice**: 同一轮 LLM 返回的多个 tool_calls 用 `Promise.allSettled` 并行执行。

**Alternatives Considered:**
- 保持串行（简单但慢）
- 智能依赖分析（复杂、收益不大）

**Rationale:**
- LLM 在同一轮返回多个 tool_calls 时，通常是独立操作（如多个 batch_design）
- `Promise.allSettled` 保证单个失败不影响其他
- 显著减少多工具场景的延迟
- CodeBuddy/Cursor 都是并行执行的

### Decision 3: base.md 重写策略 — 保留格式指南，移除流程强制

**Choice**: 保留 Figma 属性格式指南（fills、gradients、AutoLayout 等），移除 4-Phase 方法论。

**Rationale:**
- 格式指南是**工具使用知识**（"fills 必须是数组格式"）— LLM 不知道就会犯错
- 4-Phase 方法论是**流程指令**（"必须先结构再内容"）— LLM 自己能判断
- 保留前者，移除后者，让 LLM 自主规划

### Decision 4: ContextInjector 保留 editor state，移除设计系统摘要

**Choice**: `buildContext()` 只做 `GET_EDITOR_STATE` + 可选 `SNAPSHOT_LAYOUT`。

**Alternatives Considered:**
- 完全移除 ContextInjector（LLM 自己调 get_editor_state）
- 保留设计系统摘要但做缓存

**Rationale:**
- editor state 每次都不同（选区变化），预注入有价值
- 设计系统摘要在同一文件中基本不变，LLM 按需获取更合理
- 减少 3 次 CommandSender 调用 → 降低对话启动延迟

### Decision 5: 常量调整

**Choice**: `MAX_AGENT_TURNS: 20→12`, `MAX_TOOL_CALLS_PER_TURN: 10→15`

**Rationale:**
- 并行执行后，每轮能做更多事
- 降低总轮次避免 LLM 进入"无限修复"循环
- 12 轮对于大多数设计任务足够（结构→内容→验证→修复 ≈ 8-10 轮）

## Architecture

### 变更前后对比

```
变更前:                              变更后:
┌───────────────────────┐           ┌───────────────────────┐
│ AgentService          │           │ AgentService          │
│  ├─ ContextInjector   │           │  ├─ ContextInjector   │
│  │   ├─ EDITOR_STATE  │           │  │   ├─ EDITOR_STATE  │
│  │   ├─ SNAPSHOT      │           │  │   └─ SNAPSHOT(opt) │
│  │   ├─ COMPONENTS    │           │  │                    │
│  │   ├─ VARIABLES     │           │  ├─ AgentLoop         │
│  │   └─ STYLES        │           │  │   ├─ LLM stream    │
│  ├─ AutoVerifier ←DEL │           │  │   ├─ tools ∥ exec  │
│  ├─ AgentLoop         │           │  │   └─ loop          │
│  │   ├─ LLM stream    │           │  └─ SkillRegistry     │
│  │   ├─ tools serial  │           └───────────────────────┘
│  │   ├─ auto-verify   │
│  │   └─ loop          │
│  └─ SkillRegistry     │
└───────────────────────┘
```

### AgentLoop 简化后流程

```
AgentLoop.run(context):
  messages = buildInitialMessages(context)    // 3 层 prompt (不变)
  
  while (turnCount < MAX_AGENT_TURNS):
    stream = provider.chatCompletion(messages)
    
    // 收集 LLM 响应
    for chunk in stream:
      yield text_delta / thinking / tool_calls
    
    if finish === 'tool_calls':
      // ★ 并行执行所有工具调用
      results = await Promise.allSettled(
        toolCalls.map(tc => executeToolCall(sender, tc, tools))
      )
      
      // 将结果反馈给 LLM
      for result in results:
        messages.push(toolResultMessage)
        yield tool_result SSE event
      
      continue  // LLM 处理工具结果
    
    // finish === 'stop' → 完成
    yield done
    return
```

### base.md 重写方向

```markdown
# 当前 (指令式, 138 行)          # 目标 (引导式, ~80 行)
                                  
## Methodology: 4 Phases           ## Approach
- Phase 1: Observe & Plan          - 理解用户需求
- Phase 2: Structure               - 检查当前状态（如需要）
- Phase 3: Content                  - 直接执行设计操作
- Phase 4: Polish                   - 复杂任务可分批进行
- 每个 Phase 必须验证             - 用 get_screenshot 验证（当你需要时）
                                  
## 长篇 Property Guide             ## Figma Property Quick Ref (保留)
## Rules (10+ 条)                  ## Rules (精简为 5 条核心)
## Interaction Style               (移除 — LLM 自然交互)
```

## File Changes

### 删除文件

| 文件 | 原因 |
|------|------|
| `apps/server/src/agent/auto-verifier.ts` | 完全移除，LLM 通过 MCP 工具自主验证 |

### 修改文件

| 文件 | 变更 |
|------|------|
| `apps/server/src/agent/agent-loop.ts` | 移除 AutoVerifier 引用；工具调用改为并行 `Promise.allSettled`；移除验证相关 yield |
| `apps/server/src/agent/agent.service.ts` | 移除 AutoVerifier 注入；移除构造函数中的 AutoVerifier 参数 |
| `apps/server/src/agent/agent.module.ts` | 从 providers 中移除 AutoVerifier |
| `apps/server/src/agent/context-injector.ts` | 移除 `gatherDesignSystemSummary()` 方法；`buildContext()` 只做 GET_EDITOR_STATE + 可选 SNAPSHOT_LAYOUT；`formatContextForPrompt()` 移除 designSystemSummary 段 |
| `apps/server/skills/core/base.md` | 重写为 ReAct 风格（~80 行）|
| `packages/shared/src/agent-constants.ts` | `MAX_AGENT_TURNS: 20→12`, `MAX_TOOL_CALLS_PER_TURN: 10→15` |

### 不改的文件（确认范围边界）

| 文件 | 为什么不改 |
|------|-----------|
| `tool-adapter.ts` | 纯工具执行桥，无验证逻辑 |
| `agent.controller.ts` | SSE 流透传，不含业务逻辑 |
| `providers/` | AI Provider 不涉及 |
| `SkillRegistry` | Skills 系统独立，不变 |
