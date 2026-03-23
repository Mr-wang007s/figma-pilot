---
name: architecture-optimization
overview: 审查并优化 vibe-design (figma-pilot) 项目架构：清理遗留代码、消除重复、改进 monorepo 结构、优化 plugin 与 shared 包的关系、完善构建系统。
todos:
  - id: cleanup-legacy
    content: 删除整个 src/ 遗留目录和根目录 tsup.config.ts，使用 [subagent:code-explorer] 最终确认无外部引用后执行清理
    status: pending
  - id: enum-to-const
    content: 将 packages/shared/src/types.ts 中 CommandType 和 FigmaNodeType 从 enum 改为 as const 对象+推导类型，使用 [subagent:code-explorer] 搜索并修复所有消费方
    status: pending
    dependencies:
      - cleanup-legacy
  - id: tool-presets-refactor
    content: 重构 mcp-server/tool-presets.ts 移除 fs/os 依赖，新增 applyToolOverrides 辅助函数，将 getLocalTools 文件保存逻辑迁移到 apps/local/src/tool-overrides.ts
    status: pending
    dependencies:
      - enum-to-const
  - id: plugin-shared-dep
    content: 在 plugin 添加 @vibe-design/shared 依赖，替换 ui-src 中硬编码的 DEFAULT_CHANNEL_ID、RECONNECT_DELAYS 等常量为 shared 包导入
    status: pending
    dependencies:
      - enum-to-const
  - id: plugin-ui-modularize
    content: 将 plugin/ui-src/main.ts 拆分为 config、state、ws-manager、token-manager、ui-renderer、message-bridge 六个模块
    status: pending
    dependencies:
      - plugin-shared-dep
  - id: build-verify
    content: 删除 plugin/scripts/build.js 遗留脚本，运行 turbo build 和 turbo typecheck 验证全量构建通过，使用 [skill:openspec-propose] 记录变更提案
    status: pending
    dependencies:
      - plugin-ui-modularize
      - tool-presets-refactor
---

## 用户需求

对 vibe-design 项目的 plugin、mcp-server 及整体架构进行代码审查与优化。

## 产品概述

vibe-design 是一个通过 MCP 协议让 AI 代理程序化操作 Figma 设计文件的工具，支持本地模式（stdio + 内嵌 relay）和云端模式（NestJS + HTTP SSE）两种部署方式。项目已从单体结构迁移至 Turborepo monorepo，但迁移后遗留了大量未清理的旧代码和架构问题。

## 核心优化点

1. 清理整个 `src/` 遗留目录（约 4300+ 行、41+ 文件，100% 无引用）和根目录废弃的 `tsup.config.ts`
2. 将 shared 包中的 TypeScript enum 改为 const 对象映射（符合编码规范）
3. 将 mcp-server 的 tool-presets.ts 中文件系统操作下沉到 apps/local，解除 mcp-server 对 Node.js fs/os 的耦合
4. 让 plugin 的 ui-src 通过 Vite 构建引入 `@vibe-design/shared` 常量，消除手动复制的常量同步风险
5. 将 plugin/ui-src/main.ts（607 行单体文件）拆分为职责清晰的模块
6. 统一 plugin 构建脚本：清理遗留的 scripts/build.js

## 技术栈

- Monorepo: Turborepo + npm workspaces
- 语言: TypeScript（严格模式）
- 构建: tsup（packages）、Vite（plugin UI）、esbuild（plugin code.ts）
- 云端: NestJS + WebSocket Gateway
- 本地: Node.js stdio + WebSocket
- 协议: MCP SDK (@modelcontextprotocol/sdk)

## 实现方案

### 方案一：清理遗留代码

**策略**: 直接删除整个 `src/` 目录和根目录 `tsup.config.ts`。

**验证依据**:

- 全量搜索确认没有任何外部代码引用 `src/` 目录下的模块
- 所有 `apps/` 和 `packages/` 均使用 `@vibe-design/*` 包名引用
- 根 `package.json` 的 build 脚本是 `turbo build`，不再使用根 tsup.config.ts
- `src/shared/` 与 `packages/shared/src/` 逐字节 100% 相同（430 行），属于纯重复
- `src/server/` 逻辑已完整迁移到 `packages/mcp-server/` + `apps/local/`
- `src/relay/` 与 `packages/relay/src/` 几乎相同，仅 import 路径不同（旧版本）
- `src/plugin/` 是旧版 plugin，`packages/plugin/src/` 是更新版本（如 UI_SIZE 值已更新）

