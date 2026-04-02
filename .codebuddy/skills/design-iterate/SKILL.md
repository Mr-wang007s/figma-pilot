---
name: design-iterate
description: >-
  驱动设计验证迭代闭环：YAML 回归测试 → 截图分析 → Plugin Code 修复 → 知识沉淀。
  当用户要求设计验证、属性测试、迭代修复 plugin code 或运行 YAML 回归测试时使用。
  触发词：设计验证、design iterate、验证效果、回归测试、属性测试、roundtrip test。
---

# Design Iterate — 设计验证迭代 Skill

AI 自主执行"设计→截图→分析→修复"的迭代闭环，持续优化 DSL 参数、Plugin Code 和知识库。

## 知识库

迭代过程中请读取参考知识：

```
read_file(".codebuddy/skills/design-iterate/references/design-knowledge.md")
```

该文件包含：Plugin Code 属性支持清单、已知问题映射表、DSL 最佳实践、MCP Tool 使用技巧。
在 Phase 3（元循环）中发现新经验时，更新该文件。

## 总体控制

- **最大迭代轮数**: 30 轮（AI 自主判断何时停止）
- **迭代轮计数**: 每次 Phase 0 全量回归 或 Phase 1 单次快循环 算一轮
- **停止条件**: 所有测试通过 且 设计效果满意 或 达到上限
- **失败重试**: 同一问题最多重试 3 次，仍失败则报告并停止

---

## Phase 0: YAML 回归测试

当需要验证 plugin code 的属性处理能力时，按以下步骤执行。

### 步骤

1. **读取 YAML 用例**
   ```
   read_file("tests/cases/tier-1/TC0XX-*.yaml")
   ```
   解析 YAML 内容，提取 `setup.operations` 和 `assertions`。

2. **执行 DSL**
   ```
   mcp:batch_design({ operations: setup.operations })
   ```
   检查返回结果：
   - `success: true` → L0 断言通过
   - 记录 `warnings` 数组（后续分析用）
   - 记录所有创建的 `nodeId`

3. **读回属性验证**
   ```
   mcp:batch_get({ patterns: [{ name: "__tc0XX__" }], searchDepth: 2, readDepth: 2 })
   ```
   对每个 L1 断言：
   - `node_exists`: 检查返回的节点列表中是否存在匹配 name + nodeType 的节点
   
   对每个 L2 断言：
   - `property_match`: 对比读回的属性值与 checks 中的期望值
   - `font_style_contains`: 检查 fontName.style 是否包含指定关键词
   - `fills_color_match`: 对比 fills[0].color 的 r/g/b 与期望值，允许 tolerance 误差
   - `effects_type_match`: 检查 effects 数组中是否存在指定 type
   - `layout_mode`: 检查 layoutMode/itemSpacing/padding 等值
   - `child_count`: 检查子节点数量，支持 eq/gte/lte 操作符
   - `text_content`: 检查 characters 属性
   - `warnings_absent`: 检查 batch_design 返回的 warnings 中不包含指定模式

4. **记录结果**
   ```
   TC019: ✅ PASS (fontWeight roundtrip)
   TC020: ✅ PASS (fills solid color)  
   TC022: ❌ FAIL — rotation:45 写入后读回 0 (属性未生效)
   ```

5. **清理** (如果 YAML 中 `cleanup: true`)
   ```
   mcp:batch_design({ operations: 'D("rootNodeId")' })
   ```

6. **汇总报告**
   ```
   YAML 回归测试: 9/10 passed
   失败用例: TC022-rotation (rotation 属性未生效)
   ```

### 结果处理

- **全部通过** → 进入 Phase 4 总结
- **有失败** → 分析失败原因：
  - 检查 batch_design 的 warnings → 有 "Unknown property" → 进入 Phase 2（Code 缺陷）
  - 检查 batch_design 的 warnings → 有 "Failed to set" → 进入 Phase 2（Code bug）
  - 无 warnings 但属性值不一致 → 进入 Phase 2（属性处理逻辑有误）
  - YAML 中 DSL 格式有误 → 进入 Phase 1（修 YAML）

---

## Phase 1: 快循环（DSL 参数迭代）

当问题出在 DSL 参数（setup.operations 写法不对或设计参数需调整）时执行。

### 步骤

1. **分析问题** — 确认是 DSL 参数问题而非 Code 缺陷
2. **调整 DSL** — 修改 YAML 中的 setup.operations 或修改当次 batch_design 的参数
3. **重新执行** — 再次调用 batch_design + batch_get 验证
4. **截图确认**（可选）— 调用 `mcp:get_screenshot` 进行视觉验证

