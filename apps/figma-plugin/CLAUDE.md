# CLAUDE.md — `apps/figma-plugin`（@vibe-design/figma-plugin）

> **这是子包指南。** 项目整体架构、构建命令和 MCP 工具定义请参阅 [根目录 CLAUDE.md](../../CLAUDE.md)。

## 包概述

vibe-design 的 Figma 插件部分。运行在 Figma 编辑器内，承担两个职责：
1. **MCP 桥接**：通过 WebSocket 接收云服务的设计命令，调用 Figma API 执行，将结果返回。
2. **Chat Agent UI**：插件内的聊天界面，通过 SSE 流式与 AI 设计 Agent 交互。

支持 Figma、FigJam、Slides 和 Buzz 编辑器。

## 构建命令

```bash
# 完整构建（同步 changelog → 构建 UI → 构建沙箱代码）
npm run build -w apps/figma-plugin

# 仅构建 UI（Vite → dist/ui.html）
npm run build:ui -w apps/figma-plugin

# 仅构建沙箱代码（esbuild → dist/code.js）
npm run build:code -w apps/figma-plugin

# 开发模式（UI + 沙箱代码，热重载）
npm run dev -w apps/figma-plugin

# 类型检查
npm run typecheck -w apps/figma-plugin

# 同步 CHANGELOG.md → ui-src/changelog.ts
npm run sync:changelog -w apps/figma-plugin
```

**在 Figma 中加载**：通过 Plugins > Development > Import plugin from manifest 导入 `dist/manifest.json`。

## 双构建架构

Figma 的两个隔离环境需要两条独立的构建管线：

### 1. 沙箱代码（`src/` → `dist/code.js`）
- **构建工具**：esbuild（`scripts/build-code.js`）
- **格式**：IIFE 包，target `es2017`，platform `browser`
- **入口**：`src/code.ts`
- **TypeScript**：`tsconfig.json`（types 仅 `@figma/plugin-typings`，无 DOM）
- **运行时限制**：
  - **无 DOM** — `document`、`window`、`fetch`、`WebSocket` 均不可用
  - **无网络** — 无法发起 HTTP 请求或打开 socket
  - **无 `crypto.randomUUID()`** — 需手动生成 UUID
  - **仅 Figma API** — 通过全局 `figma` 对象访问
  - **通信方式**：仅通过 `figma.ui.postMessage()` / `figma.ui.onmessage`

### 2. UI 代码（`ui-src/` + `index.html` → `dist/ui.html`）
- **构建工具**：Vite + React + `vite-plugin-singlefile`
- **输出**：单 HTML 文件，所有 JS/CSS 内联（Figma 要求）
- **入口**：`ui-src/main.tsx`（React）+ `ui-src/main.ts`（遗留 vanilla JS）
- **运行环境**：Figma iframe — 拥有 DOM、fetch、WebSocket
- **构建时定义**：`__DEV_MODE__`（boolean）、`__APP_VERSION__`（string）
- **路径别名**：`@ui` → `./ui-src`

输出目录结构：
```
dist/
  manifest.json    # 从根目录复制
  code.js          # 沙箱代码（esbuild）
  ui.html          # UI（Vite，单文件）
```

## 通信流程

```
Figma API ← code.ts ←postMessage→ ui.html ←WebSocket→ 云服务
                                   ui.html ←SSE/fetch→ Agent API
```

### postMessage 协议（code.ts ↔ ui.html）

**UI → 沙箱**（`parent.postMessage({ pluginMessage: {...} }, '*')`）：

| `type` | 用途 |
|--------|------|
| `ws-message` | 将 WebSocket 收到的 COMMAND 转发给 handler |
| `get-editor-info` | 请求编辑器类型/文件名/页面信息 |
| `get-user-id` | 请求 Figma 用户 ID（用于 Token 生成） |
| `heartbeat-ping` | 检查沙箱是否存活 |

**沙箱 → UI**（`figma.ui.postMessage({...})`）：

| `type` | 用途 |
|--------|------|
| `ws-send` | 将 RESPONSE 通过 WebSocket 发回服务端 |
| `log` | 转发日志消息 |
| `editor-info` | 响应编辑器类型/文件名/页面信息 |
| `user-id` | 响应当前用户 ID |
| `heartbeat-pong` | 沙箱存活确认 |

## 文件组织

### `src/` — 沙箱代码（Figma API）

