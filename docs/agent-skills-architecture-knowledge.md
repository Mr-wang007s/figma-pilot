# AI Agent Skills 架构设计知识沉淀

> 来源：对 Anthropic、OpenAI Agents SDK、Cursor、Figma 四大主流 Agent 架构的对比研究
> 日期：2026-03-26

---

## 一、主流 Agent 架构四大流派

### 1. Anthropic — 五种编排模式

**来源**: [Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents), 2024.12.19, Erik Schluntz & Barry Zhang

Anthropic 将 Agent 系统分为 **Workflow（预定义编排）** 和 **Agent（LLM 自主决策）** 两大类，定义了 5 种编排模式：

| 模式 | 机制 | 适用场景 | 复杂度 |
|------|------|---------|--------|
| 提示链 (Prompt Chaining) | 固定步骤串行，中间可插入检查门 | 可清晰分解为子任务 | 低 |
| 路由 (Routing) | 对输入分类后导向专门处理器 | 存在明显不同类别 | 低 |
| 并行化 (Parallelization) | 分段并行或多次投票后汇总 | 子任务独立 / 需多视角 | 中 |
| 编排器-工作者 (Orchestrator-Worker) | 中央 LLM 动态分解，委托给工作者 | 无法预判子任务 | 高 |
| 评估器-优化器 (Evaluator-Optimizer) | 生成→评估→反馈循环 | 有明确评估标准 | 高 |

**核心原则**:

> "最成功的实现往往使用简单、可组合的模式，而不是复杂的框架。"
> "始终寻找最简单的解决方案。仅在必要时增加复杂性。"

**三个基础能力**（增强型 LLM）：检索、工具调用、记忆。

**实践建议**：
- 直接从 LLM API 开始，框架可能掩盖底层细节
- 工具定义和规范应像整体 prompt 一样受到重视
- 优先透明——明确显示 Agent 的规划步骤

---

### 2. OpenAI Agents SDK — Handoff / Triage 模式

