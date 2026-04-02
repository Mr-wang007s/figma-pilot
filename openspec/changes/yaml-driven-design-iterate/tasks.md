# YAML-Driven Design Iterate — Tasks

## Phase 1: YAML 测试用例扩展

### 1. 扩展 YAML 格式定义

- [x] 1.1 在 `tests/` 下新增 `README.md`，文档化 YAML 测试用例格式规范——包含 `setup.operations`（精确 DSL）、`cleanup`、所有 assertion types 的定义和示例
- [x] 1.2 更新已有的 `tests/cases/tier-1/TC003-create-text.yaml`，补充 `setup.operations` 字段作为格式示范（保留原有 `prompt` 字段，两者并存）

### 2. 新增属性回归 YAML 用例（tier-1）

- [x] 2.1 `TC019-font-weight-roundtrip.yaml` — fontWeight 写入→读回验证（700→Bold, 300→Light, 600→SemiBold）
- [x] 2.2 `TC020-fills-solid-color.yaml` — SOLID fills 颜色写入→读回验证（r/g/b 近似匹配）
- [x] 2.3 `TC021-effects-drop-shadow.yaml` — DROP_SHADOW effect 写入→读回验证（type/offset/radius/color）
- [x] 2.4 `TC022-rotation.yaml` — rotation 属性写入→读回验证（45°, 90°, -30°）
- [x] 2.5 `TC023-blend-mode.yaml` — blendMode 属性写入→读回验证（MULTIPLY, SCREEN, OVERLAY）
- [x] 2.6 `TC024-text-properties.yaml` — 文本属性集合验证（letterSpacing, lineHeight, textAlignHorizontal）
- [x] 2.7 `TC025-padding-shorthand.yaml` — padding 简写验证（padding:16 → paddingTop/Right/Bottom/Left 均为 16）
- [x] 2.8 `TC026-four-corner-radius.yaml` — 四角独立圆角验证（topLeftRadius/topRightRadius/bottomLeftRadius/bottomRightRadius）
- [x] 2.9 `TC027-strokes.yaml` — strokes + strokeWeight + strokeAlign 验证
- [x] 2.10 `TC028-auto-layout-full.yaml` — Auto Layout 完整属性验证（layoutMode + itemSpacing + padding + primaryAxisAlignItems + counterAxisAlignItems + counterAxisSizingMode）

---

## Phase 2: Skill 文件创建（从 Rule 重构为 Skill）

> **设计决策**：design-iterate 是完整的多阶段工作流（210 行），不是简单约束，应作为 CodeBuddy Skill 而非 Rule。
> 与 `openspec-explore`、`knowledge-code-analyzer` 等已有 Skill 同构。
> design-knowledge 作为 Skill 的 references 资料，而非独立 Rule。

### 3. design-iterate — 迭代流程 Skill（已有内容，需迁移）

- [x] 3.1 ~创建 `.codebuddy/rules/design-iterate.mdc`~ → 内容已创建（Phase 0-4 工作流）
- [x] 3.2 编写 Phase 0（YAML 回归测试）详细执行步骤
- [x] 3.3 编写 Phase 1（快循环）DSL 参数迭代流程
- [x] 3.4 编写 Phase 2（慢循环）Plugin Code 修复流程
- [x] 3.5 编写 Phase 3（元循环）知识沉淀规则
- [x] 3.6 编写 Phase 4（总结）输出格式模板
- [x] 3.7 编写迭代控制规则（30 轮上限、重试策略）
- [x] 3.8 **迁移为 Skill**：创建 `.codebuddy/skills/design-iterate/SKILL.md`，从 `design-iterate.mdc` 转化，使用 CodeBuddy Skill frontmatter 格式（name/description）
- [x] 3.9 删除旧文件 `.codebuddy/rules/design-iterate.mdc`

### 4. design-knowledge — 设计知识库（已有内容，需迁移）

- [x] 4.1 ~创建 `.codebuddy/rules/design-knowledge.mdc`~ → 内容已创建
- [x] 4.2 提取基础属性清单
- [x] 4.3 提取文本属性清单和 fontWeight 映射表
- [x] 4.4 编写已知问题映射表
- [x] 4.5 编写 DSL 最佳实践
- [x] 4.6 编写 MCP Tool 使用技巧
- [x] 4.7 **迁移为 references**：移动到 `.codebuddy/skills/design-iterate/references/design-knowledge.md`，去掉 .mdc frontmatter
- [x] 4.8 删除旧文件 `.codebuddy/rules/design-knowledge.mdc`
- [x] 4.9 在 SKILL.md 中引用 references/design-knowledge.md（指导 AI 在迭代中读取该文件）

---

## Phase 3: 验证与迭代

### 5. 端到端验证

> **Blocked**: MasterGo 插件未加载最新 `dist/code.js`。所有属性（fills/rotation/fontSize 等）读回均为默认值。
> 节点能创建（name 正确），但 `applyBaseProps`/`applyTextProps` 未执行。
> 需要先解决插件部署/热重载问题后再继续验证。

- [ ] 5.0 **前置**：确认 MasterGo 插件已加载最新构建的 `dist/code.js`（验证方法：创建一个带 fills 的 rectangle，读回 fills 颜色应非默认灰色）
- [ ] 5.1 使用 MCP `batch_design` 执行 TC020（fills roundtrip），验证 fills_color_match assertions 流程可行
- [ ] 5.2 使用 MCP 执行 TC021（effects）和 TC022（rotation），验证更多属性类型的回归测试
- [ ] 5.3 按 SKILL.md 的 Phase 0 流程，连续执行 3 个以上 YAML 用例，验证完整回归流程
- [ ] 5.4 如果发现属性不生效（测试失败），按 Phase 2 修 plugin code → build → 重载 → 重验证，验证慢循环闭环
- [ ] 5.5 验证完成后，按 Phase 3 将发现的经验更新到 references/design-knowledge.md

### 6. 最终检查

- [x] 6.1 确认所有新增 YAML 文件格式合法（YAML lint）
- [x] 6.2 确认两个 .mdc 规则文件的 frontmatter 格式正确
- [x] 6.3 确认 design-knowledge.mdc 的属性清单与实际代码一致
- [x] 6.4 `npm run build --workspace=apps/figma-plugin` 确认 plugin code 构建通过
