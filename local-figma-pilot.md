# figma-pilot: AI-Driven Figma Design via MCP
> 2026-03-10 / Status: APPROVED (Updated: tool surface redesign based on pencil.dev MCP reference)

## 目标

复刻 pencil.dev 的核心能力，构建一个通过 MCP 协议让 AI（Claude Code、Cursor 等）直接操控 Figma 的工具。项目名称：**figma-pilot**。

核心差异化：
1. 提供 `batch_design` / `batch_get` 统一批量接口（减少 MCP 轮次）
2. 支持 `get_screenshot` 让 AI "看到" 设计
3. 支持 `snapshot_layout` 布局智能分析
4. 同时兼容 Node.js 和 Bun 运行时

## 技术约束

| 约束 | 说明 |
|------|------|
| **MCP SDK** | `@modelcontextprotocol/sdk@^1.27.1` + `zod@^3.25`，使用 `server.tool()` API |
| **架构** | 三层：MCP Server ↔ WebSocket Relay ↔ Figma Plugin（生命周期解耦是关键） |
| **运行时** | 同时支持 Node.js 和 Bun，WebSocket 使用 `ws` 库 |
| **构建** | tsup 输出 ESM，Figma Plugin 用 esbuild 单独打包 |
| **Figma 沙箱** | code.js 无 DOM/XHR；ui.html 可 WebSocket；通信靠 postMessage |
| **批量操作** | 需 chunk 策略（每批 5 个节点，批间 delay），无明确超时但需自控 |
| **字体** | 修改文本前必须 `figma.loadFontAsync()`，失败需 fallback |
| **网络** | manifest.json 需声明 `networkAccess.allowedDomains` |

## 方案

### 架构图

```
AI Agent (Claude Code / Cursor / etc.)
  ↕ stdio / SSE (MCP Protocol)
MCP Server (TypeScript, 14 tool definitions)
  ↕ WebSocket Client (ws library)
WebSocket Relay Server (port 3055, channel-based routing)
  ↕ WebSocket Server
Figma Plugin (ui.html: WS 连接 + code.ts: Figma API 执行)
```

### MCP Tools 清单（14 tools，参考 pencil.dev）

对齐 pencil.dev 的设计哲学：**少量高能工具 > 大量细粒度工具**。AI 通过少数几个强大工具完成所有设计任务，减少工具选择认知负担和 MCP 调用轮次。

| # | Tool 名称 | 类别 | 读/写 | 说明 |
|---|-----------|------|-------|------|
| 1 | **batch_design** | 设计 | Write | 批量执行 insert/copy/update/replace/move/delete 操作（核心写工具） |
| 2 | **batch_get** | 查询 | Read | 按 pattern 搜索 + 按 nodeId 批量读取节点（核心读工具） |
| 3 | **get_screenshot** | 分析 | Read | 获取指定节点的截图（PNG base64），让 AI "看到" 设计 |
| 4 | **snapshot_layout** | 分析 | Read | 分析布局结构，检测重叠/裁剪/对齐问题 |
| 5 | **get_editor_state** | 编辑器 | Read | 获取当前活跃页面、选区、文件信息等编辑器上下文 |
| 6 | **get_variables** | 变量 | Read | 获取文件中定义的变量和主题（Design Tokens） |
| 7 | **set_variables** | 变量 | Write | 更新/创建变量和主题定义 |
| 8 | **get_local_styles** | 样式 | Read | 获取文件中的本地样式（颜色/文本/效果/网格） |
| 9 | **get_local_components** | 组件 | Read | 获取文件中的本地组件列表及其属性定义 |
| 10 | **find_empty_space** | 画布 | Read | 在画布上指定方向查找给定尺寸的空白区域 |
| 11 | **search_unique_properties** | 分析 | Read | 递归搜索节点树中所有唯一属性值（颜色/字体/间距审计） |
| 12 | **replace_matching_properties** | 设计 | Write | 递归批量替换节点树中匹配的属性值（全局样式替换） |
| 13 | **export_node** | 导出 | Read | 导出节点为 PNG/SVG/PDF，支持 scale 参数 |
| 14 | **set_viewport** | 编辑器 | Write | 设置视口位置和缩放，zoom to node |

