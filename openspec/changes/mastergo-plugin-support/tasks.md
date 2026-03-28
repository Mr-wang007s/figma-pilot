# MasterGo Plugin Support — Tasks

## Phase 1: 项目结构 + 构建配置

### 1. 创建 mastergo-plugin 项目骨架

- [x] 1.1 新增 `apps/mastergo-plugin/manifest.json`：MasterGo 格式——name("design-pilot")、id(0)、api("1.0.0")、main("code.js")、ui("ui.html")、menu([{ name: "Open Design Pilot", command: "open" }])、permissions(["currentuser"])
- [x] 1.2 新增 `apps/mastergo-plugin/package.json`：包名 `@vibe-design/mastergo-plugin`，devDependencies 包含 `@mastergo/plugin-typings`，其余依赖与 figma-plugin 保持一致（react、react-dom、lucide-react、vite、esbuild、tailwindcss 等），scripts 包含 dev/build/build:ui/build:code/typecheck/clean
- [x] 1.3 新增 `apps/mastergo-plugin/tsconfig.json`：types 引用 `@mastergo/plugin-typings`，配置与 figma-plugin 一致
- [x] 1.4 更新根目录 `package.json`：新增 `"build:mastergo-plugin": "turbo build --filter=@vibe-design/mastergo-plugin"` 脚本
- [x] 1.5 `npm install` 安装新 workspace 依赖

### 2. 构建配置

- [x] 2.1 新增 `apps/mastergo-plugin/vite.config.ts`：root 指向 `../figma-plugin`（共享 ui-src），outDir 输出到 mastergo-plugin/dist，使用 vite-plugin-singlefile 打包为单 HTML，复制 figma-plugin 的 Vite 插件配置
- [x] 2.2 新增 `apps/mastergo-plugin/scripts/build-code.js`：esbuild 配置——入口 `src/code.ts`，bundle 为单文件，输出 `dist/code.js`，参考 figma-plugin 的 build-code.js
- [x] 2.3 验证构建骨架：`npm run build:ui` 和 `npm run build:code` 分别通过（code.ts 先写一个最简版本）

---

## Phase 2: Code 层移植（mg.* API）

### 3. 入口文件

- [x] 3.1 新增 `apps/mastergo-plugin/src/code.ts`：从 figma-plugin/src/code.ts 移植，替换：`figma.editorType` → `'mastergo'`，`figma.showUI(__html__, opts)` → `mg.showUI(__html__, opts)`，`figma.ui.onmessage` → `mg.ui.onmessage`，`figma.ui.postMessage()` → `mg.ui.postMessage()`，`figma.ui.resize()` → `mg.ui.resize()`，`figma.currentUser` → `mg.currentUser`，`figma.root` → `mg.document`，`figma.currentPage` → 确认 MasterGo 的页面访问方式后替换

### 4. Utils 移植

- [x] 4.1 复制 `utils/color.ts`：纯函数，无需修改
- [x] 4.2 复制 `utils/dsl-parser.ts`：纯函数，无需修改
- [x] 4.3 移植 `utils/serializer.ts`：`figma.mixed` → `mg.mixed`（5 处）
- [x] 4.4 移植 `utils/traversal.ts`：检查并替换所有 `figma.*` 引用

### 5. Node 创建器移植

- [x] 5.1 移植 `handlers/nodes/base.ts`：检查是否有 `figma.*` 引用（当前无直接引用，类型注解可能需要适配 MasterGo 类型）
- [x] 5.2 移植 `handlers/nodes/shapes.ts`：`figma.createRectangle()` → `mg.createRectangle()`，`figma.createEllipse()` → `mg.createEllipse()`，`figma.createPolygon()` → `mg.createPolygon()`，`figma.createStar()` → `mg.createStar()`，`figma.createLine()` → `mg.createLine()`，`figma.createVector()` → `mg.createPen()`（6 处）
- [x] 5.3 移植 `handlers/nodes/frame.ts`：`figma.createFrame()` → `mg.createFrame()`，`figma.createComponent()` → `mg.createComponent()`（2 处）
- [x] 5.4 移植 `handlers/nodes/text.ts`：`figma.createText()` → `mg.createText()`，`figma.loadFontAsync()` → `mg.loadFontAsync()`，`figma.mixed` → `mg.mixed`（共 13 处）
- [x] 5.5 复制 `handlers/nodes/index.ts`：导出逻辑不变