### 三重验证策略

当需要深度验证时，使用三重交叉验证：

| 信号源 | 如何获取 | 判断 |
|--------|---------|------|
| warnings | batch_design 返回的 warnings 数组 | "Unknown property X" → Code 不支持该属性 |
| 属性值 | batch_get 读回的节点属性 | 写入值 ≠ 读回值 → 属性处理有 bug |
| 截图 | get_screenshot 视觉效果 | 看起来不对 → 可能是平台渲染问题或 DSL 参数问题 |

### 快循环上限

- 最多 5 轮快循环
- 如果 5 轮后仍未解决 → 判断为 Code 缺陷 → 进入 Phase 2

---

## Phase 2: 慢循环（Plugin Code 修复）

当确认是 plugin code 的能力缺陷时执行。

### 源码定位指引

| 问题类型 | 修复位置 | 说明 |
|---------|---------|------|
| 通用属性不生效 | `handlers/nodes/base.ts` | applyBaseProps 的 switch case |
| 文字属性不生效 | `handlers/nodes/text.ts` | applyTextProps 的处理逻辑 |
| fontWeight 映射错误 | `handlers/nodes/text.ts` | mapFontWeight 函数 |
| fills/strokes 格式问题 | `handlers/nodes/base.ts` | normalizePaints 函数 |
| 节点创建失败 | `handlers/nodes/index.ts` | createNode switch case |
| DSL 执行引擎问题 | `handlers/batch-design.ts` | 操作解析和执行逻辑 |
| Frame 特有问题 | `handlers/nodes/frame.ts` | applyFrameProps |
| Shape 特有问题 | `handlers/nodes/shapes.ts` | 各形状创建函数 |

### 步骤

1. **读取源码**
   ```
   read_file("apps/figma-plugin/src/handlers/nodes/base.ts")
   ```
   定位到具体的 switch case 或处理函数。

2. **修复代码**
   ```
   replace_in_file → 添加缺失的属性处理 / 修复逻辑 bug
   ```

3. **构建**
   ```
   execute_command("npm run build --workspace=apps/figma-plugin")
   ```
   确认编译通过。

4. **提示用户重载插件**
   ```
   ask_followup_question:
     "Plugin 代码已更新并构建完成。请在 Figma/MasterGo 中重载插件后继续。"
     选项: ["✅ 已重载，继续验证", "❌ 暂停，稍后继续"]
   ```

5. **回到 Phase 0** — 重跑失败的 YAML 用例验证修复效果

### 慢循环上限

- 每次慢循环包含：改代码 + build + 重载 + 验证
- 最多 5 次慢循环（即最多改 5 轮代码）

---

## Phase 3: 元循环（知识沉淀）

AI 在迭代过程中主动判断，当发现以下情况时触发：

### 触发条件

- 发现了一个新的 bug 模式（某属性在特定条件下不生效）
- 发现了 DSL 的最佳写法（某种写法比另一种更可靠）
- 修复了一个 plugin code 问题（值得记录避免重复）
- 发现了 MCP 工具的使用技巧

### 更新目标

| 发现类型 | 更新文件 |
|---------|---------|
| 已知问题/bug 模式 | `.codebuddy/skills/design-iterate/references/design-knowledge.md` 的已知问题映射表 |
| DSL 最佳实践 | `.codebuddy/skills/design-iterate/references/design-knowledge.md` 的 DSL 最佳实践 |
| 属性支持变更 | `.codebuddy/skills/design-iterate/references/design-knowledge.md` 的属性清单 |
| MCP tool 使用技巧 | `.codebuddy/skills/design-iterate/references/design-knowledge.md` 的 MCP 技巧 |
| 通用经验（影响所有 Agent） | `packages/mcp-server/src/tools/design-tools.ts` 的 description |

---

## Phase 4: 总结

### 输出格式

```
## 设计迭代完成

### 测试报告
- YAML 回归: N/M passed
- 失败用例: (列表或"无")

### 本次变更
- Plugin Code: (修改的文件和内容摘要，或"无变更")
- YAML 用例: (新增/修改的用例，或"无变更")
- 知识库: (更新的内容，或"无更新")

### 迭代统计
- 总轮数: X 轮
- 快循环: X 轮
- 慢循环: X 轮
- 知识沉淀: X 条
```
