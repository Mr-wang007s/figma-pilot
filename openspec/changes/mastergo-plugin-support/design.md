# MasterGo Plugin Support — Design

## Context

Vibe Design 是一个 AI 驱动的设计自动化工具。项目为 Turborepo monorepo 结构：

- `packages/shared` — 通信协议、类型定义（平台无关）
- `packages/mcp-server` — MCP Server + 16 个工具定义（平台无关）
- `apps/server` — NestJS 后端服务 + Agent 模块（平台无关）
- `apps/figma-plugin` — Figma 插件
  - `src/` — 沙盒代码（code.ts + 11 个 handlers + utils），直接调用 `figma.*` API
  - `ui-src/` — React UI（平台无关，通过 postMessage 与沙盒通信）

**本次变更**: 新增 `apps/mastergo-plugin`，code 层独立（直接用 `mg.*` API），UI 层共享 `figma-plugin/ui-src/`。

## Goals / Non-Goals

**Goals:**
- 新增完整的 MasterGo 插件，支持所有已有命令
- code 层各自独立，代码直观清晰
- UI 层共享，避免重复维护
- figma-plugin 零改动

**Non-Goals:**
- 引入平台抽象层或适配器模式
- MasterGo 特有功能开发（V1 仅实现与 Figma 对等的功能）
- 统一插件发布流程
- 修改 figma-plugin 任何代码

## Decisions

### Decision 1: code 层独立，不搞抽象

**Choice**: `apps/mastergo-plugin/src/` 拥有完整独立的 code 层代码，从 figma-plugin 移植后将 `figma.*` 改为 `mg.*`。

```
apps/figma-plugin/src/     →  直接用 figma.* API
apps/mastergo-plugin/src/  →  直接用 mg.* API
```

**Rationale**:
- 清晰简单——打开任何一个文件，直接看到平台 API 调用，不需要理解抽象层
- AI 时代代码生成成本低，两份代码维护不再是负担
- 两个平台 API 有微妙差异（createVector vs createPen、async vs sync getNodeById），独立代码处理差异最自然
- figma-plugin 零风险——不改一行代码，不可能引入 regression

**Alternatives considered**:
- DesignPlatformAPI 抽象层: 增加理解成本，接口设计本身也需要维护，过度工程化
- 运行时平台检测: 两个平台代码混在一起，更难理解

### Decision 2: UI 层共享

**Choice**: `mastergo-plugin` 的 Vite 构建直接引用 `figma-plugin/ui-src/` 作为源码目录，构建出独立的 `ui.html`。

```
apps/figma-plugin/ui-src/    ← 单一源头
     ├── App.tsx
     ├── components/
     ├── hooks/
     ├── ...
     │
     ├── figma-plugin/vite.config.ts  → 构建到 figma-plugin/dist/ui.html
     └── mastergo-plugin/vite.config.ts → 构建到 mastergo-plugin/dist/ui.html
```

**Rationale**:
- UI 层 100% 平台无关——React 组件只通过 `window.parent.postMessage()` 和 `window.onmessage` 通信
- postMessage 协议两个平台完全一致（Figma: `pluginMessage` wrapper，MasterGo: 直接 data）
- 修改 UI 后两个平台自动生效
- 零代码复制

**MasterGo postMessage 差异处理**:

Figma 的 postMessage 有 `pluginMessage` 包装：
```javascript
// Figma: ui → code
parent.postMessage({ pluginMessage: data }, '*')
// Figma: code → ui
event.data.pluginMessage
```

MasterGo 的 postMessage 是直接传递：
```javascript
// MasterGo: ui → code
parent.postMessage(data, '*')
// MasterGo: code → ui
event.data  // 直接就是 data，无 pluginMessage 包装
```

解决方案：在 `ui-src/message-bridge.ts` 中做一个小的兼容处理——检测 `event.data.pluginMessage` 是否存在，如果存在则取 `pluginMessage`，否则直接取 `event.data`。这是 UI 层唯一需要的平台感知代码。

### Decision 3: MasterGo Manifest 格式

**Choice**: 遵循 MasterGo 规范，独立 manifest。

```json
{
  "name": "design-pilot",
  "id": 0,
  "api": "1.0.0",
  "main": "code.js",
  "ui": "ui.html",
  "menu": [
    { "name": "Open Design Pilot", "command": "open" }
  ],
  "permissions": ["currentuser"]
}
```

**与 Figma manifest 的关键差异:**

| Field | Figma | MasterGo |
|-------|-------|----------|
| `id` | String `"1614258863356630039"` | Number `0` (开发时) |
| `editorType` | `["figma", "figjam", ...]` | 不存在 |
| `networkAccess` | 域名白名单 | 不存在 |
| `menu` | 不存在 | `[{ name, command }]` |

