# Design: Refactor MCP Tools �?Align with Pencil

## Architecture Overview

本次重构只涉�?**MCP Server Tool 定义�?*，不改变三层中继架构�?

```
AI Client ──stdio──�?MCP Server ──ws──�?Relay ──ws──�?Figma Plugin
                     �?                                   �?
                     �?只改这里                            �?不改
                     �?(tool defs + descriptions)         �?(handlers)
```

### 影响的文�?

| 文件 | 变更类型 | 说明 |
|------|---------|------|
| `src/server/tools/index.ts` | **重写** | 所�?14 �?tool 定义�?description �?schema |
| `src/shared/types.ts` | **更新** | CommandType 枚举新增/重命�?4 个�?|
| `src/server/index.ts` | **新增** | 添加 server instructions |
| `src/server/tools/define-tool.ts` | **微调** | ToolDefinition 接口可能需要适配 |
| `src/plugin/handlers/index.ts` | **不变** | handler 注册不变，通过 CommandType 映射 |

## Detailed Design

### 1. Tool Description 对齐策略

**原则�?:1 复用 Pencil description，但做以下适配�?*

- 将所�?`.pen file` 替换�?`Figma file` �?`the current document`
- 移除所�?`filePath` 参数相关的描�?
- �?Pencil 特有术语替换�?Figma 术语（如 `reusable: true` �?`COMPONENT`�?
- 保留所有使用示例和最佳实践指�?

#### batch_design description 适配示例

Pencil 原文�?00+ 行完�?DSL 文档）→ 直接复用，只改：
- "in a .pen file" �?"in the current document"
- 移除 `filePath` 参数
- G() 操作改为 IMG() 操作（figma-pilot 的图片设置语义）

### 2. Tool 重命名方�?

| 旧名 | 新名 | CommandType 变更 |
|------|------|-----------------|
| `find_empty_space` | `find_empty_space_on_canvas` | `FIND_EMPTY_SPACE` �?`FIND_EMPTY_SPACE_ON_CANVAS` |
| `search_unique_properties` | `search_all_unique_properties` | `SEARCH_UNIQUE_PROPERTIES` �?`SEARCH_ALL_UNIQUE_PROPERTIES` |
| `replace_matching_properties` | `replace_all_matching_properties` | `REPLACE_MATCHING_PROPERTIES` �?`REPLACE_ALL_MATCHING_PROPERTIES` |
| `export_node` | `export_nodes` | `EXPORT_NODE` �?`EXPORT_NODES` |

**Plugin handler 兼容策略**：在 `registerHandler` 时同时注册旧命名，保�?plugin 侧无需改动�?

```typescript
// src/shared/types.ts
export enum CommandType {
  // ...保留旧值作为映射目�?
  FIND_EMPTY_SPACE_ON_CANVAS = 'FIND_EMPTY_SPACE', // 值不变，只改枚举键名
  // 或�?plugin 端也同步更新
}
```

**推荐方案**：直接改 CommandType 枚举�?**键名** �?**�?*，同时更�?plugin 端的 handler 注册。这样保持代码一致性，避免混乱�?

### 3. Schema 重构详细设计

#### 3.1 `batch_get` �?增加参数

```typescript
// 新增参数
includePathGeometry: z.boolean().optional()
  .describe('By default the `geometry` property of `path` nodes is replaced with "...". Pass true for full geometry data.'),

// patterns schema 扩展（增�?reusable 字段�?
patterns: z.array(z.object({
  type: z.string().optional().describe('Node type filter'),
  name: z.string().optional().describe('Name regex pattern'),
  visible: z.boolean().optional().describe('Visibility filter'),
  locked: z.boolean().optional().describe('Lock state filter'),
  reusable: z.boolean().optional().describe('Only return nodes with reusable equal to this value'),
})).optional(),
```

#### 3.2 `snapshot_layout` �?增加参数

```typescript
schema: {
  nodeId: z.string().optional().describe('Only return layout in this node subtree. If omitted, returns layout of the whole document.'),
  // 重命名：nodeId �?parentId (�?Pencil 对齐)
  // 实际实现：保�?nodeId 传给 plugin，但 MCP schema �?parentId
  parentId: z.string().optional().describe('Only return the layout rectangles in this node subtree.'),
  maxDepth: z.number().optional().describe('Limit how deep to descend in the node tree.'),
  problemsOnly: z.boolean().optional().default(false).describe('Only return nodes with layout problems.'),
},
```

#### 3.3 `export_nodes` �?完整重构

```typescript
// 从单节点导出 �?批量导出
{
  name: 'export_nodes',
  description: `Export nodes to image files in PNG/JPEG/WEBP/PDF formats.