#### 与 pencil.dev 工具的对照表

| pencil.dev 工具 | figma-pilot 对应 | 差异说明 |
|-----------------|------------------|----------|
| `batch_design` | `batch_design` | 核心相同；pencil 用 I()/U()/R()/M()/D()/C() DSL，figma-pilot 采用类似操作 DSL 适配 Figma API |
| `batch_get` | `batch_get` | 核心相同；pencil 支持 pattern/nodeIds/readDepth/searchDepth，figma-pilot 同样支持 |
| `get_screenshot` | `get_screenshot` | 直接对应 |
| `snapshot_layout` | `snapshot_layout` | 直接对应；增加 problemsOnly 参数检测布局问题 |
| `get_editor_state` | `get_editor_state` | 直接对应 |
| `get_variables` | `get_variables` | 直接对应 |
| `set_variables` | `set_variables` | 直接对应 |
| `open_document` | *(不需要)* | Figma Plugin 模式下文档已打开，无需此工具 |
| `get_guidelines` | *(P2 考虑)* | pencil 特有的设计规则系统；figma-pilot 可通过 MCP Prompts 替代 |
| `get_style_guide` | *(P2 考虑)* | pencil 特有的风格灵感系统；figma-pilot 可后续扩展 |
| `get_style_guide_tags` | *(P2 考虑)* | 同上 |
| `find_empty_space_on_canvas` | `find_empty_space` | 直接对应 |
| `search_all_unique_properties` | `search_unique_properties` | 直接对应 |
| `replace_all_matching_properties` | `replace_matching_properties` | 直接对应；支持 fillColor/textColor/strokeColor/fontSize/fontFamily/fontWeight/cornerRadius/padding/gap/strokeThickness |
| *(无)* | `get_local_styles` | Figma 特有：本地样式系统（Paint/Text/Effect/Grid Styles） |
| *(无)* | `get_local_components` | Figma 特有：本地组件系统 |
| *(无)* | `export_node` | Figma 特有：多格式导出（PNG/SVG/PDF），pencil 的导出集成在 batch_design 中 |
| *(无)* | `set_viewport` | Figma 特有：视口控制 |

### batch_design API 设计（对齐 pencil.dev DSL 风格）

采用 pencil.dev 的操作 DSL 语法，适配 Figma API：

```typescript
// 操作 DSL 语法（字符串格式，每行一个操作）
batch_design({
  operations: `
    frame1=I(body, {type: "FRAME", x: 0, y: 0, width: 400, height: 300, name: "Card"})
    rect1=I(frame1, {type: "RECTANGLE", width: 400, height: 200, fills: [{type: "SOLID", color: {r: 0.95, g: 0.95, b: 0.95}}]})
    text1=I(frame1, {type: "TEXT", x: 20, y: 220, content: "Hello World", fontSize: 24})
    U(text1, {fontFamily: "Inter", fontWeight: 700})
    M(rect1, {x: 0, y: 0})
  `
})
```

**操作函数：**

| 函数 | 语义 | Figma 映射 | 示例 |
|------|------|-----------|------|
| `I(parent, props)` | Insert 插入新节点 | `figma.createXXX()` + 设置属性 | `frame1=I(body, {type: "FRAME", ...})` |
| `U(target, props)` | Update 更新属性 | 修改节点属性 | `U(frame1, {fills: [...], opacity: 0.8})` |
| `R(target, props)` | Replace 替换节点 | 删除旧节点 + 创建新节点 | `newNode=R(oldId, {type: "TEXT", ...})` |
| `M(target, props)` | Move 移动/重排 | `parent.insertChild()` | `M(node1, {parentId: frame2, index: 0})` |
| `D(target)` | Delete 删除节点 | `node.remove()` | `D(node1)` |
| `C(target)` | Copy/Clone 复制 | `node.clone()` | `copy1=C(node1)` |
| `IMG(target, url)` | 设置图片填充 | 下载 + `figma.createImage()` | `IMG(rect1, "https://...")` |

