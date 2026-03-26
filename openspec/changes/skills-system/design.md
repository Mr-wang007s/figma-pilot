# Skills System — Design

## Context

vibe-design 是一个 MCP 驱动的 AI Figma 设计控制系统。当前架构：

- `packages/shared` — 协议、类型、常量
- `packages/mcp-server` — MCP 工具注册引擎（14 个工具、CommandSender 接口）
- `apps/server` — NestJS 服务（Agent Loop、Bridge、Relay、Token）
- `apps/figma-plugin` — Figma 插件（沙箱 + React Chat UI）

Agent 系统通过 `AGENT_INSTRUCTIONS` 硬编码常量提供系统提示，`ContextInjector` 注入编辑器状态。本次变更引入 Skills 系统替代硬编码指令。

## Goals / Non-Goals

**Goals:**
- 将 `AGENT_INSTRUCTIONS` 拆分为可组合的 Markdown Skill 文件
- 通过 MCP 工具统一暴露 Skills（内外 Agent 一致路径）
- 设计系统上下文（组件、变量、样式）按 Skill 需求自动注入
- System Prompt 3 层分层组合（Base + Active Skill + Runtime Context）
- 5-6 个内置 Skill，覆盖核心设计任务场景

**Non-Goals:**
- 用户自定义 Skills（Phase 2）
- 多 Skill 组合/编排
- 关键词匹配路由引擎（让 LLM 自己选）
- Skill 版本管理

## Decisions

### Decision 1: Skill 选择机制 — LLM 自选 + 显式命令

**Choice**: 不搞 SkillResolver 关键词匹配引擎。让 LLM 通过 `activate_skill()` MCP 工具自行判断，或用户通过 `/command` 显式指定。

**Alternatives Considered:**
- 关键词匹配 + LLM 兜底（复杂、维护成本高、容易误判）
- 额外 LLM 调用做路由（延迟+成本增加）

**Rationale:**
- 符合 OpenAI Agents SDK 的 Handoff/Triage 模式——把路由交给 LLM
- 代码更简单——不需要 SkillResolver 组件
- 内外 Agent 完全统一——都通过 MCP 工具激活 Skill
- LLM 比关键词匹配更准确理解用户意图

### Decision 2: Skill 指令注入位置 — 混合模式

**Choice**: 显式命令 → System Prompt 注入（强）；LLM 自选 → Tool Result 注入（够用）。

**Rationale:**
- System Prompt 注入的 LLM 遵从性最高，适合用户明确知道要用哪个 Skill 的场景
- Tool Result 注入更灵活，不需要预判，Agent 可以在对话中途决定
- 两条路径底层共用同一个 SkillRegistry.activate()

### Decision 3: 设计系统上下文 — 跟随 Skill 声明按需加载

**Choice**: Skill 的 frontmatter 声明 `context` 字段（要/不要），`activate_skill` 自动通过 CommandSender 预加载。

**Alternatives Considered:**
- 始终加载全部上下文（token 浪费）
- 三级深度控制 depth 0/1/2（过度精细）

**Rationale:**
- 简单二值（要/不要）足够区分场景
- generate-design 需要完整组件列表，base 模式只需摘要
- 预加载避免 Agent 浪费一轮工具调用

### Decision 4: Prompt 3 层而非 5 层

**Choice**: Base Skill + Active Skill + Runtime Context。Rules 合并进 Base Skill，不独立一层。

**Rationale:**
- 3 层更简单，拼接逻辑清晰
- Rules 数量少（~10 条），不值得独立管理
- 与 Cursor 的 "always + auto-attached + manual" 模式对齐

### Decision 5: Skills 存放在 apps/server 而非 packages/mcp-server

**Choice**: Skill .md 文件存放在 `apps/server/skills/`，`SkillRegistry` 放在 `packages/mcp-server`。

**Rationale:**
- Skill 文件是"内容"，跟随部署应用
- SkillRegistry 是"引擎"，属于 mcp-server 包
- SkillRegistry 通过 `loadFromDirectory(path)` 加载，不硬绑定路径

## Architecture

### 核心组件

```
┌─────────────────────────────────────────────────────────────────┐
│  packages/mcp-server                                            │
│                                                                 │
│  ┌─────────────────┐    ┌──────────────────────────────────┐   │
│  │  SkillRegistry  │    │  skill-tools.ts                  │   │
│  │                 │    │                                  │   │
│  │  .loadFromDir() │    │  list_skills   → registry.list() │   │
│  │  .list()        │◄───│  activate_skill→ registry        │   │
│  │  .activate()    │    │                  .activate()     │   │
│  └─────────────────┘    └──────────────────────────────────┘   │
│         ▲                                                       │
│         │ loadFromDirectory()                                   │
│         │                                                       │
├─────────┼───────────────────────────────────────────────────────┤
│  apps/server                                                    │
│         │                                                       │
│  skills/                     ← Markdown Skill 文件              │
│    ├─ core/base.md                                              │
│    ├─ task/generate-design.md                                   │
│    ├─ task/audit-design-system.md                               │
│    ├─ task/sync-tokens.md                                       │
│    └─ task/apply-design-system.md                               │
│                                                                 │
│  src/agent/                                                     │
│    ├─ agent-loop.ts          ← buildInitialMessages 重构       │
│    ├─ agent.service.ts       ← 注入 SkillRegistry              │
│    ├─ context-injector.ts    ← 扩展：设计系统上下文             │
│    └─ agent-instructions.ts  ← 删除（被 skills/core/base.md 替代）│
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Skill 文件格式

```markdown
---
id: generate-design
name: Generate Design from Components
description: Create new designs using existing design system components and variables
type: task            # core | task
alwaysOn: false       # true = 每次对话都注入
context:              # activate_skill 时自动预加载
  - components        # → get_local_components
  - variables         # → get_variables
