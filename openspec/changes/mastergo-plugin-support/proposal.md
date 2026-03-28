# Proposal: MasterGo Plugin Support

## Why

当前 Vibe Design 仅支持 Figma 插件，但项目描述已明确提出"supports Figma, MasterGo, Pixso and more"的愿景。MasterGo 是国内主流的设计工具之一，拥有大量设计师用户。

MasterGo 的插件 API 与 Figma 高度相似（同样的沙盒 + iframe 双线程模型、几乎相同的节点创建/操作 API），这意味着我们可以用较低成本实现多平台支持。

核心动机：
- **扩大用户覆盖面**：覆盖 MasterGo 用户群体，不再局限于 Figma 生态
- **低成本高回报**：两者 API 相似度 >90%，code 层可快速移植
- **清晰简单**：figma-plugin 和 mastergo-plugin 各自独立，不搞抽象层，代码直观易维护

## What Changes

### 1. 新增 `apps/mastergo-plugin` 应用

创建独立的 MasterGo 插件应用，code 层（沙盒代码）完全独立，直接使用 `mg.*` API：

```
apps/mastergo-plugin/
├── manifest.json              # MasterGo 格式
├── package.json               # @mastergo/plugin-typings
├── tsconfig.json
├── vite.config.ts             # 共享 ui-src 构建
├── scripts/build-code.js      # esbuild 打包 code.ts
└── src/                       # 独立的沙盒代码（mg.* API）
    ├── code.ts                # 入口：mg.showUI / mg.ui.onmessage
    ├── handlers/              # 从 figma-plugin 移植，figma.* → mg.*
    │   ├── index.ts
    │   ├── batch-design.ts
    │   ├── batch-get.ts
    │   ├── editor-state.ts
    │   ├── screenshot.ts
    │   ├── viewport.ts
    │   ├── layout.ts
    │   ├── styles.ts
    │   ├── canvas.ts
    │   ├── properties.ts
    │   ├── variables.ts
    │   ├── export.ts
    │   └── nodes/
    │       ├── index.ts
    │       ├── base.ts
    │       ├── frame.ts
    │       ├── shapes.ts
    │       └── text.ts
    └── utils/
        ├── serializer.ts      # figma.mixed → mg.mixed
        ├── color.ts           # 纯函数，直接复制
        ├── dsl-parser.ts      # 纯函数，直接复制
        └── traversal.ts
```

### 2. 共享 UI 模块

UI 层（`ui-src/`）完全平台无关——React 组件通过 `postMessage` 与沙盒通信，不关心底层是 Figma 还是 MasterGo。`mastergo-plugin` 的 Vite 构建直接引用 `figma-plugin/ui-src/` 作为源码目录。

### 3. 构建系统扩展

- 根目录 `package.json` 新增 `build:mastergo-plugin` 脚本
- Turborepo 自动识别新的 workspace

### 4. figma-plugin 不做改动

现有 figma-plugin 代码零修改。不引入任何抽象层、不重构 handler。

## Capabilities

### New Capabilities

- `mastergo-plugin`: 完整的 MasterGo 插件应用，code 层直接使用 `mg.*` API，支持所有已有设计操作

### Modified Capabilities

无。figma-plugin 不做任何修改。

### Preserved Capabilities

- `figma-plugin`: 完全不动
- `plugin-ui`: React UI 层完全不变（共享给两个插件）
- `mcp-server`: 完全不变
- `server`: 完全不变
- `ws-relay`: 完全不变
- `agent-chat`: 完全不变

## Impact

- **新增 npm 依赖**: `@mastergo/plugin-typings`（MasterGo 插件类型定义）
- **新增应用**: `apps/mastergo-plugin`（独立的 code 层 ~20 个文件，从 figma-plugin 移植）
- **figma-plugin 改动**: 无
- **packages/shared 改动**: 无
- **构建系统**: `package.json` 少量配置变更
- **向后兼容**: 100%，figma-plugin 零改动
