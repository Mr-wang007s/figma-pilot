# YAML-Driven Design Iterate — Design

## Context

Design Pilot 是一个 AI 驱动的 Figma/MasterGo 设计自动化插件，项目为 Turborepo monorepo 结构。当前通过 MCP 协议连接外部 AI 工具（CodeBuddy、Cursor、Claude Desktop）实现自然语言转设计操作。

已有基础设施：
- `packages/plugin-tests/` — TypeScript 测试框架（L1/L2/E2E），从插件 UI 运行
- `tests/cases/` — 13 个 YAML 测试用例定义（tier-1/2/3），有断言但无 runner
- `apps/figma-plugin/src/handlers/nodes/` — 属性处理实现（base.ts/text.ts/frame.ts/shapes.ts）
- `.codebuddy/rules/` — 已有 changeset/claude-md-sync/git-workflow 三个规则文件

**本次变更**：实现 C+D 组合方案 — YAML 作为结构化测试数据（what to test），Rule 作为流程编排（how to test），CodeBuddy AI 作为执行引擎（executor）。

## Goals / Non-Goals

**Goals:**
- AI 能自主读取 YAML 测试用例，通过 MCP 工具执行并验证断言
- 属性回归测试覆盖所有关键属性（fontWeight/fills/effects/rotation 等 10+ 项）
- Rule 文件引导 AI 执行四阶段迭代闭环（回归→快循环→慢循环→元循环）
- 知识库可持续积累，AI 主动沉淀发现的经验和 bug 模式
- 迭代上限最多 30 轮，AI 自主判断何时停止

**Non-Goals:**
- 不编写机器执行的 YAML Runner 代码（AI 就是 runner）
- 不新增 MCP Tool 或 Plugin Handler（复用现有工具）
- 不改变现有 plugin-tests 的 TypeScript 测试框架
- 不实现自动重载插件的能力（人工断点保留）

## Decisions

### Decision 1: AI 作为 Test Runner，不写机器 Runner

**Choice**: CodeBuddy AI 直接读 YAML → 用 MCP 执行 → 自己验证断言，不编写 YAML Runner 代码。

**Rationale**:
- AI 已拥有所有必需工具：`read_file`（读 YAML）、MCP `batch_design`（执行）、MCP `batch_get`（读回属性）
- 属性值对比是确定性任务（400 === 400），AI 不太会判错
- 零代码改动，极低实施成本
- 新增测试用例只写 YAML，门槛极低

**Risk**: AI 可能跳步或误判。**Mitigation**: YAML 的 `setup.operations` 消除 DSL 生成不确定性；assertions 格式明确（type + checks），留给 AI 的只是数值对比。

### Decision 2: YAML 扩展 `setup.operations` 字段

**Choice**: 新增 `setup.operations` 字段，包含精确的 DSL 操作，与原有 `prompt` 字段并存。

```yaml
# tier-1: 确定性属性测试（用 setup.operations）
setup:
  operations: |
    f=I(document,{type:"frame",name:"__tc019__",width:400,height:200,x:99999,y:99999})
    t=I(f,{type:"text",name:"BoldText",content:"Hello",fontSize:16,fontWeight:700})

# tier-2/3: Agent 理解力测试（仍用 prompt）
prompt: |
  Create a card component with title and button...
```

**Rationale**:
- `setup.operations` 消除 AI 生成 DSL 的不确定性，每次执行结果确定
- 向后兼容，原有 13 个 YAML 的 `prompt` 字段仍有效
- tier-1 用 operations 测 plugin code 能力，tier-2/3 用 prompt 测 Agent 理解力

### Decision 3: Rule 文件拆分为流程 + 知识

**Choice**: `design-iterate.mdc`（迭代流程）和 `design-knowledge.mdc`（知识库）分离。

**Rationale**:
- 流程文件稳定不常变（Phase 0-4 的定义）
- 知识文件在每次迭代中持续积累更新（已知问题、最佳实践）
- 分离后知识文件可以频繁更新而不影响流程定义

### Decision 4: 三重验证策略

**Choice**: batch_design warnings + batch_get 属性读回 + get_screenshot 截图视觉分析，三重交叉验证。

```
判断逻辑：
  warnings 包含 "Unknown property X" → 属性 X 未实现 → Phase 2
  warnings 包含 "Failed to set X"    → 属性 X 实现有 bug → Phase 2
  batch_get 读回值与写入值不一致      → 属性处理逻辑有误 → Phase 2
  无 warnings + 属性一致 + 截图不符   → DSL 参数问题 → Phase 1 调整
  全部通过                            → 满意 → Phase 4 总结
```