```
src/
  code.ts                          # 入口：初始化、消息路由、UI 尺寸
  handlers/
    index.ts                       # Handler 注册表（Map<string, Handler>）
    editor-state.ts                # GET_EDITOR_STATE
    viewport.ts                    # SET_VIEWPORT
    batch-get.ts                   # BATCH_GET（按 ID 或模式读取节点）
    batch-design.ts                # BATCH_DESIGN（基于 DSL 的创建/更新/删除）
    screenshot.ts                  # GET_SCREENSHOT（导出节点为 PNG base64）
    export.ts                      # EXPORT_NODES（PNG/SVG/PDF）
    layout.ts                      # SNAPSHOT_LAYOUT（布局树 + 问题检测）
    styles.ts                      # GET_LOCAL_STYLES、GET_LOCAL_COMPONENTS
    variables.ts                   # GET_VARIABLES、SET_VARIABLES
    canvas.ts                      # FIND_EMPTY_SPACE_ON_CANVAS
    properties.ts                  # SEARCH_ALL_UNIQUE_PROPERTIES、REPLACE_ALL_MATCHING_PROPERTIES
    nodes/
      index.ts                     # 节点工厂：createNode()、applyPropsToNode()
      base.ts                      # applyBaseProps() — 所有通用属性
      text.ts                      # createTextNode()、applyTextProps() — 字体加载
      frame.ts                     # createFrameNode()、createComponentNode()
      shapes.ts                    # Rectangle、Ellipse、Polygon、Star、Line、Vector
  utils/
    dsl-parser.ts                  # 批量设计 DSL 解析器（I/U/R/M/D/C/IMG）
    serializer.ts                  # serializeNode() — 按深度控制的节点序列化
    traversal.ts                   # traverseTree()、findMatchingNodes()
    color.ts                       # hexToRgb()、rgbToHex()、colorsEqual()
```

### `ui-src/` — UI 代码（React + Vanilla JS）

```
ui-src/
  main.tsx                         # React 入口
  main.ts                          # 遗留 vanilla JS 入口（仍加载）
  App.tsx                          # 根组件：TabBar + ChatPanel | McpPanel
  config.ts                        # ENV_CONFIG（本地/生产环境）、常量
  state.ts                         # 遗留全局可变状态
  ws-manager.ts                    # 遗留 WebSocket 连接/断开/重连
  token-manager.ts                 # 遗留 Token 获取/恢复/生成
  message-bridge.ts                # 遗留 postMessage 桥接（code.ts ↔ WS）
  ui-renderer.ts                   # 遗留 DOM 操作
  agent-manager.ts                 # Agent 聊天 SSE 流客户端
  changelog.ts                     # 由 CHANGELOG.md 自动生成
  hooks/
    use-plugin-store.ts            # React 状态管理（reducer + WebSocket + Token）
    use-chat.ts                    # React 聊天状态（消息、流式）
  components/
    TabBar.tsx                     # Chat | MCP 标签切换
    ChatPanel.tsx                  # 聊天界面（消息 + 输入）
    McpPanel.tsx                   # MCP 连接/配置面板
    ConnectionCard.tsx             # 状态显示 + 连接按钮
    McpConfigCard.tsx              # MCP URL 显示 + 复制
    ActivityLog.tsx                # WebSocket 活动日志
    ChatInput.tsx                  # 消息输入 + 模型选择器
    ChatMessage.tsx                # 聊天消息气泡（Markdown）
    ToolCallCard.tsx               # 工具调用显示
    ScreenshotCard.tsx             # 截图 + 布局分析
    WelcomeScreen.tsx              # 空状态
    SettingsModal.tsx              # 模型/配置设置
    DevToolbar.tsx                 # 开发模式：自定义 URL 输入
    AmbientGlow.tsx                # 装饰性光效
    StatusChip.tsx                 # 连接状态指示器
    DesignPilotLogo.tsx            # Logo 组件
    MarkdownRenderer.tsx           # Markdown 渲染（react-markdown）
    ModelSelector.tsx              # AI 模型下拉选择
    ThinkingBlock.tsx              # "AI 正在思考" 显示
  styles/
    index.css                      # Tailwind + 自定义滚动条 + 日志颜色
```

## 关键模式

### Handler 注册模式

每个 handler 文件导出 `registerXxxHandlers()` 函数，内部调用 `registerHandler(commandName, asyncFn)`。所有注册在 `handlers/index.ts` 模块加载时完成。

```typescript
// 新增 handler 示例
import { registerHandler } from './index.js';

export function registerMyHandlers(): void {
  registerHandler('MY_COMMAND', async (params) => {
    const { nodeId } = params as { nodeId: string };
    const node = await figma.getNodeByIdAsync(nodeId) as SceneNode;
    if (!node) throw Object.assign(new Error(`Node not found: ${nodeId}`), { code: 'NOT_FOUND' });
    return { success: true, data: { ... } };
  });
}
```

**错误约定**：使用 `Object.assign(new Error(msg), { code })` — 错误码：`NOT_FOUND`、`INVALID_PARAMS`、`PARSE_ERROR`、`FIGMA_ERROR`、`INTERNAL_ERROR`、`EXPORT_TOO_LARGE`。

### 节点创建模式

统一通过 `src/handlers/nodes/index.ts`：
1. `figma.createXxx()` 创建节点
2. `applyBaseProps()` — 位置、大小、填充、描边、布局
3. 文本节点：必须先加载字体，再设置内容
4. `applyLayoutSizing()` 必须在 `appendChild()` **之后**（Figma Auto Layout 要求）

