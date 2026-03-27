# Proposal: Agent ReAct Simplification

## Why

当前 Agent 模块存在三个核心问题，导致体验"生硬"且与主流 Agent 实现差距明显：

### 1. AutoVerifier 自动验证 — 不必要的复杂性

每次 `batch_design` 执行后，`AutoVerifier` 自动调用 `GET_SCREENSHOT` + `SNAPSHOT_LAYOUT`，产生 `verify_screenshot` / `verify_layout` SSE 事件。这些事件：
- **不是 MCP 工具**，在 UI 上显示为 "Verification Screenshot" 非标准元素
- **LLM 并不需要**每次修改都验证 — 小改动完全不需要截图
- **浪费 token**：每次截图的 base64 数据注入到 LLM 消息历史中
- **增加延迟**：每次视觉修改额外多 2 次 CommandSender 往返

对比 CodeBuddy/Cursor 等主流工具：LLM **自己决定**什么时候调 `get_screenshot` 验证。

### 2. System Prompt 过度指令化 — "规划 20 步"

`base.md` 强制 4 Phase 方法论（Observe→Structure→Content→Polish），DeepSeek v3.2 收到这种刚性指令后：
- 倾向于输出冗长的 step-by-step 计划（UI 上显示 Phase 1/2/3/4）
- 每个微小操作都汇报为一个"步骤"
- 简单任务（改颜色、移动元素）也走完整 4 Phase 流程

### 3. ContextInjector 重度预加载 — 每次对话 4 次额外调用

每次对话开始前，`ContextInjector.buildContext()` 执行：
- `GET_EDITOR_STATE` （必要）
- `SNAPSHOT_LAYOUT` （仅选区有节点时）
- `GET_LOCAL_COMPONENTS` + `GET_VARIABLES` + `GET_LOCAL_STYLES` （仅统计数量）

后 3 项纯粹是"设计系统摘要"统计，LLM 完全可以按需自己调这些工具。

## What Changes

### 核心原则

> "最成功的实现往往使用简单、可组合的模式，而不是复杂的框架。"
> — Anthropic, Building Effective Agents

采用 **ReAct Pattern**（Reasoning + Acting）：让 LLM 自主决策工具调用，移除所有替 LLM 做决定的自动化层。

### 1. 移除 AutoVerifier

完全删除 `auto-verifier.ts`。LLM 通过已有的 `get_screenshot` 和 `snapshot_layout` MCP 工具自主验证。不再有 `verify_screenshot` / `verify_layout` 非标准 SSE 事件。

### 2. 重写 base.md — 从指令式改为引导式

将 138 行的 4-Phase 方法论精简为 ~80 行的 ReAct 风格提示：
- 移除强制 Phase 分阶段
- 保留 Figma 属性格式指南（这是工具使用知识，不是流程指令）
- 鼓励 LLM 自主判断任务复杂度，简单任务一步到位
- 验证变为建议而非强制

### 3. 精简 ContextInjector — 只保留轻量 editor state

移除 `gatherDesignSystemSummary()`（3 次 CommandSender 调用）。只保留 `GET_EDITOR_STATE` + 可选的 `SNAPSHOT_LAYOUT`（选区时）。LLM 需要设计系统信息时自己调工具。

### 4. 简化 AgentLoop — 移除验证逻辑 + 支持并行工具调用

- 移除 AutoVerifier 相关的所有代码
- 将串行工具执行改为并行（`Promise.all`）
- 调整常量：降低 MAX_AGENT_TURNS（20→12），提高 MAX_TOOL_CALLS_PER_TURN（10→15）

### 5. 清理 SSE 事件类型

移除 `verify_screenshot` 和 `verify_layout` 事件。UI 层相关的渲染代码也需清理。

## Scope

**In Scope:**
- `apps/server/src/agent/auto-verifier.ts` — 删除
- `apps/server/src/agent/agent-loop.ts` — 移除验证逻辑 + 并行工具调用
- `apps/server/src/agent/agent.service.ts` — 移除 AutoVerifier 依赖
- `apps/server/src/agent/agent.module.ts` — 移除 AutoVerifier provider
- `apps/server/src/agent/context-injector.ts` — 移除设计系统摘要
- `apps/server/skills/core/base.md` — 重写为 ReAct 风格
- `packages/shared/src/agent-constants.ts` — 调整常量
- `packages/shared/src/agent-types.ts` — 清理 SSE 事件类型（如有）

**Out of Scope:**
- 插件 UI 中 ScreenshotCard / ToolCallCard 渲染逻辑的调整（独立 PR）
- Skills 系统本身（已完成，不改动 SkillRegistry）
- AI Provider 实现（不涉及）
- 对话历史存储（Phase 3 独立变更）

## Design Principles

1. **Anthropic："保持简单"** — 移除替 LLM 做决定的自动化层，让 LLM 用原生 MCP 工具自主完成所有操作
2. **ReAct 模式** — Thought → Action → Observation 循环，LLM 完全自主决策
3. **MCP 一致性** — 所有能力通过 MCP 工具暴露，不存在绕过 MCP 的 "内部专用 API"
4. **删代码 > 加代码** — 这次重构的核心是删除，不是新增
