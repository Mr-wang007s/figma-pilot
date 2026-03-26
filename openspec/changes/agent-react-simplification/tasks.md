# Agent ReAct Simplification — Tasks

## Phase 1: 移除 AutoVerifier

### 1. 删除 AutoVerifier 及其引用

- [x] 1.1 删除 `apps/server/src/agent/auto-verifier.ts`
- [x] 1.2 修改 `apps/server/src/agent/agent.module.ts`：从 `providers` 数组中移除 `AutoVerifier`，删除 import
- [x] 1.3 修改 `apps/server/src/agent/agent.service.ts`：移除构造函数中的 `@Inject(AutoVerifier) private readonly autoVerifier: AutoVerifier`；移除传给 `AgentLoop` 的 `this.autoVerifier` 参数
- [x] 1.4 修改 `apps/server/src/agent/agent-loop.ts`：
  - 移除 `import type { AutoVerifier }` 
  - 构造函数移除 `autoVerifier` 参数和 `this.autoVerifier` 赋值
  - 移除 `run()` 中整个 `// Phase 2: Auto-verify visual modifications` 代码块（约 L229-L250）
  - 移除 `isVisualModification` 相关逻辑
- [x] 1.5 `npm run typecheck` 验证无类型错误

## Phase 2: 简化 ContextInjector

### 2. 移除设计系统摘要预加载

- [x] 2.1 修改 `apps/server/src/agent/context-injector.ts`：
  - 删除 `gatherDesignSystemSummary()` 私有方法（整个方法，约 30 行）
  - `buildContext()` 中移除 Step 3（`context.designSystemSummary = await this.gatherDesignSystemSummary(sender)`）
  - `EditorContext` 接口中移除 `designSystemSummary?: string` 字段
  - `formatContextForPrompt()` 中移除 `designSystemSummary` 相关输出段
- [x] 2.2 `npm run typecheck` 验证无类型错误

## Phase 3: 重写 base.md

### 3. System Prompt ReAct 化

- [x] 3.1 重写 `apps/server/skills/core/base.md`，要点：
  - 保持 frontmatter 不变（`id: base, type: core, alwaysOn: true`）
  - 角色定义精简为 2 句话
  - 移除 4-Phase 方法论，替换为简短的 ReAct 风格指导（3-5 条）
  - **保留** Figma Property Format Guide（fills、gradients、text colors、AutoLayout、SVG 格式 — 这是工具知识）
  - Rules 精简为 5 条核心约束：
    1. 每次 batch_design ≤ 25 ops
    2. 用 get_screenshot 验证重要的视觉修改
    3. 优先使用已有组件（type:"ref"）
    4. 有设计变量时优先使用变量
    5. 间距遵循 8px 网格
  - 移除 "Interaction Style" 段（LLM 自然交互）
  - 保留 `{{SKILLS_LIST}}` 占位符和 Available Skills 段

## Phase 4: AgentLoop 并行工具调用

### 4. 工具执行改为并行

- [x] 4.1 修改 `apps/server/src/agent/agent-loop.ts` 的工具执行逻辑：
  - 将 `for (const tc of toExecute)` 串行循环改为 `Promise.allSettled` 并行
  - 先为所有工具调用 yield `tool_start` 事件
  - 然后 `Promise.allSettled` 并行执行所有 `executeToolCall`
  - 再逐个处理结果：yield `tool_result`、push toolMessage、更新 consecutiveFailures
- [x] 4.2 确保错误处理：单个工具失败不影响其他（`allSettled` 天然支持）
- [x] 4.3 `npm run typecheck` 验证

## Phase 5: 调整常量

### 5. 优化 Agent 常量

- [x] 5.1 修改 `packages/shared/src/agent-constants.ts`：
  - `MAX_AGENT_TURNS`: `20` → `12`
  - `MAX_TOOL_CALLS_PER_TURN`: `10` → `15`
- [x] 5.2 `npm run build` 全量构建验证（shared 是基础包，需要重新构建所有依赖包）

## Phase 6: 构建 + 验证

### 6. 全量构建

- [x] 6.1 `npm run build` 全量构建通过
- [x] 6.2 `npm run typecheck` 类型检查通过
- [x] 6.3 检查无遗留的 AutoVerifier import 或引用：`grep -r "AutoVerifier\|auto-verifier\|auto_verifier\|verify_screenshot\|verify_layout" apps/server/src/`

### 7. 端到端验证

- [ ] 7.1 启动 server + Figma 插件 → Chat 发送 "帮我设计一个汽车销售海报" → 验证：
  - 不再出现 "Verification Screenshot" 非标准 UI 元素
  - LLM 自主调用 get_screenshot（可能在完成主要设计后）
  - 不再有 Phase 1/2/3/4 的冗长计划输出
  - 工具调用间无不必要的等待
- [ ] 7.2 简单任务测试："改一下背景颜色为蓝色" → 验证：
  - 直接执行 batch_design，无多余步骤
  - 不强制走 4 Phase 流程
- [ ] 7.3 多工具并行测试：发送需要多次 batch_design 的复杂任务 → 验证同一轮 LLM 返回的多个 tool_calls 是否并行执行
- [ ] 7.4 外部 MCP Agent 测试：通过 Claude Code / Cursor 连接 → 验证 MCP 工具调用不受影响

## Summary

| 度量 | 变更前 | 变更后 |
|------|--------|--------|
| 文件数 | 8 个 agent 文件 | 7 个（-auto-verifier.ts）|
| base.md 行数 | ~138 | ~80 |
| 对话启动 CommandSender 调用 | 4-5 次 | 1-2 次 |
| 每次视觉修改额外调用 | +2 次（截图+布局） | 0（LLM 按需） |
| 工具执行模式 | 串行 | 并行 |
| MAX_AGENT_TURNS | 20 | 12 |
| MAX_TOOL_CALLS_PER_TURN | 10 | 15 |