**Rationale**:
- 单一信号（如只看截图）不足以区分 "DSL 参数问题" 和 "Code 缺陷"
- warnings 提供明确的属性支持信号（`nodes/base.ts` 的 default case 产出 Unknown property）
- batch_get 提供精确的属性值验证
- 截图提供最终的视觉验证（主观判断由 AI 完成）

### Decision 5: 人工断点用 ask_followup_question

**Choice**: Plugin code 修改并 build 后，AI 使用 CodeBuddy 的 `ask_followup_question` 工具提供"已重载"按钮。

**Rationale**:
- CodeBuddy 原生支持，不需要额外开发
- 一键继续，降低交互摩擦
- 用户也可以选择"暂停"稍后继续

## Architecture

```
┌─ tests/cases/ ─── YAML 测试数据 (What to test) ──────────────┐
│                                                                │
│  tier-1/  基础属性回归（setup.operations 精确 DSL）             │
│    TC001~TC018 (已有 10 个)                                    │
│    TC019~TC028 (新增 10 个属性回归)                             │
│                                                                │
│  tier-2/  组合场景                                              │
│    TC101, TC114 (已有 2 个)                                    │
│                                                                │
│  tier-3/  高级场景                                              │
│    TC201 (已有 1 个)                                           │
│                                                                │
└────────────────────────────────────────────────────────────────┘
                        │
                        │ AI 读取 + MCP 执行
                        ▼
┌─ .codebuddy/rules/ ─── Rule 流程编排 (How to test) ──────────┐
│                                                                │
│  design-iterate.mdc:                                           │
│    Phase 0: YAML 回归测试                                      │
│    Phase 1: 快循环（DSL 参数迭代）                              │
│    Phase 2: 慢循环（Plugin Code 修复）                          │
│    Phase 3: 元循环（知识沉淀）                                  │
│    Phase 4: 总结                                               │
│                                                                │
│  design-knowledge.mdc:                                         │
│    已知问题映射表                                               │
│    DSL 最佳实践                                                │
│    Plugin Code 属性清单                                        │
│    MCP Tool 使用技巧                                           │
│                                                                │
└────────────────────────────────────────────────────────────────┘
                        │
                        │ AI 按 Rule 自主执行
                        ▼
┌─ CodeBuddy (AI) ─── 执行引擎 (Executor) ─────────────────────┐
│                                                                │
│  MCP Tools: batch_design, batch_get, get_screenshot,           │
│             snapshot_layout                                     │
│  File Tools: read_file, replace_in_file                        │
│  Command: execute_command("npm run build")                     │
│  Interaction: ask_followup_question("已重载?")                 │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

## YAML Format Extension

```yaml
# 新格式（tier-1 属性回归测试）
id: TC019
name: Font weight roundtrip
tier: 1
tags: [batch_design, text, font-weight, roundtrip]
setup:
  operations: |
    root=I(document,{type:"frame",name:"__tc019__",width:400,height:200,x:99999,y:99999})
    t1=I(root,{type:"text",name:"BoldText",content:"Bold",fontSize:16,fontWeight:700})
    t2=I(root,{type:"text",name:"LightText",content:"Light",fontSize:16,fontWeight:300})
cleanup: true
assertions:
  L0:
    - type: no_error
  L1:
    - type: node_exists
      name: "BoldText"
      nodeType: "TEXT"
    - type: node_exists
      name: "LightText"
      nodeType: "TEXT"
  L2:
    - type: font_style_contains
      name: "BoldText"
      contains: "Bold"
    - type: font_style_contains
      name: "LightText"
      contains: "Light"
