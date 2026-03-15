# Tasks: Refactor MCP Tools — Align with Pencil

## Task 1: 更新 CommandType 枚举 ✅

**File**: `src/shared/types.ts`

**Changes**:
- 重命名 4 个枚举成员：
  - `FIND_EMPTY_SPACE` → `FIND_EMPTY_SPACE_ON_CANVAS`
  - `SEARCH_UNIQUE_PROPERTIES` → `SEARCH_ALL_UNIQUE_PROPERTIES`
  - `REPLACE_MATCHING_PROPERTIES` → `REPLACE_ALL_MATCHING_PROPERTIES`
  - `EXPORT_NODE` → `EXPORT_NODES`
- 枚举值（字符串）同步更新

**Acceptance**:
- TypeScript 编译通过
- 所有引用处自动更新（IDE refactor）

---

## Task 2: 更新 ToolDefinition 接口 ✅

**File**: `src/server/tools/define-tool.ts`

**Changes**:
- 接口新增 `transformParams?` 可选字段
- `registerFigmaTools` 函数中调用 `transformParams`（如果有的话）
- 参数映射逻辑：MCP 参数名 → Plugin 参数名

**Acceptance**:
- 接口保持向后兼容（`transformParams` 可选）
- 现有 tools 不受影响

---

## Task 3: 重写 tool 定义 — Description 对齐 ✅

**File**: `src/server/tools/index.ts`

**Changes**: 按 Pencil `docs/pencil-tools.md` 1:1 对齐所有 14 个 tools 的定义：

### 3.1 `batch_design`
- Description: 复用 Pencil 完整 DSL 文档（300+ 行），替换 `.pen` → `Figma`
- Schema: 保留 `operations: z.string()`（两者一致）
- 无 `filePath`

### 3.2 `batch_get`
- Description: 复用 Pencil 描述，替换 `.pen` → `Figma`
- Schema 新增: `includePathGeometry: z.boolean().optional()`
- Schema patterns 新增: `reusable: z.boolean().optional()`
- 无 `filePath`
- `transformParams`: 无需转换

### 3.3 `get_screenshot`
- Description: 复用 Pencil 描述（含使用指南和最佳实践）
- Schema: 保留 `nodeId` + `scale`（两者一致）
- 无 `filePath`

### 3.4 `snapshot_layout`
- Description: 复用 Pencil 描述
- Schema 变更:
  - `nodeId` → `parentId`（MCP 层改名，transformParams 映射回 `nodeId`）
  - 新增 `maxDepth: z.number().optional()`
  - 保留 `problemsOnly`
- 无 `filePath`
- `transformParams`: `{ parentId → nodeId }`

### 3.5 `get_editor_state`
- Description: 复用 Pencil 描述
- Schema 新增: `include_schema: z.boolean().optional()`
- `transformParams`: 透传（plugin 可忽略未知参数）

### 3.6 `get_variables`
- Description: 复用 Pencil 描述
- Schema: 无参数（两者一致）
- 无 `filePath`

### 3.7 `set_variables`
- Description: 复用 Pencil 描述
- Schema 重构: `operations` 数组 → `variables` object + `replace` boolean
- `transformParams`: 需要将新格式转换为 plugin 端期望的 `operations` 数组格式（或 plugin 端同步适配）
- **决策**: 暂时保留旧 schema 结构，只更新 description。schema 重构留到 plugin 端同步适配时一起做。

### 3.8 `get_local_styles`
- Description: 保留当前描述（Pencil 无此 tool）
- Schema: 不变

### 3.9 `get_local_components`
- Description: 保留当前描述（Pencil 无此 tool）
- Schema: 不变

### 3.10 `find_empty_space_on_canvas` (重命名)
- Description: 复用 Pencil 描述
- Name: `find_empty_space` → `find_empty_space_on_canvas`
- Schema: `padding` 改为 required（去掉 `.default(100)`）
- 无 `filePath`

### 3.11 `search_all_unique_properties` (重命名)
- Description: 复用 Pencil 描述
- Name: `search_unique_properties` → `search_all_unique_properties`
- Schema: `parentIds` → `parents`
- `transformParams`: `{ parents → parentIds }`

### 3.12 `replace_all_matching_properties` (重命名)
- Description: 复用 Pencil 描述
- Name: `replace_matching_properties` → `replace_all_matching_properties`
- Schema: `parentIds` → `parents`；properties 改为显式定义每个属性的 from/to schema
- `transformParams`: `{ parents → parentIds }`

### 3.13 `export_nodes` (重命名 + 重构)
- Description: 复用 Pencil 描述
- Name: `export_node` → `export_nodes`
- Schema 重构:
  - `nodeId: string` → `nodeIds: string[]`
  - 新增: `quality: z.number().optional()`
  - `format`: 扩展支持 `JPEG`, `WEBP`
- `transformParams`: `{ nodeIds → 需 plugin 端适配 }`

### 3.14 `set_viewport`
- Description: 复用 Pencil 描述
- Schema: 不变

**Acceptance**:
- 每个 tool 的 description 与 Pencil 对齐（已做 `.pen` → `Figma` 替换）
- Schema 增强参数正确定义
- TypeScript 编译通过

---

## Task 4: 更新 Plugin Handler 注册 ✅

**File**: `src/plugin/handlers/*.ts`

**Changes**:
- 更新 handler 注册使用新的 CommandType 值
- `FIND_EMPTY_SPACE` → `FIND_EMPTY_SPACE_ON_CANVAS`
- `SEARCH_UNIQUE_PROPERTIES` → `SEARCH_ALL_UNIQUE_PROPERTIES`
- `REPLACE_MATCHING_PROPERTIES` → `REPLACE_ALL_MATCHING_PROPERTIES`
- `EXPORT_NODE` → `EXPORT_NODES`

**Acceptance**:
- 所有 handler 正确注册
- 命令路由正常

---

## Task 5: 添加 Server Instructions ✅

**File**: `src/server/index.ts`

**Changes**:
- 在 `McpServer` 构造函数中添加 `instructions` 字段
- Instructions 内容参考 Pencil 的 instructions，替换为 figma-pilot 语义：
  - 列出所有可用 tools 及简要说明
  - 说明使用流程（先 get_editor_state → batch_get 了解结构 → batch_design 操作）
  - 注明 Figma 特有约束

**Acceptance**:
- MCP 客户端（如 Claude Desktop）可以看到 instructions
- Instructions 准确描述所有 tools

---

## Task 6: 构建验证 ✅

**Commands**:
```bash
npm run build
```

**Acceptance**:
- TypeScript 编译无错误
- 生成的 `dist/` 产物完整
- 工具数量确认：14 个（12 个对齐 Pencil + 2 个 figma-pilot 独有）

---

## Implementation Order

```
Task 1 (CommandType) 
  └──► Task 2 (ToolDefinition 接口)
        └──► Task 3 (Tool 定义重写) 
              └──► Task 4 (Plugin Handler)
                    └──► Task 5 (Server Instructions)
                          └──► Task 6 (Build 验证)
```

每个 Task 完成后做一次 `npm run build` 确保不破坏编译。

## Estimated Effort

| Task | 复杂度 | 预估时间 |
|------|--------|---------|
| Task 1 | 低 | 5 min |
| Task 2 | 低 | 10 min |
| Task 3 | 高 | 30 min（主要是 description 文本适配） |
| Task 4 | 低 | 10 min |
| Task 5 | 中 | 10 min |
| Task 6 | 低 | 5 min |
| **Total** | | **~70 min** |