### 方案二：enum 改为 const 对象映射

**策略**: 将 `CommandType`（14 个值）和 `FigmaNodeType`（25 个值）从 `enum` 改为 `as const` 对象 + 同名推导类型。

**技术决策 — 为什么选择 `as const` 对象而非 union 字面量**:

1. 保持与 enum 完全相同的 `CommandType.BATCH_DESIGN` 属性访问方式，所有消费方零改动
2. 导出同名类型（`type CommandType = typeof CommandType[keyof typeof CommandType]`），类型注解处也无需改动
3. Tree-shakeable：enum 被 TS 编译为 IIFE，const 对象是普通对象字面量
4. 运行时零开销，反而减少编译产物体积

**影响分析**: `CommandType` 在以下位置被使用：

- `packages/shared/src/protocol.ts` — 类型注解（`command: CommandType`）
- `packages/mcp-server/src/command-sender.ts` — 接口参数类型
- `packages/mcp-server/src/tools/*.ts` — 工具定义中的 `command` 字段值
- `apps/cloud/src/bridge/bridge.service.ts` — `CommandType.EXPORT_NODES` 比较
- `apps/local/src/ws-transport.ts` — 类型注解

所有这些使用方式在改为 `as const` 对象 + 同名类型后均保持兼容，无需改动消费方代码。

### 方案三：tool-presets.ts 文件系统操作下沉

**策略**:

1. 从 `packages/mcp-server/src/tool-presets.ts` 中移除 `saveToTempFile` 函数及 `node:fs`、`node:os` 导入
2. 新增通用辅助函数 `applyToolOverrides(tools, overrides)` 用于替换指定工具的 `transformResult`
3. `getCloudTools()` 保留在 mcp-server 中（无 fs 依赖，逻辑自包含）
4. `getLocalTools()` 整体迁移到 `apps/local/src/tool-overrides.ts`，包含 `saveToTempFile` 和完整的文件保存逻辑
5. `apps/local/src/index.ts` 改为调用本地的 `getLocalTools()`

**收益**: mcp-server 成为纯粹的工具定义层，不含任何运行时 I/O 依赖，可安全用于任何环境。

### 方案四：plugin ui-src 引入 shared 常量

**策略**:

1. 在 `packages/plugin/package.json` 的 devDependencies 中添加 `@vibe-design/shared: "workspace:*"`
2. Vite 构建 ui-src 时会将 shared 包的代码内联打包（`vite-plugin-singlefile` + `inlineDynamicImports` 确保单文件输出）
3. 替换 `ui-src/main.ts` 中硬编码的常量：

- `DEFAULT_CHANNEL_ID = 'default'` -> `import { DEFAULT_CHANNEL_ID } from '@vibe-design/shared'`
- `RECONNECT_DELAYS = [1000, 2000, ...]` -> `import { RECONNECT_DELAYS } from '@vibe-design/shared'`
- `HEARTBEAT_INTERVAL`（当前为心跳 ping 间隔，值与 shared 一致）

**注意**: `src/code.ts`（沙盒代码）用 esbuild IIFE 构建，理论上也可以 import shared，但当前 code.ts 不使用任何 shared 常量，暂不修改，避免增加沙盒代码体积。

### 方案五：ui-src/main.ts 模块化拆分

**策略**: 按职责将 607 行单体文件拆分为 6 个模块 + 1 个入口：

| 模块 | 职责 | 估计行数 |
| --- | --- | --- |
| `config.ts` | ENV_CONFIG 环境配置定义、从 shared 导入常量 | ~40 |
| `state.ts` | 全局状态变量声明、状态重置函数 | ~30 |
| `ws-manager.ts` | WebSocket 连接/断开/重连/心跳/消息发送 | ~180 |
| `token-manager.ts` | Token 获取（POST /api/token）、验证、刷新、localStorage 持久化 | ~80 |
| `ui-renderer.ts` | DOM 操作：状态指示灯、日志面板、MCP 配置显示、环境切换器 | ~150 |
| `message-bridge.ts` | code.ts postMessage 桥接：ws-message 转发、heartbeat-ping/pong、editor-info | ~60 |
| `main.ts` | 入口：import 各模块、初始化顺序编排、detectDevMode、启动连接 | ~50 |


