# Proposal: YAML-Driven Design Iterate

## Why

当前 Design Pilot 的 plugin code 能力验证存在以下问题：

1. **无法从 CodeBuddy 端触发验证**：现有的 `plugin-tests` 只能从 Figma 插件 UI 的 API Tester 面板运行，CodeBuddy（AI）无法自动执行测试
2. **已有 13 个 YAML 测试用例但无 runner**：`tests/cases/` 下定义了结构化的测试断言（`node_exists`、`property_match`、`layout_mode` 等），但没有执行引擎
3. **属性回归测试缺失**：修改 `nodes/*.ts` 后没有快速验证所有属性是否仍然正确的手段，只能手动一个个试
4. **修复 plugin code 后的验证闭环断裂**：AI 改完代码 → build → 用户重载 → 然后呢？没有标准化的回归验证流程

核心目标：**让 AI（CodeBuddy）能自主执行"设计→截图→分析→修复→回归"的完整迭代循环**，持续提升 plugin code 的设计能力。

## What Changes

### 1. 扩展 YAML 测试用例格式 + 新增属性回归用例

在 `tests/cases/` 下扩展 YAML 格式，新增 `setup.operations` 字段（精确 DSL，不依赖 AI 生成），新增 10+ 个 tier-1 属性回归测试用例，覆盖 fontWeight/fills/effects/rotation/blendMode/letterSpacing/padding/cornerRadius 等关键属性的写入→读回验证。

### 2. 新增 `.codebuddy/rules/design-iterate.mdc` — 迭代流程规则

定义 AI 自主执行的四阶段迭代流程：
- **Phase 0**: YAML 驱动回归测试 — 读 YAML 用例 → 用 MCP 执行 → 验证 assertions
- **Phase 1**: 快循环 — batch_design 创建设计 → get_screenshot 截图 → 三重验证分析 → 调 DSL 参数
- **Phase 2**: 慢循环 — 修 plugin 源码 → build → 提示重载 → 回到 Phase 0 验证
- **Phase 3**: 元循环 — AI 主动判断发现是否值得沉淀，更新 MCP tool 描述/知识库

### 3. 新增 `.codebuddy/rules/design-knowledge.mdc` — 设计知识库

可持续积累的知识文件，包含：
- 已知问题映射表（截图现象 → Warning 信号 → 根因 → 修复位置）
- DSL 最佳实践（fills 格式、渐变写法、Auto Layout 技巧）
- Plugin Code 当前能力清单（从 `nodes/*.ts` 提取的属性支持列表）
- MCP Tool 使用技巧

## Capabilities

### New Capabilities

- `yaml-test-execution`: AI 作为 test runner，读 YAML 定义 → 用 MCP 执行 setup.operations → 用 batch_get 读回属性 → 逐条验证 assertions → 汇总 pass/fail 报告
- `property-roundtrip-tests`: 10+ 个 tier-1 YAML 用例，覆盖所有关键属性的写入→读回→断言验证
- `design-iterate-rule`: CodeBuddy 规则文件，引导 AI 自主执行四阶段迭代闭环（回归测试 → 快循环 → 慢循环 → 元循环）
- `design-knowledge-base`: 可持续积累的设计知识库，AI 在迭代中主动发现并沉淀经验

### Modified Capabilities

- `yaml-test-format`: 扩展现有 YAML 格式，新增 `setup.operations`（精确 DSL）和 `cleanup` 字段

### Preserved Capabilities

- `plugin-tests`: 现有的 L1/L2/E2E TypeScript 测试完全保留，仍从插件 UI 运行
- `mcp-tools`: 所有 MCP 工具不变，AI 直接调用已有的 batch_design/batch_get/get_screenshot/snapshot_layout
- `plugin-handlers`: 所有 Figma 命令处理器完全不变

## Impact

- **零应用代码改动**：不新增 handler、MCP tool、CommandType，所有新增内容为 YAML + Markdown
- **新增文件**：~12 个 YAML 测试用例 + 2 个 `.mdc` 规则文件
- **向后兼容**：现有 YAML 用例格式保持兼容（`prompt` 字段仍可用）
- **AI 自主性**：AI（CodeBuddy）拥有执行全流程所需的所有工具（MCP 工具 + 文件编辑 + 终端命令），规则文件仅提供流程引导