- Takes an array of node IDs and exports each one as a separate image file.
- Supports PNG, JPEG, WEBP and PDF formats.
- Returns the file paths or base64 data of exported images.
- For PDF, all nodes are combined into a single multi-page document.`,
  schema: {
    nodeIds: z.array(z.string()).describe('Array of node IDs to export'),
    format: z.enum(['PNG', 'JPEG', 'WEBP', 'PDF']).optional().default('PNG').describe('Export format'),
    scale: z.number().optional().default(2).describe('Export scale factor (default: 2)'),
    quality: z.number().optional().describe('Export quality for JPEG and WEBP (1-100)'),
  },
  command: CommandType.EXPORT_NODES,
  timeout: EXPORT_TIMEOUT,
}
```

#### 3.4 `set_variables` �?重构�?Pencil 格式

```typescript
// �?operations 数组 �?variables object + replace boolean
{
  name: 'set_variables',
  description: `Update the variables and themes defined in the current document.
- Don't specify themes separately! Theme axes and values that aren't yet present will be automatically registered.
- Variable names are arbitrary strings. They don't have to begin with a dollar sign!`,
  schema: {
    variables: z.record(z.unknown()).describe('Variable definitions object'),
    replace: z.boolean().optional().describe('If true, completely replace existing variable definitions instead of merging'),
  },
  command: CommandType.SET_VARIABLES,
}
```

#### 3.5 `get_editor_state` �?增加参数

```typescript
{
  name: 'get_editor_state',
  description: `Get the currently active editor state, the current user selection and other essential design information.`,
  schema: {
    include_schema: z.boolean().optional().default(true)
      .describe('Include additional schema information. Set to false if already loaded.'),
  },
  command: CommandType.GET_EDITOR_STATE,
}
```

#### 3.6 `find_empty_space_on_canvas` �?参数调整

```typescript
{
  name: 'find_empty_space_on_canvas',
  schema: {
    direction: z.enum(['top', 'right', 'bottom', 'left']).describe('Direction to search'),
    width: z.number().describe('Required width'),
    height: z.number().describe('Required height'),
    padding: z.number().describe('Min padding from other nodes'), // Pencil: required, �?default
    nodeId: z.string().optional().describe('Search relative to this node'),
  },
  command: CommandType.FIND_EMPTY_SPACE_ON_CANVAS,
}
```

#### 3.7 `search_all_unique_properties` �?参数重命�?

```typescript
{
  name: 'search_all_unique_properties',
  schema: {
    parents: z.array(z.string()).describe('IDs of all parent nodes to search'),  // parentIds �?parents
    properties: z.array(z.enum([...])).describe('List of properties to search for'),
  },
  command: CommandType.SEARCH_ALL_UNIQUE_PROPERTIES,
}
```

#### 3.8 `replace_all_matching_properties` �?参数重命�?+ schema 对齐

```typescript
{
  name: 'replace_all_matching_properties',
  schema: {
    parents: z.array(z.string()).describe('IDs of all parent nodes to search'),  // parentIds �?parents
    properties: z.object({  // �?z.record �?显式定义每个属性的 from/to schema
      fillColor: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      textColor: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      strokeColor: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      // ... Pencil 完整 schema
    }).describe('List of replacements for each property'),
  },
  command: CommandType.REPLACE_ALL_MATCHING_PROPERTIES,
}
```

### 4. Server Instructions

�?`src/server/index.ts` �?McpServer 构造函数中添加 instructions�?

```typescript
const mcpServer = new McpServer({
  name: 'vibe-design',
  version: VERSION,
  instructions: `The vibe-design MCP server provides tools for reading and writing to Figma designs...
  
Available tools:
- "get_editor_state()": Start with this tool to understand the current Figma file...
- "batch_get(patterns, nodeIds)": Retrieve nodes by searching...
- "batch_design(operations)": Execute design operations...
...`,
});
```

### 5. define-tool.ts Handler 适配

当前 handler 直接�?`params` 透传�?plugin�?

```typescript
const result = await transport.sendCommand(tool.command, params, tool.timeout);
```

对于参数重命名（�?`parents` �?`parentIds`），需要在 handler 层做映射�?

```typescript
export interface ToolDefinition<T extends ZodRawShape> {
  name: string;
  description: string;
  schema: T;
  command: CommandType;
  timeout?: number;
  transformParams?: (params: Record<string, unknown>) => Record<string, unknown>;  // 新增
}
```

Handler 中：

```typescript
const transformedParams = tool.transformParams ? tool.transformParams(params) : params;
const result = await transport.sendCommand(tool.command, transformedParams, tool.timeout);
```

这样 MCP 层的参数名可以与 Pencil 对齐，�?plugin 端不需要改动�?

### 6. 向后兼容

- **MCP 工具名变�?* �?breaking change，但当前版本 `0.1.0`，尚未对外发布，不需要向后兼�?
- **CommandType �?* 需同步更新 plugin 端注册代�?
- 如果需要临时兼容，可在 plugin 端同时注册旧名和新名