**规则：**
- 每行一个操作，`binding=OP(...)` 格式
- `body` 为当前页面根节点的特殊引用
- binding 可被后续操作引用（如 `frame1` 创建后，`I(frame1, ...)` 在其下插入子节点）
- 每批最多 25 个操作（对齐 pencil.dev 限制）
- 操作失败时回滚该批次所有已执行操作（Figma 支持 `figma.commitUndo()`）
- 返回值包含每个操作的结果和潜在问题列表

### batch_get API 设计（对齐 pencil.dev）

```typescript
batch_get({
  // 按 pattern 搜索节点
  patterns: [
    { type: "COMPONENT" },                    // 搜索所有组件
    { name: "Button.*", type: "INSTANCE" },    // 正则匹配名称
    { type: "TEXT" }                           // 搜索所有文本节点
  ],
  // 按 ID 直接读取
  nodeIds: ["1:23", "4:56", "7:89"],
  // 搜索范围
  parentId: "0:1",          // 限定在某节点子树内搜索（可选）
  searchDepth: 3,           // 搜索深度限制（可选）
  readDepth: 2,             // 返回节点的子树展开深度（默认 1）
  // 高级选项
  resolveInstances: false,  // 是否展开组件实例为完整子树
  resolveVariables: false   // 是否将变量引用解析为实际值
})
```

**pattern 支持的匹配字段：**
- `type`: 节点类型（FRAME/GROUP/RECTANGLE/ELLIPSE/TEXT/COMPONENT/INSTANCE 等）
- `name`: 节点名称（支持正则表达式）
- `visible`: 是否可见
- `locked`: 是否锁定

### find_empty_space API 设计

```typescript
find_empty_space({
  direction: "right",   // top/right/bottom/left
  width: 400,
  height: 300,
  padding: 100,         // 与其他元素的最小间距
  nodeId: "1:23"        // 可选：相对于某节点查找（默认相对于整个画布内容）
})
// 返回: { x: number, y: number }
```

### search_unique_properties / replace_matching_properties API 设计

```typescript
// 审计：找出节点树中所有使用的唯一颜色值
search_unique_properties({
  parentIds: ["0:1"],
  properties: ["fillColor", "textColor", "fontSize", "fontFamily"]
})
// 返回: { fillColor: ["#FF0000", "#00FF00", ...], fontSize: [12, 14, 16, ...], ... }

// 全局替换：把所有 #FF0000 替换为 #0066CC
replace_matching_properties({
  parentIds: ["0:1"],
  properties: {
    fillColor: [{ from: "#FF0000", to: "#0066CC" }],
    fontFamily: [{ from: "Roboto", to: "Inter" }]
  }
})
```

**支持替换的属性：**
fillColor, textColor, strokeColor, strokeThickness, cornerRadius, padding, gap, fontSize, fontFamily, fontWeight

### 项目结构