**来源**: [OpenAI Agents SDK - Handoffs](https://openai.github.io/openai-agents-python/handoffs/)

核心概念是 **Handoff（交接）**——Agent 将控制权移交给另一个 Agent。底层实现为 LLM 工具调用。

**Triage Agent 模式**:

```python
billing_agent = Agent(name="Billing agent", instructions="...")
refund_agent = Agent(name="Refund agent", instructions="...")

triage_agent = Agent(
    name="Triage agent",
    handoffs=[billing_agent, handoff(refund_agent)]
)
# Triage 不解决问题，只负责判断路由
```

**关键配置项**：

| 参数 | 作用 |
|------|------|
| `tool_name_override` | 覆盖默认工具名 |
| `tool_description_override` | 覆盖工具描述 |
| `on_handoff` | 交接时的回调（日志、数据获取） |
| `input_type` | 结构化交接元数据（原因、优先级） |
| `input_filter` | 过滤传给下一个 Agent 的对话历史 |
| `is_enabled` | 动态启用/禁用交接 |

**核心洞察**：路由不是规则引擎的事，是 LLM 的事——把多个 Agent 注册为工具，让 LLM 自己选择调用哪个。

---

### 3. Cursor — 分层规则系统

**来源**: [Cursor Docs - Rules](https://cursor.com/cn/help/customization/rules)

Cursor 的规则是"持久化上下文"，有 4 种应用方式：

| 类型 | 何时生效 | 说明 |
|------|---------|------|
| 始终应用 (Always) | 每次对话 | 全局标准，如代码风格 |
| 智能应用 (Auto) | Agent 自行判断 | 需在内容中描述触发条件 |
| 特定文件 (Glob) | 匹配文件模式 | 如 `*.tsx` 限定 React 文件 |
| 手动应用 (Manual) | 用户 @mention | 按需激活 |

**存储层级与优先级**: 团队规则 > 项目规则 > 用户规则

**Cursor 的 5 种指令方法**:

| 方法 | 用途 |
|------|------|
| `AGENTS.md` | Agent 级全局行为定义，始终应用 |
| `.cursor/rules/` | 分文件的规则，支持 4 种应用方式 |
| `.cursor/commands/` | 可复用命令（类似 Skill） |
| `.cursor/skills/` | 可复用工作流技能 |
| `.cursor/agents/` | 子代理定义 |

**最佳实践**:
- 规则控制在 500 行以内，大规则拆分为聚焦的小文件
- 包含具体示例或 `@filename` 引用参考文件
- 增量添加——发现 Agent 犯错时再加规则
- 提交到 Git，确保团队一致性

---

### 4. Figma — Skills + MCP

**来源**: [Figma Blog "Agents, meet the Figma canvas"](https://www.figma.com/blog/the-figma-canvas-is-now-open-to-agents/), 2026.03.24

Figma 的 Skills 解决 3 个核心问题：

| 问题 | 说明 |
|------|------|
| 上下文注入 (Context Injection) | LLM 不知道团队的设计规范 → Skill 注入特定约束 |
| 确定性增强 (Determinism Enhancement) | LLM 随机性高 → Skill 编码具体步骤锁定执行路径 |
| 知识桥接 (Knowledge Bridging) | LLM 不了解文件结构 → Skill 教 Agent 具体组件/变量 |

**Skill = 一个 Markdown 文件**，不需要写代码。

**分层结构**: 基础 Skill `/figma-use` 提供共享理解，所有其他 Skill 建立在此之上。

**9 种实施模式**：

| 模式 | 例子 | 说明 |
|------|------|------|
| 库生成 | `/figma-generate-library` | 从代码库创建 Figma 组件 |
| 设计生成 | `/figma-generate-design` | 用现有组件创建设计 |
| 辅助功能 | `/create-voice` | 从 UI 生成屏幕阅读器规范 |
| 契约驱动 | `/cc-figma-component` | JSON 契约 → Figma 组件 |
| 系统连接 | `/apply-design-system` | 连接设计到系统组件 |
| 层级样式 | `/rad-spacing` | 层级间距 + 变量回退 |
| 编排 | `/edit-figma-design` | 多工具协同工作流 |
| 令牌同步 | `/sync-figma-token` | 代码 ↔ Figma 变量同步 |
| 多代理 | `/multi-agent` | 并行工作流 |

---

## 二、通用架构模式

### 5. "用工具做路由"模式

**核心洞察**: 不要写规则引擎来匹配用户意图。把可选项暴露为 LLM 工具，让 LLM 通过工具调用自己选择。

**本质**: OpenAI Handoff 模式的简化——把"多 Agent 路由"简化为"单 Agent + 多 Skill 工具"。

**优势**:
- 代码极简（不需要关键词匹配、意图分类器）
- LLM 比规则引擎更准确理解自然语言意图
- 内外 Agent 路径可以统一

**适用条件**: 可选项数量可控（<20 个），LLM 能从描述中区分各选项。

---

### 6. "分层 Prompt 组合"模式

将 System Prompt 从单一大字符串拆分为多层可组合模块：

```
Layer 1: Always-on    — 角色 + 方法论 + 硬约束（每次对话）
Layer 2: Task-specific — 按需激活的工作流指令（工具调用 / 用户指定）
Layer 3: Dynamic       — 运行时上下文（编辑器状态、用户偏好）
```

**与主流框架的对应关系**:

| 层级 | Cursor | OpenAI | Figma |
|------|--------|--------|-------|
| Always-on | 始终应用规则 | Triage Agent instructions | `/figma-use` 基础 Skill |
| Task-specific | 智能应用 / 手动 | 专门 Agent instructions | Task Skill |
| Dynamic | 文件 Glob 匹配 | Handoff input_filter | 设计系统上下文 |

**关键约束**: 总 token 预算不能膨胀。拆分后每层应该比原来更精简、更有针对性。

---

### 7. "混合注入"模式

同一指令内容可以有两种注入位置，遵从性不同：

| 注入位置 | LLM 遵从性 | 使用场景 |
|---------|-----------|---------|
| System Prompt | 最高 | 用户显式指定、始终生效的规则 |
| Tool Result | 中等但够用 | LLM 运行时自行获取的指令 |
| User Message | 按上下文 | 用户请求中附带的临时约束 |

**最佳实践**: 两条路径共用同一个数据源，差别只在注入时机。显式命令走 System Prompt（强），自动判断走 Tool Result（灵活）。

---

### 8. Skills vs Rules vs Tools 三位一体

AI 时代的"指令管理"范式：

| 概念 | 本质 | 特征 | 例子 |
|------|------|------|------|
| Skills | "怎么做" — 可组合的工作流 | 500-2000 tokens，按需激活，可用户定制 | "创建设计的 5 步工作流" |
| Rules | "不能做什么" — 硬约束 | 一条规则，始终生效，系统级 | "批量操作不超过 25 个" |
| Tools | "能做什么" — 能力接口 | MCP/Function Calling 定义 | `batch_design`, `get_screenshot` |

**当 Rules 数量少时（<15 条），可以合并进 Base Skill，不需要独立管理层。**

**这种范式让"改变 Agent 行为"不需要改代码，只需要修改 Markdown 文件。指令即代码。**

---

## 三、设计决策方法论

### 9. "过度设计"检测信号

| 信号 | 说明 |
|------|------|
| 新增组件 > 3 个 | 每个新组件都是维护负担 |
| 需要独立配置文件 | 考虑自描述（如 frontmatter）能否替代 |
| 精细分级超过 3 档 | 二值（有/无）或三值（低/中/高）通常够用 |
| 分层超过 3 层 | 超过 3 层的分层往往有层间冲突风险 |
| 自建匹配/路由引擎 | 考虑 LLM 本身能否替代 |
| 功能为未来需求设计 | "先证明简单方案失败了，再引入复杂方案" |

### 10. "最简可行"架构评估四问

1. **是否有真实痛点？**（vs 预想的未来需求）
2. **现有最简方案为什么不够？**（精确描述失败场景）
3. **新增复杂性能否被现有能力替代？**（如 LLM 替代规则引擎）
4. **新增抽象层带来了可组合性还是只增加了间接性？**

### 11. "对标主流"评审法

自己设计的方案容易自洽但过度。对标 2-4 个业界参照系可以快速发现：
- 哪些组件是行业共识（必须有）
- 哪些组件是独创但可能过度的（需要质疑）
- 哪些设计决策有更简单的替代方案

**实操**: 列出你方案中每个组件，对照每个参照系问"它怎么解决这个问题？它有没有这个组件？"

---

## 四、MCP 协议相关知识

### 12. MCP Instructions vs 动态 Skills

MCP 协议本身有 `instructions` 字段（创建 Server 时传入，连接时一次性发送给客户端）：

```typescript
const server = new McpServer(
  { name: 'my-server', version: '1.0' },
  { instructions: 'This server provides...' }
);
```

**局限性**: 静态、无法根据用户任务切换、连接时一次性。

**Skills 的补充价值**: 动态、按需激活、可根据上下文变化。两者互补关系：
- `instructions`: 工具列表概览（静态基线）
- `Skills`: 任务专门工作流（动态增强）

### 13. MCP 工具暴露 = 架构一致性约束

把能力通过 MCP 工具暴露不仅是功能需求，更是**架构约束**——它强制所有消费者（内置 Agent、外部 IDE Agent）走同一条路径：

```
内置 Agent:   → activate_skill() → SkillRegistry
外部 Agent:   → activate_skill() MCP Tool → 同一个 SkillRegistry

底层完全统一，没有"内部专用 API"
```

这避免了"内部用 Resolver、外部用 MCP"的代码分裂，是一个值得坚持的设计原则。

---

## 五、参考资料

| 资料 | 链接 | 要点 |
|------|------|------|
| Anthropic Building Effective Agents | https://www.anthropic.com/engineering/building-effective-agents | 5 种编排模式 + "保持简单"原则 |
| OpenAI Agents SDK Handoffs | https://openai.github.io/openai-agents-python/handoffs/ | Handoff/Triage 路由模式 |
| Cursor Rules 文档 | https://cursor.com/cn/help/customization/rules | 4 种规则类型 + 分层优先级 |
| Figma Agents Blog | https://www.figma.com/blog/the-figma-canvas-is-now-open-to-agents/ | Skills + 设计系统感知 + 9 种模式 |