Vite 会自动处理模块依赖图，最终 bundle 成单文件，不影响 Figma 插件加载。

## 实现注意事项

### 性能

- enum 改 const 对象：运行时零开销，减少编译产物体积
- plugin ui-src 引入 shared 包：仅增加约 2-3KB bundle 体积（Vite tree-shaking 只保留使用的常量）
- 模块拆分不影响最终产物大小（Vite + inlineDynamicImports）

### 向后兼容

- `CommandType.BATCH_DESIGN` 属性访问方式完全保持不变
- 所有 `@vibe-design/shared` 的公开 API 导出保持稳定
- mcp-server 的 `getCloudTools()` 和 `createVibeDesignServer()` API 不变
- `getLocalTools()` 从 mcp-server 移到 apps/local，但 mcp-server 的 index.ts 导出不再包含此函数

### 风险控制

- 删除 `src/` 前通过 code-explorer 做最终引用检查
- enum 迁移前全量搜索使用点，确保同名类型模式兼容
- tool-presets 重构后验证 local 和 cloud 两条路径均正常工作
- 每个步骤完成后运行 `turbo build` + `turbo typecheck` 验证

## 架构设计

### 优化后的依赖关系

```mermaid
graph TD
    subgraph "packages/ 核心库"
        SHARED["@vibe-design/shared<br/>协议 + 类型 + 常量<br/>(无运行时依赖)"]
        RELAY["@vibe-design/relay<br/>WebSocket Relay"]
        MCP["@vibe-design/mcp-server<br/>MCP 工具定义引擎<br/>(纯定义，无 fs/os)"]
        PLUGIN["@vibe-design/plugin<br/>Figma 插件"]
    end

    subgraph "apps/ 应用层"
        LOCAL["apps/local<br/>本地模式<br/>(stdio + 内嵌 relay)<br/>含 tool-overrides"]
        CLOUD["apps/cloud<br/>云端模式<br/>(NestJS + HTTP SSE)"]
    end

    RELAY --> SHARED
    MCP --> SHARED
    PLUGIN -.->|"ui-src Vite 构建引入"| SHARED
    LOCAL --> SHARED
    LOCAL --> RELAY
    LOCAL --> MCP
    CLOUD --> SHARED
    CLOUD --> MCP
```

### 优化后的数据流

```mermaid
sequenceDiagram
    participant AI as AI Agent
    participant APP as apps/local 或 cloud
    participant MCP as mcp-server
    participant RELAY as Relay
    participant UI as Plugin UI (WebSocket)
    participant CODE as Plugin code.ts (Sandbox)

    AI->>APP: MCP 命令 (stdio/HTTP SSE)
    APP->>MCP: createVibeDesignServer()
    MCP->>APP: CommandSender.sendCommand()
    APP->>RELAY: WebSocket 消息
    RELAY->>UI: 转发命令
    UI->>CODE: postMessage
    CODE->>CODE: handleCommand()
    CODE->>UI: postMessage (响应)
    UI->>RELAY: WebSocket 响应
    RELAY->>APP: 转发响应
    APP->>AI: MCP 结果
```

## 目录结构

### 删除的文件/目录

```
src/                          # [DELETE] 整个遗留目录（41+ 文件，约4300行，无外部引用）
├── shared/                   #   与 packages/shared 100% 重复
├── relay/                    #   packages/relay 旧版本
├── server/                   #   旧版单体 MCP server
└── plugin/                   #   旧版 plugin
tsup.config.ts                # [DELETE] 构建旧 src/ 的废弃配置
```

### 修改和新增的文件