```
figma-pilot/
├── package.json                    # 根包配置
├── tsconfig.json                   # 共享 TS 配置
├── tsup.config.ts                  # Server + Relay 构建
├── README.md
├── .gitignore
│
├── src/
│   ├── server/                     # MCP Server
│   │   ├── index.ts                # 入口：创建 McpServer，注册 tools，启动 transport
│   │   ├── transport.ts            # WS 客户端，连接 Relay，请求-响应关联
│   │   ├── tools/
│   │   │   ├── index.ts            # Tool 注册中心（14 tools）
│   │   │   ├── define-tool.ts      # defineFigmaTool() 工具定义辅助函数
│   │   │   ├── batch-design.ts     # batch_design（核心写工具）
│   │   │   ├── batch-get.ts        # batch_get（核心读工具）
│   │   │   ├── screenshot.ts       # get_screenshot
│   │   │   ├── layout.ts           # snapshot_layout
│   │   │   ├── editor.ts           # get_editor_state, set_viewport
│   │   │   ├── variables.ts        # get_variables, set_variables
│   │   │   ├── styles.ts           # get_local_styles, get_local_components
│   │   │   ├── canvas.ts           # find_empty_space
│   │   │   ├── properties.ts       # search_unique_properties, replace_matching_properties
│   │   │   └── export.ts           # export_node
│   │   └── prompts/                # MCP Prompts (P2)
│   │       ├── index.ts
│   │       ├── design-review.ts
│   │       └── layout-suggest.ts
│   │
│   ├── relay/                      # WebSocket Relay Server
│   │   ├── index.ts                # 入口：HTTP + WS 服务器
│   │   ├── channel.ts              # Channel 管理 (create/join/leave/list)
│   │   ├── router.ts               # 消息路由 (server ↔ plugin)
│   │   └── heartbeat.ts            # Ping/pong 心跳检测
│   │
│   ├── plugin/                     # Figma Plugin
│   │   ├── manifest.json           # Figma 插件清单
│   │   ├── code.ts                 # 插件主线程（沙箱），接收命令执行 Figma API
│   │   ├── ui.html                 # 插件 UI，WebSocket 连接 + 消息桥接
│   │   ├── handlers/               # 命令处理器（按功能领域）
│   │   │   ├── index.ts            # 处理器注册 + 分发
│   │   │   ├── batch-design.ts     # 操作 DSL 解析 + Figma API 执行引擎
│   │   │   ├── batch-get.ts        # pattern 搜索 + nodeId 读取
│   │   │   ├── screenshot.ts       # figma.exportAsync() 截图
│   │   │   ├── layout.ts           # 布局分析 + 问题检测
│   │   │   ├── editor.ts           # 编辑器状态 + 视口控制
│   │   │   ├── variables.ts        # 变量/主题 CRUD
│   │   │   ├── styles.ts           # 样式 + 组件查询
│   │   │   ├── canvas.ts           # 空白区域查找
│   │   │   ├── properties.ts       # 属性搜索 + 批量替换
│   │   │   └── export.ts           # 多格式导出
│   │   └── utils/
│   │       ├── serializer.ts       # Node → JSON 序列化（处理循环引用、chunk、深度控制）
│   │       ├── dsl-parser.ts       # 操作 DSL 解析器
│   │       ├── color.ts            # 颜色转换辅助
│   │       └── traversal.ts        # 树遍历 + pattern 匹配工具
│   │
│   └── shared/                     # 共享类型和协议定义
│       ├── protocol.ts             # 消息类型、命令枚举
│       ├── types.ts                # Figma 节点类型映射
│       ├── errors.ts               # 错误码和错误类
│       └── constants.ts            # 共享常量（超时、限制、版本）
│
├── scripts/
│   ├── build-plugin.ts             # 构建 Figma 插件
│   ├── dev.ts                      # 开发模式：watch + relay + hot reload
│   └── start.sh                    # 一键启动脚本 (relay + MCP server)
│
└── test/
    ├── server/                     # MCP server 单元测试
    ├── relay/                      # Relay 单元测试
    ├── plugin/                     # Plugin handler 测试（mock figma）
    └── integration/                # 端到端集成测试
```

### 通信协议

```typescript
// 基础消息信封
interface Message {
  id: string;              // UUID v4
  type: 'COMMAND' | 'RESPONSE' | 'ERROR' | 'HEARTBEAT' | 'CHUNK' | 'CHANNEL' | 'PROGRESS';
  channelId: string;
  timestamp: number;
}

// 命令 (server -> plugin)
interface CommandMessage extends Message {
  type: 'COMMAND';
  command: CommandType;
  params: Record<string, any>;
}

// 响应 (plugin -> server)
interface ResponseMessage extends Message {
  type: 'RESPONSE';
  requestId: string;
  success: boolean;
  data?: any;
  error?: { code: string; message: string; details?: any };
}

// 大数据分块 (plugin -> server)
interface ChunkMessage extends Message {
  type: 'CHUNK';
  requestId: string;
  chunkIndex: number;
  totalChunks: number;
  data: string;  // base64 segment
}

// 进度通知 (plugin -> server)
interface ProgressMessage extends Message {
  type: 'PROGRESS';
  requestId: string;
  current: number;
  total: number;
  message?: string;
}
```

