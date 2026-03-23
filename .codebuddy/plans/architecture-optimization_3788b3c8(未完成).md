---
name: architecture-optimization
overview: 统一架构：砍掉 apps/local 和 packages/relay，清理 src/ 遗留代码，简化 tool-presets，enum 改 const 对象，plugin 引入 shared 并模块化拆分 ui-src。
todos:
  - id: cleanup-all
    content: 删除 src/ 目录、根 tsup.config.ts、apps/local/、packages/relay/，更新根 package.json 移除相关脚本，使用 [subagent:code-explorer] 最终确认无遗漏引用
    status: pending
  - id: simplify-tool-presets
    content: 简化 mcp-server/tool-presets.ts：删除 getLocalTools/saveToTempFile/fs/os 依赖，getCloudTools 重命名为 getTools，更新 index.ts 导出和 apps/cloud mcp.service.ts 的 import
    status: pending
    dependencies:
      - cleanup-all
  - id: enum-to-const
    content: 将 packages/shared/src/types.ts 中 CommandType 和 FigmaNodeType 从 enum 改为 as const 对象 + 推导类型
    status: pending
    dependencies:
      - cleanup-all
  - id: plugin-shared-and-modularize
    content: plugin 添加 @vibe-design/shared 依赖，将 ui-src/main.ts 拆分为 config/state/ws-manager/token-manager/ui-renderer/message-bridge 六个模块，移除 local 模式代码，用 shared 常量替换硬编码
    status: pending
    dependencies:
      - enum-to-const
  - id: build-verify
    content: 删除 plugin/scripts/build.js，运行 turbo build 和 turbo typecheck 验证全量构建通过
    status: pending
    dependencies:
      - plugin-shared-and-modularize
      - simplify-tool-presets
---

## 用户需求

对 vibe-design 项目的 plugin、mcp-server 及整体架构进行代码审查与优化。

## 产品概述

vibe-design 是一个通过 MCP 协议让 AI 代理程序化操作 Figma 设计文件的工具。项目已从单体结构迁移至 Turborepo monorepo，但迁移后遗留了大量未清理的旧代码和架构冗余。用户使用 Railway 部署，不区分 local/cloud 两个 app，统一用 NestJS 架构，仅区分 development 和 production 环境。

## 核心优化点

1. 砍掉 `apps/local` 和 `packages/relay`（统一用 NestJS 架构，开发环境本地起 NestJS，生产部署 Railway）
2. 清理整个 `src/` 遗留目录（约 4300+ 行、41+ 文件，100% 无引用）和根目录废弃的 `tsup.config.ts`
3. 简化 mcp-server 的 `tool-presets.ts`：移除 `getLocalTools`、`saveToTempFile` 及 `node:fs/os` 依赖，仅保留 `getCloudTools`（重命名为 `getTools`）
4. 将 shared 包中的 TypeScript enum 改为 `as const` 对象映射（符合编码规范）
5. 让 plugin 的 ui-src 通过 Vite 构建引入 `@vibe-design/shared` 常量，消除硬编码重复
6. 将 plugin/ui-src/main.ts（607 行单体文件）拆分为职责清晰的模块
7. 清理根 package.json 中与 local/relay 相关的脚本，更新 Dockerfile 等部署配置

## 技术栈

- Monorepo: Turborepo + npm workspaces
- 语言: TypeScript（严格模式）
- 构建: tsup（packages）、Vite（plugin UI）、esbuild（plugin code.ts）、tsc（apps/cloud）
- 服务端: NestJS v11 + WebSocket Gateway + HTTP SSE（唯一运行时）
- 协议: MCP SDK (@modelcontextprotocol/sdk)
- 部署: Railway (Dockerfile)

## 实现方案

### 一、删除 apps/local + packages/relay + src/ 遗留代码

**策略**: 一次性清理所有不再需要的代码。

**验证依据**:

- `apps/local`：用户确认砍掉，统一 NestJS 架构
- `packages/relay`：唯一消费者是 `apps/local/src/relay.ts`（`import { startRelay } from '@vibe-design/relay'`），砍掉 local 后零引用
- `src/` 目录：全量搜索确认无外部引用，`src/shared/` 与 `packages/shared/src/` 100% 重复
- 根 `tsup.config.ts`：构建旧 `src/server` 和 `src/relay`，废弃

**清理范围**:

- 删除 `apps/local/` 整个目录（3 个源文件）
- 删除 `packages/relay/` 整个目录（5 个源文件）
- 删除 `src/` 整个目录（41+ 文件，约 4300 行）
- 删除根 `tsup.config.ts`
- 更新根 `package.json`：移除 `build:local` 和 `build:relay` 脚本
- 将 `build:cloud` 重命名为 `build:server`（语义更清晰）

### 二、简化 mcp-server/tool-presets.ts

**策略**: 砍掉 local app 后，`getLocalTools()` 和 `saveToTempFile()` 不再有消费者。

1. 从 `tool-presets.ts` 中删除 `getLocalTools`、`saveToTempFile`、`node:fs/os/path` 导入
2. 将 `getCloudTools()` 重命名为 `getTools()`（不再有 local/cloud 之分）
3. 更新 `mcp-server/index.ts` 导出：`getLocalTools` → 删除，`getCloudTools` → 重命名为 `getTools`
4. 更新 `apps/cloud/src/mcp/mcp.service.ts`：`import { getCloudTools }` → `import { getTools }`
5. 更新 `mcp-server/create-server.ts` 中的注释引用

**收益**: mcp-server 成为纯粹的工具定义层，零 Node.js I/O 依赖。

### 三、enum 改为 as const 对象映射

**策略**: 将 `CommandType`（14 个值）和 `FigmaNodeType`（25 个值）从 `enum` 改为 `as const` 对象 + 同名推导类型。

**技术决策 — 为什么选 `as const` 对象**:

1. 保持 `CommandType.BATCH_DESIGN` 属性访问方式完全不变，消费方零改动
2. 导出同名类型 `type CommandType = typeof CommandType[keyof typeof CommandType]`，类型注解处也无需改动
3. Tree-shakeable：enum 编译为 IIFE，const 对象是普通对象字面量
4. 运行时零开销，减少编译产物体积

**影响分析**:

- `CommandType` 使用点：`packages/shared/src/protocol.ts`、`packages/mcp-server/src/command-sender.ts`、`packages/mcp-server/src/tools/*.ts`、`apps/cloud/src/bridge/bridge.service.ts` — 全部兼容无需改动
- `FigmaNodeType` 使用点：仅 `packages/shared/src/types.ts` 定义处 — 零外部消费方

### 四、plugin ui-src 引入 shared 常量

**策略**:

1. 在 `packages/plugin/package.json` 的 `devDependencies` 中添加 `"@vibe-design/shared": "workspace:*"`
2. Vite 构建时自动将 shared 包代码内联打包（`viteSingleFile` + `inlineDynamicImports` 确保单文件输出）
3. 替换 `ui-src/main.ts` 中的硬编码常量为 shared 包导入：

- `DEFAULT_CHANNEL_ID = 'default'` → `import { DEFAULT_CHANNEL_ID } from '@vibe-design/shared'`
- `RECONNECT_DELAYS = [1000, 2000, ...]` → `import { RECONNECT_DELAYS } from '@vibe-design/shared'`

### 五、plugin ui-src/main.ts 模块化拆分

**策略**: 按职责将 607 行单体文件拆分为 6 个模块 + 1 个入口。同时清理 local 模式相关代码（不再需要 `mode: 'local'` 分支）。