---

# Generate Design from Components

## 工作流程

### Step 1: 了解设计系统
- 检查已注入的 Design System Context
- 确认可用的颜色变量和间距变量
...
```

### SkillRegistry 接口

```typescript
interface Skill {
  id: string;
  name: string;
  description: string;
  type: 'core' | 'task';
  alwaysOn: boolean;
  context: ContextType[];   // 'components' | 'variables' | 'styles'
  instructions: string;     // Markdown body
}

interface ActivatedSkill {
  skill: Skill;
  designContext?: {
    components?: unknown;
    variables?: unknown;
    styles?: unknown;
  };
}

class SkillRegistry {
  loadFromDirectory(dirPath: string): void;
  list(): SkillSummary[];
  get(idOrSlug: string): Skill | undefined;
  activate(id: string, sender?: CommandSender): Promise<ActivatedSkill>;
  getAlwaysOnSkills(): Skill[];
}
```

### MCP 工具定义

```
list_skills()
  → 返回: { skills: [{ id, name, description, type }] }

activate_skill(id: string)
  → 通过 CommandSender 预加载 context
  → 返回: { instructions: string, designContext: {...} }
```

### System Prompt 构建流程

```
AgentService.executeTurn(token, message, ...)
  │
  ├─ 解析用户消息
  │   ├─ 有 /command → 提取 skill id → System Prompt 注入
  │   └─ 无 → Base only, Agent 可自行调用 activate_skill
  │
  ├─ 构建 System Prompt
  │   Layer 1: Base Skill
  │     ├─ 角色定义 + 方法论（Observe→Plan→Execute→Verify）
  │     ├─ 核心 Rules（max 25 ops, verify after changes, ...）
  │     └─ Available Skills 列表摘要
  │   Layer 2: Active Skill (如有)
  │     ├─ 任务工作流指令
  │     └─ 预加载的设计系统上下文
  │   Layer 3: Runtime Context
  │     ├─ Editor State (ContextInjector)
  │     └─ User Memory
  │
  └─ AgentLoop.run()
```

### 数据流：内外统一路径

```
内置 Chat Agent:
  User "帮我创建 Dashboard"
    → AgentLoop → LLM 判断 → 调用 activate_skill("generate-design")
    → SkillRegistry.activate() → 返回指令+上下文
    → LLM 按 Skill 工作流执行

外部 MCP Agent (Claude Code):
  Agent → list_skills() MCP Tool → 看到可用 Skills
       → activate_skill("generate-design") MCP Tool
       → 拿到指令+上下文
       → Agent 按指令执行后续工具调用

底层完全相同的 SkillRegistry.activate()
```

## File Changes

### 新增文件

| 文件 | 说明 |
|------|------|
| `packages/mcp-server/src/skills/skill-registry.ts` | SkillRegistry 类：加载 .md 文件、解析 frontmatter、activate 逻辑 |
| `packages/mcp-server/src/skills/types.ts` | Skill 相关类型定义 |
| `packages/mcp-server/src/skills/index.ts` | 模块导出 |
| `packages/mcp-server/src/tools/skill-tools.ts` | list_skills + activate_skill MCP 工具定义 |
| `apps/server/skills/core/base.md` | Base Skill（角色+方法论+Rules+Skills列表） |
| `apps/server/skills/task/generate-design.md` | 使用组件创建设计的工作流 |
| `apps/server/skills/task/audit-design-system.md` | 审计设计一致性的工作流 |
| `apps/server/skills/task/sync-tokens.md` | 同步设计令牌的工作流 |
| `apps/server/skills/task/apply-design-system.md` | 连接设计系统到现有设计的工作流 |

### 修改文件

| 文件 | 变更 |
|------|------|
| `packages/mcp-server/src/tools/index.ts` | 导入 skill-tools，合并到 allTools |
| `packages/mcp-server/src/index.ts` | 导出 skills 模块 |
| `apps/server/src/agent/agent-loop.ts` | buildInitialMessages 重构为 3 层组合 |
| `apps/server/src/agent/agent.service.ts` | 注入 SkillRegistry，处理 /command 解析 |
| `apps/server/src/agent/context-injector.ts` | 扩展：支持设计系统摘要（组件数、变量数、样式数） |
| `apps/server/src/mcp/mcp.service.ts` | 创建 McpServer 时传入 SkillRegistry |
| `packages/mcp-server/src/create-server.ts` | 接受 SkillRegistry 参数 |
| `packages/shared/src/types.ts` | 新增 Skill 相关 CommandType |

### 删除文件

| 文件 | 原因 |
|------|------|
| `apps/server/src/agent/agent-instructions.ts` | 被 `skills/core/base.md` 替代 |
