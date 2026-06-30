# Proposal: Skills System

## Why

当前 vibe-design 的 AI Agent 使用一个硬编码的 `AGENT_INSTRUCTIONS` 常量（~2KB）作为所有对话的系统提示。无论用户要创建 Landing Page、审计设计系统、还是同步 Design Token，Agent 都拿到同一套指令。

这导致三个问题：

1. **指令不够专门**：生成设计需要"先读组件库 → 用 ref 实例化 → 验证"的严格工作流，审计设计系统需要"收集基准 → 扫描实际使用 → 对比 → 报告"的完全不同流程。通用指令无法编码这些专门步骤。

2. **缺少设计系统感知**：Figma 官方博客（2026.03.24 "Agents, meet the Figma canvas"）反复强调——Agent 必须了解用户的设计系统（组件、变量、样式）才能生成符合品牌规范的设计，而不是通用的 AI 产出。当前 `ContextInjector` 仅注入编辑器状态（文件名、页面、选区），不包含设计系统信息。

3. **内外体验割裂**：内置 Chat Agent 有 `AGENT_INSTRUCTIONS` 指导，外部 MCP Agent（Claude Code、Cursor）只有 `SERVER_INSTRUCTIONS`（工具列表描述），缺少高层工作流指导。两条路径的 Agent 体验完全不同。

## What Changes

### 1. Skills 系统：用 Markdown 文件定义可组合的 Agent 指令模块

将 `AGENT_INSTRUCTIONS` 拆分为多个 **Skill 文件**（Markdown + YAML Frontmatter），每个 Skill 是一个专门的工作流指令模块：

- `core/base.md` — 角色定义 + 核心方法论 + Rules 约束（always-on，每次对话都注入）
- `task/generate-design.md` — 使用组件创建新设计的工作流
- `task/audit-design-system.md` — 审计设计一致性的工作流
- `task/sync-tokens.md` — 同步设计令牌的工作流
- ...更多 Task Skill

### 2. MCP 统一暴露：`list_skills` + `activate_skill` 工具

新增 2 个 MCP 工具，让内置 Chat Agent 和外部 MCP Agent 走**完全相同的路径**选择和激活 Skill：

- `list_skills()` — 返回可用 Skills 列表（slug、名称、描述）
- `activate_skill(slug)` — 返回 Skill 指令内容 + 按需预加载的设计系统上下文

内置 Agent 通过 `activate_skill` 工具自行选择 Skill（LLM 判断），或用户通过 `/command` 显式指定。两条路径底层共用同一个 `SkillRegistry`。

### 3. 设计系统上下文按需注入

`activate_skill` 根据 Skill 的 `context` 声明，自动通过 CommandSender 预加载设计系统信息（组件、变量、样式），和 Skill 指令一起返回。Agent 无需额外工具调用即可了解设计系统。

### 4. System Prompt 3 层分层

替代当前的单一 `AGENT_INSTRUCTIONS`，改为 3 层组合：

```
Layer 1: Base Skill (always-on) — 角色 + 方法论 + Rules + Skills 列表
Layer 2: Active Skill (按需)    — 任务工作流 + 预加载的设计系统上下文
Layer 3: Runtime Context (自动)  — Editor State + Memory
```

## Scope

**In Scope:**
- `packages/mcp-server` 新增 SkillRegistry + skill MCP 工具
- `apps/server` 新增 skills/ 目录存放内置 Skill 文件
- `apps/server` 重构 AgentLoop 的 System Prompt 构建逻辑
- `apps/server` 扩展 ContextInjector 支持设计系统上下文
- 5-6 个内置 Skill 文件

**Out of Scope (Phase 2+):**
- 用户自定义 Skills（SQLite 存储、Chat UI 管理）
- 多 Agent 编排 / Skill 组合
- 插件 UI 中的 Skill 管理界面
- Skill 版本管理
- 社区 Skill 分享

## Design Principles

1. **从 Anthropic 学到：保持简单** — 只新增 SkillRegistry + skill-tools.ts 两个核心文件，不搞关键词路由引擎、独立 manifest 文件、5 层 Prompt 等过度设计
2. **从 OpenAI 学到：用工具做路由** — activate_skill 就是 Handoff/Triage 模式，让 LLM 自己选择 Skill，而不是规则引擎
3. **从 Cursor 学到：always-on + 按需** — Base Skill 始终注入，Task Skill 通过工具调用按需激活
4. **从 Figma 学到：设计系统感知** — Skills 声明需要哪些上下文，activate_skill 自动预加载