| 模块 | 职责 | 估计行数 |
| --- | --- | --- |
| `config.ts` | ENV_CONFIG 定义（仅 production/development）、从 shared 导入常量 | ~30 |
| `state.ts` | 全局状态变量、状态重置函数 | ~25 |
| `ws-manager.ts` | WebSocket 连接/断开/重连/心跳/消息路由 | ~150 |
| `token-manager.ts` | Token 获取/验证/刷新、localStorage 持久化 | ~70 |
| `ui-renderer.ts` | DOM 操作：状态指示灯、日志面板、MCP 配置显示、环境切换 | ~140 |
| `message-bridge.ts` | code.ts 与 WebSocket 间的 postMessage 桥接 | ~60 |
| `main.ts` | 入口：import 各模块、初始化编排、detectDevMode、启动连接 | ~40 |


**额外清理**: 移除 ENV_CONFIG 中的 `local` 条目和所有 `currentMode === 'local'` 分支逻辑（不再有 local 模式），简化 `mode` 类型。

Vite 自动处理模块依赖图，最终 bundle 成单文件，不影响 Figma 插件加载。

### 六、构建验证与部署配置

1. 删除 `plugin/scripts/build.js` 遗留脚本（`package.json` 的 `build` 脚本已直接调用 `build:ui` + `build:code`）
2. 验证 `turbo build` + `turbo typecheck` 全量通过
3. 根 `package.json` workspaces 不变（`packages/*` 和 `apps/*` 通配符自动适应删除）

## 实现注意事项

### 性能

- enum 改 const 对象：运行时零开销，减少编译产物体积
- plugin ui-src 引入 shared 包：仅增加约 2-3KB bundle（Vite tree-shaking 只保留使用的常量）
- 模块拆分不影响最终产物大小（Vite + inlineDynamicImports）

### 向后兼容

- `CommandType.BATCH_DESIGN` 等属性访问方式完全不变
- `createVibeDesignServer()` API 不变
- `getCloudTools()` 重命名为 `getTools()`，仅 `apps/cloud/src/mcp/mcp.service.ts` 一处需更新
- Railway 部署配置（`railway.json`、`Dockerfile`）不受影响（它们仅引用 `apps/cloud`、`packages/shared`、`packages/mcp-server`）

### 风险控制

- 删除前通过全量搜索确认无遗漏引用
- 每步完成后运行 `turbo build` + `turbo typecheck` 验证
- plugin 模块拆分保持功能完全一致，不改变运行时行为

## 架构设计

### 优化后的依赖关系

```mermaid
graph TD
    subgraph "packages/ 核心库"
        SHARED["@vibe-design/shared<br/>协议 + 类型 + 常量<br/>(无运行时依赖)"]
        MCP["@vibe-design/mcp-server<br/>MCP 工具定义引擎<br/>(纯定义，无 fs/os)"]
        PLUGIN["@vibe-design/plugin<br/>Figma 插件"]
    end

    subgraph "apps/ 应用层"
        SERVER["apps/cloud<br/>NestJS 服务<br/>(HTTP SSE + WebSocket Gateway)<br/>dev: localhost:3000<br/>prod: Railway"]
    end

    MCP --> SHARED
    PLUGIN -.->|"ui-src Vite 构建引入"| SHARED
    SERVER --> SHARED
    SERVER --> MCP
```

### 优化后的数据流

```mermaid
sequenceDiagram
    participant AI as AI Agent
    participant NEST as NestJS (apps/cloud)
    participant MCP as mcp-server
    participant GW as RelayGateway (WebSocket)
    participant UI as Plugin UI (WebSocket)
    participant CODE as Plugin code.ts (Sandbox)

    AI->>NEST: MCP 命令 (HTTP SSE)
    NEST->>MCP: createVibeDesignServer()
    MCP->>NEST: CommandSender.sendCommand()
    NEST->>GW: BridgeService.sendToPlugin()
    GW->>UI: WebSocket 转发命令
    UI->>CODE: postMessage
    CODE->>CODE: handleCommand()
    CODE->>UI: postMessage (响应)
    UI->>GW: WebSocket 响应
    GW->>NEST: pluginMessageHandler
    NEST->>AI: MCP 结果
```