```
packages/shared/src/
└── types.ts                  # [MODIFY] enum CommandType/FigmaNodeType 改为 as const 对象 + 推导类型。保持同名导出，所有消费方访问方式不变。

packages/mcp-server/src/
├── tool-presets.ts            # [MODIFY] 移除 saveToTempFile、node:fs、node:os 依赖。getLocalTools() 替换为通用的 applyToolOverrides() 辅助函数。getCloudTools() 保留不变。
└── index.ts                  # [MODIFY] 更新导出：新增 applyToolOverrides、ToolOverride 类型，移除 getLocalTools

packages/plugin/
├── package.json               # [MODIFY] devDependencies 添加 "@vibe-design/shared": "workspace:*"
├── ui-src/
│   ├── main.ts                # [MODIFY] 拆分后仅保留入口逻辑（约50行）：导入各模块、detectDevMode、启动连接
│   ├── config.ts              # [NEW] 环境配置常量定义。包含 ENV_CONFIG 对象、EnvConfigItem 接口。从 @vibe-design/shared 导入 DEFAULT_CHANNEL_ID、RECONNECT_DELAYS、HEARTBEAT_INTERVAL 等常量。
│   ├── state.ts               # [NEW] 全局状态声明与管理。包含 ws、reconnectTimer、currentToken、currentMode 等状态变量，以及 resetState() 等管理函数。
│   ├── ws-manager.ts          # [NEW] WebSocket 生命周期管理。实现 connect()、disconnect()、scheduleReconnect()、sendHeartbeat() 等核心方法，处理消息路由。
│   ├── token-manager.ts       # [NEW] Token 管理。实现 fetchToken()（POST /api/token）、validateToken()、refreshToken()，localStorage 持久化。
│   ├── ui-renderer.ts         # [NEW] UI 渲染层。实现状态指示灯更新、日志面板管理、MCP 配置 JSON 显示、环境切换器渲染、一键复制等 DOM 操作。
│   └── message-bridge.ts      # [NEW] 消息桥接。处理 code.ts 与 WebSocket 间的 postMessage 转发，包含 ws-message、ws-send、heartbeat-ping/pong、log 等消息类型的路由。
├── scripts/
│   └── build.js               # [DELETE] 遗留构建脚本，功能已被 package.json scripts 完全覆盖

apps/local/src/
├── index.ts                   # [MODIFY] 将 import { getLocalTools } from '@vibe-design/mcp-server' 改为使用本地 tool-overrides
└── tool-overrides.ts          # [NEW] 从 mcp-server 迁移的本地工具覆盖逻辑。包含 saveToTempFile 函数（node:fs/os 依赖）和 getLocalTools() 函数，组合 allTools + 文件保存 transformResult。
```

## 关键代码结构

### enum 改为 const 对象的类型定义模式

```typescript
// packages/shared/src/types.ts
export const CommandType = {
  BATCH_DESIGN: 'BATCH_DESIGN',
  BATCH_GET: 'BATCH_GET',
  GET_SCREENSHOT: 'GET_SCREENSHOT',
  SNAPSHOT_LAYOUT: 'SNAPSHOT_LAYOUT',
  GET_EDITOR_STATE: 'GET_EDITOR_STATE',
  GET_VARIABLES: 'GET_VARIABLES',
  SET_VARIABLES: 'SET_VARIABLES',
  GET_LOCAL_STYLES: 'GET_LOCAL_STYLES',
  GET_LOCAL_COMPONENTS: 'GET_LOCAL_COMPONENTS',
  FIND_EMPTY_SPACE_ON_CANVAS: 'FIND_EMPTY_SPACE_ON_CANVAS',
  SEARCH_ALL_UNIQUE_PROPERTIES: 'SEARCH_ALL_UNIQUE_PROPERTIES',
  REPLACE_ALL_MATCHING_PROPERTIES: 'REPLACE_ALL_MATCHING_PROPERTIES',
  EXPORT_NODES: 'EXPORT_NODES',
  SET_VIEWPORT: 'SET_VIEWPORT',
} as const;

export type CommandType = typeof CommandType[keyof typeof CommandType];
```

### mcp-server tool-presets 重构后的接口

```typescript
// packages/mcp-server/src/tool-presets.ts
export interface ToolOverride {
  toolName: string;
  transformResult: (result: unknown) => ToolResult;
}

export function applyToolOverrides(
  tools: ToolDefinition<ZodRawShape>[],
  overrides: ToolOverride[],
): ToolDefinition<ZodRawShape>[];

export function getCloudTools(): ToolDefinition<ZodRawShape>[];
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在实施每个优化步骤前，全量搜索受影响的 import 路径和类型使用点，确保重构无遗漏
- Expected outcome: 准确定位所有需要修改的文件及行号，避免遗漏引用导致编译失败

### Skill

- **openspec-propose**
- Purpose: 将架构优化方案记录为正式的 OpenSpec 变更提案，便于跟踪实施进度
- Expected outcome: 生成包含设计文档、规格说明和任务列表的完整变更提案