### Decision 4: API 差异处理策略

两个平台 API 90% 相同，但有几个关键差异，在 mastergo-plugin 的 code 层直接处理：

| 差异点 | Figma | MasterGo | 处理方式 |
|--------|-------|----------|---------|
| 创建向量 | `figma.createVector()` | `mg.createPen()` | 直接改方法名 |
| 获取节点 | `figma.getNodeByIdAsync(id)` (async) | `mg.getNodeById(id)` (sync) | 改为同步调用，移除 await |
| 文档根 | `figma.root` | `mg.document` | 直接替换 |
| 当前页面 | `figma.currentPage` | `mg.document` 子属性 | 确认后直接替换 |
| mixed 值 | `figma.mixed` | `mg.mixed` | 直接替换 |
| 编辑器类型 | `figma.editorType` | 无 | 写死 `'mastergo'` |
| Variables API | `figma.variables.*` | 可能不支持 | handler 中做 try-catch fallback |
| 导出 | `node.exportAsync()` | 待确认 | 根据实际 API 调整 |

### Decision 5: 纯函数工具直接复制

`utils/color.ts`、`utils/dsl-parser.ts` 是纯函数，不依赖任何平台 API，直接复制到 mastergo-plugin。

`utils/serializer.ts` 和 `utils/traversal.ts` 引用了 `figma.mixed`，移植时改为 `mg.mixed`。

## Architecture

```
monorepo
├── packages/
│   ├── shared/              # 通信协议、类型（不变）
│   └── mcp-server/          # MCP 工具定义（不变）
│
├── apps/
│   ├── server/              # NestJS 后端（不变）
│   │
│   ├── figma-plugin/        # Figma 插件（不变）
│   │   ├── src/             # code 层: figma.* API
│   │   │   ├── code.ts
│   │   │   ├── handlers/
│   │   │   └── utils/
│   │   ├── ui-src/          # UI 层: React（共享源头）
│   │   │   ├── App.tsx
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   └── ...
│   │   ├── manifest.json
│   │   └── vite.config.ts
│   │
│   ├── mastergo-plugin/     # MasterGo 插件（新增）
│   │   ├── src/             # code 层: mg.* API（独立）
│   │   │   ├── code.ts
│   │   │   ├── handlers/    # 从 figma-plugin 移植
│   │   │   └── utils/       # 从 figma-plugin 移植
│   │   ├── manifest.json    # MasterGo 格式
│   │   ├── vite.config.ts   # 引用 figma-plugin/ui-src
│   │   └── scripts/
│   │       └── build-code.js
│   │
│   └── website/             # 官网（不变）
```

## Data Flow

两个插件的通信链路完全一致，只是沙盒代码调用的平台 API 不同：

```
┌──────────────────────────────────────────────────────────┐
│              完全相同的通信链路                              │
│                                                          │
│  ui-src (React)                                         │
│    ├── ws-manager.ts  ←→  WebSocket  ←→  Server Relay   │
│    ├── agent-manager.ts  ←→  HTTP SSE  ←→  Server Agent │
│    └── message-bridge.ts  ←→  postMessage  ←→  code.ts  │
│                                                          │
└──────────────────────────────────────────────────────────┘

┌─────────────────────┐    ┌─────────────────────┐
│  figma-plugin/src/  │    │  mastergo-plugin/src/│
│                     │    │                      │
│  code.ts            │    │  code.ts             │
│  figma.showUI()     │    │  mg.showUI()         │
│  figma.ui.onmessage │    │  mg.ui.onmessage     │
│                     │    │                      │
│  handlers/          │    │  handlers/           │
│  figma.createFrame()│    │  mg.createFrame()    │
│  figma.currentPage  │    │  mg.document         │
│  figma.loadFontAsync│    │  mg.loadFontAsync()  │
└─────────────────────┘    └─────────────────────┘
```

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| MasterGo API 有未发现的差异 | Medium | Medium | 渐进实现，逐个 handler 验证 |
| 两份 code 层代码 diverge | Low | Low | AI 辅助同步；两个平台的 API 变化频率低 |
| MasterGo 不支持某些 Figma 功能（Variables 等） | Medium | Low | handler 中做 try-catch，不支持的功能返回合理的错误信息 |
| postMessage 协议差异 | Low | Low | message-bridge.ts 中做一次兼容处理 |
| MasterGo `exportAsync` 签名不同 | Medium | Medium | 根据实际 API 文档调整 export handler |
