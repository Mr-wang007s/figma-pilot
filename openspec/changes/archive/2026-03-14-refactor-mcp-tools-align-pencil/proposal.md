# Proposal: Refactor MCP Tools — Align with Pencil

## Summary

基于 Pencil MCP Server（`docs/pencil-tools.md`）的 15 个 tools 定义，1:1 对齐重构 figma-pilot 的 MCP tool 层。Pencil 作为成熟的 .pen 设计编辑器 MCP 实现，其 tool 描述、使用示例、参数设计经过大量 AI 交互验证，直接复用可以大幅提升 AI 调用质量。

## Motivation

### 现状问题

1. **Tool 描述过于简短** — 当前 figma-pilot 的 tool description 都是一行概要（如 `"Batch execute design operations using DSL syntax."`），缺少：
   - 详细的使用指南和最佳实践
   - 丰富的示例代码
   - 操作语法的完整定义（I/U/R/M/D/C/G 各操作的格式说明）
   - 注意事项和约束条件

2. **缺少 Pencil 独有的 3 个高价值 tools**：
   - `open_document` — 打开/创建 .pen 文件
   - `get_guidelines` — 获取设计规范（table/tailwind/landing-page/mobile-app 等 8 个主题）
   - `get_style_guide` / `get_style_guide_tags` — 获取设计灵感的 style guide 系统

3. **工具命名不一致** — figma-pilot 使用 Figma 语义（如 `export_node` 单数），而 Pencil 使用更通用的命名（`export_nodes` 复数支持批量导出）

4. **参数差异未对齐** — Pencil 的多数 tools 都有 `filePath` 参数（指定 .pen 文件路径），figma-pilot 没有（因为 Figma 通过 plugin API 直接操作当前文档）。这个差异需要在 MCP Server 层适配。

### 为什么直接复用 Pencil

- Pencil 的 tool descriptions 包含 **完整的 DSL 语法文档**（仅 `batch_design` 一个 tool 的描述就有 300+ 行），AI 模型可以直接从描述中学习操作语法
- Pencil 的描述已通过大量 AI 交互迭代优化，对 Claude/GPT 系模型的 tool calling 效果极好
- 两者面向同一设计领域（节点树操作），核心概念完全一致

## Scope

### In Scope

1. **Description 对齐** — 14 个共有 tools 的 description 全部替换为 Pencil 版本
2. **参数适配** — 入参差异处理（Pencil 有 `filePath`，figma-pilot 不需要；命名差异如 `parentIds` → `parents`）
3. **新增 tool** — `open_document` 作为可选扩展（如果有 multi-file 场景）
4. **工具命名对齐** — 统一命名规范（如 `export_node` → `export_nodes`，`find_empty_space` → `find_empty_space_on_canvas`，`search_unique_properties` → `search_all_unique_properties`，`replace_matching_properties` → `replace_all_matching_properties`）
5. **Schema 增强** — 补充 Pencil 中有但 figma-pilot 缺少的可选参数（如 `batch_get` 的 `includePathGeometry`，`snapshot_layout` 的 `maxDepth`/`parentId`）
6. **Server instructions** — 添加 MCP Server 级别的 instructions 文案

### Out of Scope

- Plugin 端 handler 逻辑变更（此次只改 MCP tool 定义层）
- `get_guidelines` / `get_style_guide` 系列（这是 Pencil 的 AI 辅助功能，figma-pilot 暂不需要）
- Relay / Transport 层改动

## Mapping Table: Pencil → figma-pilot

| # | Pencil Tool | figma-pilot Current | Action | Note |
|---|------------|-------------------|--------|------|
| 1 | `batch_design` | `batch_design` | 🔄 对齐 description | 复用 Pencil 的 300+ 行完整 DSL 文档；去掉 `filePath` 参数 |
| 2 | `batch_get` | `batch_get` | 🔄 对齐 description + schema | 增加 `includePathGeometry` 参数；patterns schema 对齐（加 `reusable`）；去掉 `filePath` |
| 3 | `get_screenshot` | `get_screenshot` | 🔄 对齐 description | 复用 Pencil 的使用指南；去掉 `filePath`；保留 `scale` |
| 4 | `snapshot_layout` | `snapshot_layout` | 🔄 对齐 description + schema | 增加 `maxDepth`/`parentId`；去掉 `filePath` |
| 5 | `get_editor_state` | `get_editor_state` | 🔄 对齐 description + schema | 增加 `include_schema` 参数（Pencil 特有，figma-pilot 可忽略或保留） |
| 6 | `get_variables` | `get_variables` | 🔄 对齐 description | 去掉 `filePath` |
| 7 | `set_variables` | `set_variables` | 🔄 对齐 description + schema | 重构为 Pencil 格式（`variables` object + `replace` boolean）；去掉 `filePath` |
| 8 | `get_local_styles` | `get_local_styles` | ✅ 保留 | Pencil 无此 tool（Pencil 用 variables 管理样式） |
| 9 | `get_local_components` | `get_local_components` | ✅ 保留 | Pencil 无此 tool（Pencil 通过 batch_get patterns 查 reusable） |
| 10 | `find_empty_space_on_canvas` | `find_empty_space` | 🔄 重命名 + 对齐 | 改名为 `find_empty_space_on_canvas`；`padding` 改为 required |
| 11 | `search_all_unique_properties` | `search_unique_properties` | 🔄 重命名 + 对齐 | 改名；`parentIds` → `parents` |
| 12 | `replace_all_matching_properties` | `replace_matching_properties` | 🔄 重命名 + 对齐 | 改名；`parentIds` → `parents`；properties schema 对齐 Pencil 格式 |
| 13 | `export_nodes` | `export_node` | 🔄 重命名 + 重构 schema | 改为批量导出模式：`nodeIds: string[]` + `outputDir` + `format` + `quality` |
| 14 | `set_viewport` | `set_viewport` | 🔄 对齐 description | 微调 |
| 15 | `open_document` | ❌ 无 | ➕ 可选新增 | Pencil 用于打开 .pen 文件，figma-pilot 可适配为切换 page/file |
| 16 | `get_guidelines` | ❌ 无 | ⏭ 跳过 | Pencil 特有的 AI 设计指南，figma-pilot 暂不需要 |
| 17 | `get_style_guide` | ❌ 无 | ⏭ 跳过 | Pencil 特有 |
| 18 | `get_style_guide_tags` | ❌ 无 | ⏭ 跳过 | Pencil 特有 |

## Success Criteria

- [ ] 所有 14 个共有 tools 的 description 完成对齐
- [ ] 4 个 tools 完成重命名（`find_empty_space` → `find_empty_space_on_canvas` 等）
- [ ] `export_node` 重构为 `export_nodes`（支持批量导出）
- [ ] CommandType 枚举同步更新
- [ ] Plugin handler 映射正确（新命名 → 旧 handler）
- [ ] MCP Server instructions 添加
- [ ] `npm run build` 通过