**字体加载是强制的**，设置任何文本属性前必须加载。回退字体：`Inter Regular`。

### 文本属性应用顺序
1. 字体（fontFamily、fontStyle、fontWeight）— 必须先加载
2. 内容（characters）
3. 文本样式（fontSize、textAlign、lineHeight）
4. 视觉效果（fills）

### DSL 解析器（`BATCH_DESIGN`）

```
binding=I(parent, {type: FRAME, name: "Card", width: 300, fill: "#FFFFFF"})
U(binding, {opacity: 0.5})
D(nodeId)
copy=C(source, parent, {name: "Copy"})
M(nodeId, newParent, 0)
```

操作：`I`(nsert 插入)、`U`(pdate 更新)、`R`(eplace 替换)、`M`(ove 移动)、`D`(elete 删除)、`C`(opy 复制)、`IMG`

关键行为：
- 每批最多 25 个操作，失败时回滚
- 绑定（`name=I(...)`）可在后续操作中引用
- `body` 和 `document` 是预定义绑定 → `figma.currentPage`
- 类 JS 对象语法，键名不加引号
- `fill: "#FF0000"` 简写 → Figma `fills` 数组

### 双状态管理（遗留 + React）

- **遗留系统**（`state.ts` + `ui-renderer.ts`）：全局可变对象 + DOM 操作。被 `main.ts`、`ws-manager.ts`、`token-manager.ts`、`message-bridge.ts` 使用。
- **React 系统**（`use-plugin-store.ts`）：`useReducer` + refs。被 `App.tsx` 及所有 React 组件使用。**这是当前主要系统。**

### Token 管理

生命周期（`use-plugin-store.ts`）：
1. 从 `localStorage`（`vibe-design-token-<env>`）恢复 → 向服务端验证
2. 若服务端丢失 Token → 重新注册
3. 若 localStorage 为空 → 按 Figma `userId` 查找
4. 若无 Token → 通过 `POST /api/token` 生成

获取 `userId` 需通过沙箱 postMessage（3 次重试：2s、3s、5s）。

### 环境配置（`config.ts`）

- **production**：`https://vibe-design.up.railway.app`
- **local**：`http://localhost:3000`
- **custom**：用户自定义 URL（仅开发模式，持久化在 localStorage）

开发模式在 `__DEV_MODE__` 为 true 时启用（Vite watch 模式）。

## 样式

- **Tailwind CSS 3**，仅暗色模式（`class="dark"`）
- 颜色 token：`surface-{0-4}`、`accent`、`signal-{on,off,warn}`
- 字体：Outfit（Google Fonts）、JetBrains Mono（等宽）
- 动画：`glow-breathe`、`glow-pulse`、`dot-blink`、`slide-up`
- 插件：`tailwindcss-animate`，工具：`tailwind-merge`（条件类名合并）

## 新增功能

### 新增命令 Handler
1. 创建 `src/handlers/my-feature.ts`
2. 导出 `registerMyFeatureHandlers()`，内部使用 `registerHandler()`
3. 在 `src/handlers/index.ts` 中导入并调用注册函数
4. MCP 工具定义在 `packages/mcp-server` 中

### 新增 UI 组件
1. 创建 `ui-src/components/MyComponent.tsx`
2. 使用 Tailwind + 自定义主题 token
3. 在 `ChatPanel.tsx` 或 `McpPanel.tsx` 中导入
4. 状态通过父组件的 `usePluginStore()` 获取

### 新增节点类型
1. 在 `src/handlers/nodes/shapes.ts` 中添加创建函数
2. 从 `src/handlers/nodes/index.ts` 导出
3. 在 `createNode()` switch 中添加 case

## Manifest 配置

- `id`：`1614258863356630039`（不要修改）
- `main`：`code.js`，`ui`：`ui.html`
- `permissions`：`["currentuser"]`
- `documentAccess`：`dynamic-page`
- `networkAccess.allowedDomains`：生产 URL（HTTPS + WSS）
- `networkAccess.devAllowedDomains`：新增 localhost + Railway 通配 URL

## 重要约束

- **单文件 UI**：Vite 必须将所有内容内联。不能代码分割，不能外部资源。
- **运行时无 `node_modules`**：所有内容均已打包。沙箱代码为 IIFE 格式。
- **网络白名单**：仅 `manifest.json` 中列出的域名可访问。新增外部服务需更新 manifest。
- **沙箱 API 均为异步**：`figma.getNodeByIdAsync()`、`figma.loadFontAsync()`、`exportAsync()`
- **`figma.mixed`**：当子节点属性不同时，许多属性返回 `figma.mixed`，必须检查。
- **剪贴板**：`navigator.clipboard` 被 Figma iframe CSP 阻止，使用 `textarea + execCommand('copy')` 降级方案。