### 6. Handler 移植

- [x] 6.1 复制 `handlers/index.ts`：命令注册中心，无平台依赖
- [x] 6.2 移植 `handlers/batch-design.ts`：`figma.currentPage` → MasterGo 页面访问，`figma.getNodeByIdAsync()` → `mg.getNodeById()`（移除 await），`figma.createXxx()` → `mg.createXxx()`，`figma.loadFontAsync()` → `mg.loadFontAsync()`（共 22 处）
- [x] 6.3 移植 `handlers/batch-get.ts`：`figma.currentPage` → MasterGo 页面，`figma.getNodeByIdAsync()` → `mg.getNodeById()`（共 3 处）
- [x] 6.4 移植 `handlers/editor-state.ts`：`figma.editorType` → `'mastergo'`，`figma.root` → `mg.document`，`figma.currentPage` → MasterGo 页面，`figma.currentUser` → `mg.currentUser`（共 8 处）
- [x] 6.5 移植 `handlers/screenshot.ts`：`figma.currentPage` 及节点访问替换（共 2 处）
- [x] 6.6 移植 `handlers/viewport.ts`：`figma.viewport` → `mg.viewport`（共 6 处）
- [x] 6.7 移植 `handlers/layout.ts`：`figma.getNodeByIdAsync()` → `mg.getNodeById()`，`figma.currentPage` 替换（共 3 处）
- [x] 6.8 移植 `handlers/styles.ts`：`figma.getLocalPaintStyles()` 等 → 确认 MasterGo 对应 API 后替换（共 5 处）
- [x] 6.9 移植 `handlers/canvas.ts`：`figma.currentPage` 替换（共 2 处）
- [x] 6.10 移植 `handlers/properties.ts`：`figma.getNodeByIdAsync()` → `mg.getNodeById()`，`figma.mixed` → `mg.mixed`（共 13 处）
- [x] 6.11 移植 `handlers/variables.ts`：`figma.variables.*` → 确认 MasterGo 是否支持 Variables API，不支持则返回 graceful error（共 9 处）
- [x] 6.12 移植 `handlers/export.ts`：`figma.getNodeByIdAsync()` 和 `exportAsync()` → 确认 MasterGo 导出 API 后替换（共 2 处）

---

## Phase 3: UI 兼容 + 集成验证

### 7. postMessage 兼容

- [x] 7.1 修改 `apps/figma-plugin/ui-src/message-bridge.ts`：在 `window.onmessage` 中兼容两种 postMessage 格式——优先取 `event.data.pluginMessage`（Figma），fallback 到 `event.data`（MasterGo）
- [x] 7.2 检查 `ui-src/` 中其他使用 `parent.postMessage` 的地方，确认 MasterGo 兼容性（MasterGo 用 `parent.postMessage(data, '*')` 不需要 `pluginMessage` 包装）

### 8. 构建验证

- [x] 8.1 `turbo build --filter=@vibe-design/mastergo-plugin` 构建通过
- [x] 8.2 `turbo typecheck --filter=@vibe-design/mastergo-plugin` 零类型错误
- [x] 8.3 `turbo build` 全量构建通过（确认 figma-plugin 不受影响）
- [x] 8.4 检查 mastergo-plugin/dist/ 产物：code.js + ui.html 存在且合理

### 9. MasterGo 客户端测试

- [ ] 9.1 在 MasterGo 客户端开发者模式加载插件
- [ ] 9.2 验证 UI 正常显示，WebSocket 连接成功
- [ ] 9.3 验证基础节点操作（创建 Frame、Rectangle、Text）
- [ ] 9.4 验证编辑器状态获取（GET_EDITOR_STATE）
- [ ] 9.5 验证截图功能（GET_SCREENSHOT）
- [ ] 9.6 处理测试中发现的平台差异，逐个修复