### 错误处理 & 重连策略

| 场景 | 策略 |
|------|------|
| Plugin 断连 | 拒绝待处理请求(DISCONNECTED)，排队新命令等重连 |
| 命令超时 | 默认 30s，导出操作 120s |
| Figma API 错误 | 包装为 FIGMA_ERROR 返回原始信息 |
| 节点未找到 | NOT_FOUND + nodeId |
| Chunk 重组失败 | CHUNK_ERROR |
| batch_design 操作失败 | 回滚该批次已执行操作（figma.commitUndo），返回错误详情 + 问题列表 |
| Server→Relay 重连 | 指数退避 1s→2s→4s→8s→16s→30s(max)，重连后 re-join channel |
| Plugin→Relay 重连 | 同上，UI 显示连接状态指示器 |

## 任务列表

### Phase 1: 基础设施 (T1-T5)

| # | 任务 | 依赖 | 涉及文件 | 验证标准 | 风险 |
|---|------|------|----------|----------|------|
| T1 | 项目脚手架 | - | package.json, tsconfig, tsup.config | `npm run build` 成功 | Low |
| T2 | 共享协议和类型 | T1 | src/shared/* | 类型编译通过，下游可导入 | Low |
| T3 | WebSocket Relay Server | T2 | src/relay/* | 两个 WS 客户端可连接、加入频道、交换消息 | Medium |
| T4 | MCP Server 骨架 + Transport | T2,T3 | src/server/index.ts, transport.ts, tools/define-tool.ts | MCP Inspector 列出 tools，tool 调用发 WS 消息 | Medium |
| T5 | Figma Plugin 骨架 | T2 | src/plugin/* | 插件在 Figma 中加载，WS 连接建立，echo 命令往返 | High |

### Phase 2: 核心读工具 (T6-T8)

| # | 任务 | 依赖 | 涉及文件 | 验证标准 | 风险 |
|---|------|------|----------|----------|------|
| T6 | get_editor_state | T4,T5 | server/tools/editor.ts, plugin/handlers/editor.ts | 返回当前页面、选区、文件信息 | Low |
| T7 | batch_get 实现 | T4,T5 | server/tools/batch-get.ts, plugin/handlers/batch-get.ts, plugin/utils/serializer.ts, plugin/utils/traversal.ts | pattern 搜索返回匹配节点，nodeId 读取返回完整 JSON，深度控制正确 | Medium |
| T8 | 样式/组件/变量查询 | T7 | server/tools/styles.ts, variables.ts, plugin/handlers/styles.ts, variables.ts | 返回文件中的样式、组件、变量数据 | Low |

### Phase 3: 核心写工具 (T9-T11)

| # | 任务 | 依赖 | 涉及文件 | 验证标准 | 风险 |
|---|------|------|----------|----------|------|
| T9 | 操作 DSL 解析器 | T2 | plugin/utils/dsl-parser.ts | 正确解析 I/U/R/M/D/C/IMG 操作，binding 引用正确解析，语法错误友好报告 | Medium |
| T10 | batch_design 实现 | T7,T9 | server/tools/batch-design.ts, plugin/handlers/batch-design.ts | 所有操作类型正确执行，binding 跨操作引用正确，失败回滚，返回问题列表 | High |
| T11 | set_variables | T8 | server/tools/variables.ts, plugin/handlers/variables.ts | 创建/更新/删除变量和主题，与 get_variables 对称 | Low |

### Phase 4: 分析 & 画布工具 (T12-T15)

| # | 任务 | 依赖 | 涉及文件 | 验证标准 | 风险 |
|---|------|------|----------|----------|------|
| T12 | get_screenshot | T7 | server/tools/screenshot.ts, plugin/handlers/screenshot.ts | 指定节点的 PNG 截图 base64 正确返回，大图片 chunk 传输 | Medium |
| T13 | snapshot_layout | T7 | server/tools/layout.ts, plugin/handlers/layout.ts, plugin/utils/traversal.ts | 布局结构正确分析，problemsOnly=true 只返回问题节点 | Low |
| T14 | find_empty_space | T7 | server/tools/canvas.ts, plugin/handlers/canvas.ts | 各方向空白区域查找正确 | Low |
| T15 | search_unique_properties + replace_matching_properties | T7,T10 | server/tools/properties.ts, plugin/handlers/properties.ts | 属性审计返回完整唯一值列表，批量替换正确生效 | Low-Med |

### Phase 5: 导出 & 完善 (T16-T20)

| # | 任务 | 依赖 | 涉及文件 | 验证标准 | 风险 |
|---|------|------|----------|----------|------|
| T16 | export_node | T12 | server/tools/export.ts, plugin/handlers/export.ts | PNG/SVG/PDF 导出正确，scale 参数生效 | Medium |
| T17 | 大数据 Chunk 策略 | T12,T16 | shared/protocol.ts, plugin/handlers/*, server/transport.ts | 1MB+ 数据正确通过分块传输 | Medium |
| T18 | set_viewport | T6 | server/tools/editor.ts, plugin/handlers/editor.ts | 视口位置和缩放正确变化，zoom_to_node 正确 | Low |
| T19 | 错误处理 & 重连加固 | T1-T18 | 所有 transport/relay 文件 | 断连/重连场景不崩溃，待处理请求正确报错 | Medium |
| T20 | MCP Prompts (P2) | T4 | server/prompts/* | Prompts 在 MCP 客户端中出现 | Low |

### Phase 6: 测试 & 发布 (T21-T22)

| # | 任务 | 依赖 | 涉及文件 | 验证标准 | 风险 |
|---|------|------|----------|----------|------|
| T21 | 测试 | 全部 | test/* | 单元测试通过，关键路径覆盖 | Medium |
| T22 | 构建 & 发布 | T21 | scripts/, package.json, README.md | 全新安装+构建+运行成功 | Low |

**关键路径**: T1 → T2 → T3+T5(并行) → T4 → T7 → T9 → T10 → T12

## 涉及文件

全部为新建文件，项目路径 `/data/workspace/figma-pilot/`。完整文件清单见上方项目结构。

## 测试计划

| 改动模块 | 已有测试 | 需新增 | 测试类型 |
|----------|----------|--------|----------|
| src/shared/ | 无 | protocol 序列化、类型校验 | Unit |
| src/relay/ | 无 | channel 管理、消息路由、心跳 | Unit + Integration |
| src/server/transport.ts | 无 | 请求-响应关联、超时、重连、chunk 重组 | Unit |
| src/server/tools/* | 无 | 每个 tool 的 schema 验证和响应格式 | Unit |
| src/plugin/utils/dsl-parser.ts | 无 | DSL 解析：每种操作类型、binding 引用、语法错误 | Unit |
| src/plugin/handlers/* | 无 | 每个 handler（mock figma global）| Unit |
| src/plugin/utils/* | 无 | serializer、color、traversal、pattern matching | Unit |
| 端到端 | 无 | MCP client → server → relay → mock plugin → 返回 | Integration |

### 关键边界用例

| 场景 | 覆盖点 |
|------|--------|
| 空选择 | get_editor_state 返回空选区 |
| 不存在的 nodeId | batch_get 返回 NOT_FOUND 而非崩溃 |
| batch_design DSL 语法错误 | 解析阶段拒绝，返回友好错误信息 |
| batch_design binding 引用不存在的操作 | 验证阶段拒绝 |
| batch_design 操作失败 | 回滚已执行操作，返回错误 + 部分结果 |
| batch_get pattern 无匹配 | 返回空数组 |
| batch_get readDepth 过大 | 深度限制 + 截断提示 |
| 超大节点树序列化 | 深度限制 + 超时处理 |
| WebSocket 连接中断 | 待处理请求全部 reject，自动重连 |
| 字体加载失败 | batch_design 返回错误 + 可用字体列表 |
| 导出超大图片 | chunk 分块传输，超 10MB 拒绝 |
| 多客户端同 channel | channel 隔离，不同 channel 消息不泄漏 |
| Relay 崩溃重启 | 两端独立重连，channel 状态重建 |
| replace_matching_properties 无匹配 | 返回 replaced: 0，不报错 |
| find_empty_space 无可用空间 | 返回最远距离方向的坐标 + 警告 |
| search_unique_properties 空节点树 | 返回各属性空数组 |

### 回归风险

全新项目，无已有测试回归风险。

## 风险点

| # | 风险 | 概率 | 影响 | 缓解措施 |
|---|------|------|------|----------|
| R1 | Figma Plugin ui.html WS 连接不稳定 | Medium | High | 重连逻辑 + 心跳 + 手动重连按钮，在 Figma Desktop 充分测试 |
| R2 | 大文档序列化超时 | Medium | Medium | 深度限制(默认3)、字段白名单、chunking、可配置超时 |
| R3 | 字体加载失败 | Medium | Medium | 捕获错误返回可用字体列表，建议 fallback 字体 |
| R4 | Plugin 沙箱限制未知 API | Low | High | 所有需要的 API 已验证可用，边缘情况需早期测试 |
| R5 | MCP SDK 重大变更 | Low | Medium | 锁定版本，升级前测试 |
| R6 | 操作 DSL 解析器复杂度 | Medium | Medium | 保持语法简单（仅支持 7 种操作函数），不做通用 JS 解析器，严格白名单 |
| R7 | Relay 单点故障 | Low | High | Relay 无状态易重启，可加健康检查端点 |
| R8 | 多 AI 客户端并发写同一节点 | Low | Medium | Channel 隔离，并发写同节点为未定义行为，文档说明 |
| R9 | 导出图片内存溢出 | Low | Medium | 限制导出 scale，JPEG 用于截图(更小)，强制 MAX_TOTAL_SIZE=10MB |
| R10 | 插件构建工具链复杂 | Medium | Low | 用 esbuild(快速、配置少)，插件零 npm 依赖 |
| R11 | batch_design 回滚不完整 | Medium | Medium | Figma commitUndo() 粒度可能不匹配单次 batch；兜底：记录操作日志，最坏情况用户手动 undo |

## 评审结论

### Challenger 审查意见（由 team-lead 执行）

**P0 阻塞 - 无**
计划整体合理完整。

**P1 重要：**

1. **一键启动脚本**：计划中提到但没有详细设计。用户需要分别启动 Relay 和配置 MCP Server，体验不够好。建议 T22 中加入 `scripts/start.sh` 同时启动两者，或提供 `npx figma-pilot start` 命令。
   - **已采纳**：在项目结构中加入 `scripts/start.sh`

2. **进度追踪**：pencil.dev 的 batch_design 返回潜在问题列表。计划需要支持 PROGRESS 消息类型，批量操作时 AI 需要知道进度。
   - **已采纳**：在协议中增加 PROGRESS 类型消息，batch 操作中定期发送进度

3. **Figma Plugin 发布流程**：计划未提及如何将插件发布到 Figma Community 或指导用户本地安装。
   - **建议**：T22 中补充 README 的安装指南（本地开发 + Community 发布）

4. **DSL 安全性**：操作 DSL 解析器需要严格白名单，防止注入任意 JS 代码。
   - **已采纳**：DSL 解析器仅识别 I/U/R/M/D/C/IMG 七种函数调用，不执行任意代码

**P2 建议：**

1. SSE transport 支持：建议 MVP 仅支持 stdio，SSE 留到后续。
2. auth.ts（Relay 认证）：对于本地开发不必要，建议 P2。
3. get_guidelines / get_style_guide 工具：pencil.dev 特有的设计规则和灵感系统，figma-pilot 可通过 MCP Prompts 部分替代，后续按需扩展。
4. 考虑未来支持 `figma.commitUndo()` 让批量操作可撤销。

### 最终结论

计划通过评审，可以开始实现。建议从 **T1 → T2 → T3+T5 并行 → T4 → T7 → T9 → T10 → T12** 关键路径开始。