## 目录结构

### 删除的文件/目录

```
src/                           # [DELETE] 整个遗留目录（41+ 文件，约4300行，无外部引用）
tsup.config.ts                 # [DELETE] 构建旧 src/ 的废弃配置
apps/local/                    # [DELETE] 整个本地 app（3 个源文件），统一用 NestJS 架构
packages/relay/                # [DELETE] 整个 relay 包（5 个源文件），cloud 已内嵌 WebSocket Gateway
packages/plugin/scripts/build.js  # [DELETE] 遗留构建脚本，功能已被 package.json scripts 覆盖
```

### 修改和新增的文件

```
package.json                   # [MODIFY] 移除 build:local、build:relay 脚本，将 build:cloud 重命名为 build:server

packages/shared/src/
└── types.ts                   # [MODIFY] CommandType、FigmaNodeType 从 enum 改为 as const 对象 + 推导类型

packages/mcp-server/src/
├── tool-presets.ts            # [MODIFY] 删除 getLocalTools、saveToTempFile、node:fs/os 依赖；getCloudTools 重命名为 getTools
├── index.ts                   # [MODIFY] 导出更新：移除 getLocalTools，getCloudTools → getTools
└── create-server.ts           # [MODIFY] 更新注释中 getLocalTools/getCloudTools 引用

apps/cloud/src/mcp/
└── mcp.service.ts             # [MODIFY] import { getCloudTools } → import { getTools }

packages/plugin/
├── package.json               # [MODIFY] devDependencies 添加 "@vibe-design/shared": "workspace:*"
├── ui-src/
│   ├── main.ts                # [MODIFY] 拆分后仅保留入口逻辑（约40行）：导入各模块、初始化编排、启动连接
│   ├── config.ts              # [NEW] 环境配置定义。ENV_CONFIG（仅 production/development）、EnvConfigItem 接口。从 @vibe-design/shared 导入常量。
│   ├── state.ts               # [NEW] 全局状态声明与管理。ws、reconnectTimer、currentToken、currentEnv 等状态变量及重置函数。
│   ├── ws-manager.ts          # [NEW] WebSocket 生命周期管理。connect()、disconnect()、scheduleReconnect()、消息路由、心跳响应。
│   ├── token-manager.ts       # [NEW] Token 管理。fetchToken()（POST /api/token）、验证、localStorage 持久化。
│   ├── ui-renderer.ts         # [NEW] UI 渲染层。状态指示灯、日志面板、MCP 配置 JSON 显示、环境切换器、一键复制。
│   └── message-bridge.ts      # [NEW] 消息桥接。code.ts 与 WebSocket 间 postMessage 转发（ws-message、ws-send、heartbeat、log、editor-info）。
```

## 关键代码结构

### enum 改为 as const 对象的模式

```typescript
// packages/shared/src/types.ts
export const CommandType = {
  BATCH_DESIGN: 'BATCH_DESIGN',
  BATCH_GET: 'BATCH_GET',
  GET_SCREENSHOT: 'GET_SCREENSHOT',
  // ... 其余值
} as const;

export type CommandType = typeof CommandType[keyof typeof CommandType];
```

### tool-presets 简化后

```typescript
// packages/mcp-server/src/tool-presets.ts
// 无 node:fs/os 依赖
import type { ZodRawShape } from 'zod';
import type { ToolDefinition, ToolResult } from './tools/define-tool.js';
import { allTools } from './tools/index.js';

export function getTools(): ToolDefinition<ZodRawShape>[];
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在实施删除和重构步骤前，全量搜索受影响的 import 路径和类型使用点，确保无遗漏引用
- Expected outcome: 准确定位所有需要修改的文件及行号，防止编译失败