```

### Assertion Types

| Type | 说明 | 参数 |
|------|------|------|
| `no_error` | batch_design 返回 success | - |
| `node_exists` | 节点存在且类型匹配 | name, nodeType |
| `property_match` | 属性值精确匹配 | name, checks: {key: value} |
| `property_exists` | 属性存在（非空/非默认） | name, property |
| `layout_mode` | Auto Layout 属性匹配 | name, mode, itemSpacing, padding* |
| `child_count` | 子节点数量匹配 | name, count, operator (eq/gte/lte) |
| `text_content` | 文本内容匹配 | name, content |
| `font_style_contains` | fontName.style 包含关键词 | name, contains |
| `fills_color_match` | fills[0] 颜色近似匹配 | name, r, g, b, tolerance |
| `effects_type_match` | effects 包含指定类型 | name, effectType |
| `warnings_absent` | batch_design 无指定 warning | warningPattern |

## Four-Phase Iteration Flow

```
Phase 0: YAML 回归测试
  ┌──────────────────────────────────────────────────────────────┐
  │ for each YAML in tests/cases/tier-1/:                        │
  │   1. read_file → 解析 YAML                                   │
  │   2. mcp:batch_design(setup.operations) → 检查 L0: no_error  │
  │   3. mcp:batch_get(patterns/nodeIds) → 检查 L1/L2 assertions │
  │   4. 记录 pass/fail                                          │
  │   5. if cleanup: mcp:batch_design(D(rootId))                 │
  │ 汇总报告: "12/14 passed, TC022 FAILED, TC025 FAILED"        │
  └──────────────────────────────────────────────────────────────┘
         │
         │ 全部通过 → Phase 4  |  有失败 → 分析原因
         ▼
Phase 1: 快循环（DSL 参数问题）
  ┌──────────────────────────────────────────────────────────────┐
  │ 失败是因为 DSL 参数写错（如 setup.operations 里格式有误）？   │
  │ → 修正 YAML 中的 DSL → 重跑该用例                           │
  │ → 最多 5 轮                                                  │
  └──────────────────────────────────────────────────────────────┘
         │
         │ 不是 DSL 问题 → Code 缺陷
         ▼
Phase 2: 慢循环（Plugin Code 修复）
  ┌──────────────────────────────────────────────────────────────┐
  │ 1. 定位 plugin 源码（nodes/base.ts, text.ts, etc.）          │
  │ 2. read_file → 分析问题 → replace_in_file → 修复             │
  │ 3. execute_command("npm run build --workspace=apps/figma-plugin") │
  │ 4. ask_followup_question(["✅ 已重载，继续验证", "❌ 暂停"])  │
  │ 5. 用户确认后 → 回到 Phase 0 重跑失败的用例                  │
  └──────────────────────────────────────────────────────────────┘
         │
         ▼
Phase 3: 元循环（知识沉淀，AI 主动判断触发）
  ┌──────────────────────────────────────────────────────────────┐
  │ 发现了通用性的最佳实践或 bug 模式？                           │
  │ → 更新 design-knowledge.mdc（已知问题、属性清单、最佳实践）  │
  │ → 可选：更新 MCP tool description / instructions             │
  └──────────────────────────────────────────────────────────────┘
         │
         ▼
Phase 4: 总结
  ┌──────────────────────────────────────────────────────────────┐
  │ 输出本次迭代修改清单：                                        │
  │ - 测试报告（N/M passed）                                     │
  │ - Plugin Code 变更列表（如有）                                │
  │ - YAML 用例变更列表（如有）                                   │
  │ - 知识库更新内容（如有）                                      │
  └──────────────────────────────────────────────────────────────┘
```

## Three-Layer Optimization Targets

| Layer | 改什么 | 触发条件 | 需要重载 | 受益范围 |
|-------|--------|---------|---------|---------|
| DSL 参数 | YAML setup.operations 或当次设计 | 每次快循环 | 否 | 当次测试/设计 |
| Plugin Code | `handlers/nodes/*.ts`, `batch-design.ts` | 属性不生效/bug | 是 | 所有后续设计 |
| MCP Tool 描述 | `tools/design-tools.ts`, `instructions.ts` | 积累通用经验 | 需 server 重启 | 所有 Agent |
| Rule 知识库 | `.codebuddy/rules/design-knowledge.mdc` | AI 主动判断值得沉淀 | 否 | CodeBuddy 会话 |

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| AI 跳步或误判断言结果 | Low | Medium | setup.operations 消除 DSL 不确定性；assertions 为简单数值对比 |
| AI 执行 YAML 的效率较低（每个用例多次 MCP 调用） | Medium | Low | 可选择只跑失败的用例而非全量回归 |
| 人工断点（重载插件）打断自动化流程 | High | Low | ask_followup_question 一键继续；这是平台限制，可接受 |
| 知识库膨胀难以维护 | Low | Low | AI 主动判断沉淀价值；定期人工审查 |
| 新增 YAML 用例的 assertions 格式不统一 | Medium | Low | design.md 定义了标准 assertion types，作为参考 |
