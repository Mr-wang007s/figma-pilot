---
name: architecture-optimization
overview: 审查并优化 vibe-design 项目架构：砍掉 apps/local 和 packages/relay（统一用 NestJS 架构），清理遗留代码，enum 改 const 对象，tool-presets 简化，plugin 引入 shared 包并模块化拆分 ui-src。
todos:
  - id: delete-legacy-and-unused
    content: 使用 [subagent:code-explorer] 最终确认引用后，删除 src/ 目录、根 tsup.config.ts、packages/relay/、apps/local/，并更新根 package.json 移除相关 scripts
    status: pending
  - id: enum-to-const
    content: 将 packages/shared/src/types.ts 中 CommandType 和 FigmaNodeType 从 enum 改为 as const 对象+推导类型
    status: pending
    dependencies:
      - delete-legacy-and-unused
  - id: mcp-server-cleanup
    content: 清理 mcp-server/tool-presets.ts：删除 getLocalTools/saveToTempFile/fs/os 依赖，getCloudTools 重命名为 getTools，更新 index.ts 导出和 cloud app 的 import
    status: pending
    dependencies:
      - delete-legacy-and-unused
  - id: plugin-shared-and-modularize
    content: plugin 添加 @vibe-design/shared 依赖，移除 ui-src 中 local 模式逻辑，将 main.ts 拆分为 config/state/ws-manager/token-manager/ui-renderer/message-bridge 六个模块
    status: pending
    dependencies:
      - enum-to-const
  - id: build-verify
    content: 删除 plugin/scripts/build.js，运行 turbo build 和 turbo typecheck 验证全量构建通过，更新注释和文档中的 local/relay 引用
    status: pending
    dependencies:
      - mcp-server-cleanup
      - plugin-shared-and-modularize
---

## 用户需求

对 vibe-design 项目进行架构审查和优化，核心关注 plugin 和 mcp + server。

## 产品概述

vibe-design 是一个通过 MCP 协议让 AI 代理程序化操作 Figma 设计文件的工具。项目已迁移至 Turborepo monorepo，但遗留大量未清理代码和架构冗余。

## 核心优化点

1. **统一应用层架构**：砍掉 `apps/local`，统一使用 NestJS 架构（`apps/cloud`），开发环境 `localhost:3000`，生产环境部署 Railway，通过 HTTP SSE 通信
2. **删除 `packages/relay`**：砍掉 local 后无消费者，cloud 已自己实现了 NestJS WebSocket Gateway relay
3. **清理遗留代码**：删除 `src/` 目录（约 4300+ 行无引用旧代码）和根目录废弃的 `tsup.config.ts`
4. **将 shared 包中 enum 改为 const 对象映射**（符合编码规范）
5. **清理 mcp-server 中仅 local 使用的代码**：删除 `getLocalTools()`、`saveToTempFile()`、`node:fs/os` 依赖
6. **plugin ui-src 引入 shared 常量**：消除硬编码常量重复
7. **plugin ui-src/main.ts 模块化拆分**：607 行单体文件拆分为职责清晰的模块
8. **plugin ui-src 清理 local 模式逻辑**：移除 local/cloud 模式分支，统一为 cloud 模式
9. **更新所有配置文件和文档**：railway.json、turbo.json、根 package.json、Dockerfile、README 等

## 技术栈

- Monorepo: Turborepo + npm workspaces
- 语言: TypeScript（严格模式）
- 构建: tsup（packages）、Vite + vite-plugin-singlefile（plugin UI）、esbuild（plugin code.ts）
- 服务端: NestJS v11 + Express + WebSocket Gateway
- 协议: MCP SDK (@modelcontextprotocol/sdk) — Streamable HTTP Transport
- 部署: Railway (Docker)

## 实现方案

### 一、packages/relay 分析与删除决策

**结论：可以安全删除。**

分析过程：

- `@vibe-design/relay` 的消费方搜索：仅 `apps/local/src/relay.ts`（`import { startRelay } from '@vibe-design/relay'`）和 `apps/local/tsup.config.ts`（external 配置）
- `apps/cloud` 不依赖 `@vibe-design/relay`（package.json 无此依赖），cloud 在 `src/relay/` 下用 NestJS `RelayGateway` + `ChannelService` 完整实现了 relay 功能
- 砍掉 `apps/local` 后，`@vibe-design/relay` 零消费者
- relay 包自身也只依赖 `@vibe-design/shared` 和 `ws`，删除不会破坏其他包

### 二、apps/local 删除及 mcp-server 清理

**策略**：

1. 删除整个 `apps/local/` 目录
2. 从 `packages/mcp-server/src/tool-presets.ts` 中删除 `getLocalTools()`、`saveToTempFile()` 函数，以及 `node:fs`、`node:path`、`node:os` 导入
3. 仅保留 `getCloudTools()`（cloud app 的唯一消费方：`apps/cloud/src/mcp/mcp.service.ts`）
4. 更新 `packages/mcp-server/src/index.ts` 导出：移除 `getLocalTools`
5. mcp-server 包的 `package.json` 移除 `@types/node` devDependency（不再需要 fs/os 类型）

**重命名 `getCloudTools` 为 `getTools`**：

- 砍掉 local 后不再有 local/cloud 区分，函数名应反映这一点
- `apps/cloud/src/mcp/mcp.service.ts` 中更新 import
- `packages/mcp-server/src/index.ts` 中同步更新导出

### 三、src/ 遗留目录和根 tsup.config.ts 清理

**策略**：直接删除。已确认无外部引用：

- `src/shared/` 与 `packages/shared/src/` 100% 相同
- `src/server/`、`src/relay/`、`src/plugin/` 为旧版代码
- 根 `tsup.config.ts` 构建入口为 `src/server/index.ts` 和 `src/relay/index.ts`

### 四、enum 改为 const 对象映射

**策略**：将 `CommandType`（14 值）和 `FigmaNodeType`（25 值）从 `enum` 改为 `as const` 对象 + 同名推导类型。

**为什么选 `as const` 对象**：

1. 保持 `CommandType.BATCH_DESIGN` 属性访问方式，所有消费方零改动
2. 导出同名类型（`type CommandType = typeof CommandType[keyof typeof CommandType]`），类型注解处也无需改动
3. Tree-shakeable：enum 编译为 IIFE，const 对象是普通对象字面量
4. 运行时零开销，减少编译产物体积

**影响分析**（砍掉 local 后剩余使用点）：

- `packages/shared/src/protocol.ts` — 类型注解
- `packages/mcp-server/src/command-sender.ts` — 接口参数类型
- `packages/mcp-server/src/tools/*.ts` — 工具定义中的 command 值
- `apps/cloud/src/bridge/bridge.service.ts` — `CommandType.EXPORT_NODES` 比较

所有使用方式在改为 `as const` 对象 + 同名类型后均保持兼容。

### 五、plugin ui-src 引入 shared 常量

**策略**：

1. `packages/plugin/package.json` 的 devDependencies 添加 `"@vibe-design/shared": "workspace:*"`
2. Vite 构建会将 shared 代码内联打包（vite-plugin-singlefile 确保单文件输出）
3. 替换硬编码常量：

- `DEFAULT_CHANNEL_ID = 'default'` → `import { DEFAULT_CHANNEL_ID } from '@vibe-design/shared'`
- `RECONNECT_DELAYS = [1000, 2000, ...]` → `import { RECONNECT_DELAYS } from '@vibe-design/shared'`

### 六、plugin ui-src 移除 local 模式 + 模块化拆分

**策略 — 移除 local 模式**：

- 删除 `ENV_CONFIG.local` 配置项
- 删除所有 `currentMode === 'local'` 分支代码（频道加入消息、local relay URL、local MCP 配置渲染）
- 移除 `mode: 'local' | 'cloud'` 类型，简化为纯 cloud/环境切换
- `ENV_CONFIG` 仅保留 `development` 和 `production`
- 开发模式检测 `detectDevMode()` 逻辑保留（显示环境选择器）

**策略 — 模块化拆分**（607 行 → 6 个模块 + 1 个入口）：

| 模块 | 职责 | 估计行数 |
| --- | --- | --- |
| `config.ts` | ENV_CONFIG 定义、从 shared 导入常量、辅助函数（uuid、escapeHtml、$） | ~50 |
| `state.ts` | 全局状态变量、状态重置 | ~25 |
| `ws-manager.ts` | WebSocket 连接/断开/重连/心跳/消息路由 | ~130 |
| `token-manager.ts` | Token 获取/验证/持久化 | ~70 |
| `ui-renderer.ts` | DOM 操作：状态指示灯、日志、MCP 配置、环境切换器、统计更新 | ~130 |
| `message-bridge.ts` | code.ts ↔ WebSocket postMessage 桥接 | ~50 |
| `main.ts` | 入口：import 各模块、detectDevMode、bindEvents、启动 | ~40 |


Vite 自动处理模块依赖图，最终 bundle 成单文件，不影响 Figma 插件加载。

### 七、配置文件和文档更新

**根 package.json** — 移除废弃 scripts：

- 删除 `build:relay`（`turbo build --filter=@vibe-design/relay`）
- 删除 `build:local`（`turbo build --filter=@vibe-design/local-app`）
- `build:cloud` 重命名为 `build:server`（保持语义清晰）

**apps/cloud/package.json** — 包名更新：

- `name` 保持 `@vibe-design/cloud-app` 不变（避免改动 Dockerfile、railway.json、npm workspaces 中大量路径引用；目录不重命名，减少变更范围）
- 但考虑到用户明确要求不区分 local/cloud，将 `description` 更新为体现统一架构

**railway.json** — 无需修改（路径仍指向 `apps/cloud`）

**Dockerfile** — 无需修改（不再引用 relay 或 local）

**turbo.json** — 无需修改（workspaces 通配符自动适配）

## 实现注意事项

### 性能

- enum 改 const 对象：运行时零开销，减少编译产物体积
- plugin ui-src 引入 shared：Vite tree-shaking 仅保留使用的常量，增量约 1-2KB
- 删除 relay 包后 `turbo build` 减少一个构建任务，CI 更快

### 向后兼容

- `CommandType.BATCH_DESIGN` 属性访问方式完全保持不变
- `getCloudTools()` 重命名为 `getTools()`，仅影响 `apps/cloud/src/mcp/mcp.service.ts` 一处
- `createVibeDesignServer()` API 不变
- Plugin 移除 local 模式后仅影响开发者环境切换 UI（ENV_CONFIG 不再有 local 选项）

### 风险控制

- 每个步骤完成后运行 `turbo build` 和 `turbo typecheck` 验证
- 删除前通过 `[subagent:code-explorer]` 做最终引用检查
- 大规模删除（src/、apps/local、packages/relay）合并在同一步执行，避免中间态编译失败

## 架构设计

### 优化后的 Monorepo 结构

```
figma-pilot/
├── packages/
│   ├── shared/         ← 协议 + 类型 + 常量（无运行时依赖）
│   ├── mcp-server/     ← MCP 工具定义引擎（纯定义，无 fs/os）
│   └── plugin/         ← Figma 插件（ui-src 引入 shared）
├── apps/
│   └── cloud/          ← 唯一 app：NestJS + HTTP SSE + WebSocket Gateway
├── railway.json        ← Railway 部署配置
├── turbo.json          ← Turborepo 构建编排
└── package.json        ← Monorepo 根配置
```

### 优化后的依赖关系

```mermaid
graph TD
    subgraph "packages/"
        SHARED["@vibe-design/shared<br/>协议 + 类型 + 常量"]
        MCP["@vibe-design/mcp-server<br/>MCP 工具定义引擎<br/>(纯定义, 无 fs/os)"]
        PLUGIN["@vibe-design/plugin<br/>Figma 插件"]
    end

    subgraph "apps/"
        SERVER["apps/cloud<br/>NestJS 统一服务<br/>dev: localhost:3000<br/>prod: Railway"]
    end

    MCP --> SHARED
    PLUGIN -.->|"ui-src Vite 内联"| SHARED
    SERVER --> SHARED
    SERVER --> MCP
```

### 优化后的数据流

```mermaid
sequenceDiagram
    participant AI as AI Agent (Cursor等)
    participant APP as NestJS App (dev/prod)
    participant MCP as mcp-server
    participant GW as WebSocket Gateway
    participant UI as Plugin UI
    participant CODE as Plugin code.ts

    AI->>APP: HTTP SSE (POST /mcp/:token)
    APP->>MCP: createVibeDesignServer()
    MCP->>APP: CommandSender.sendCommand()
    APP->>GW: BridgeService → RelayGateway
    GW->>UI: WebSocket 转发命令
    UI->>CODE: postMessage
    CODE->>CODE: handleCommand()
    CODE->>UI: postMessage (响应)
    UI->>GW: WebSocket 响应
    GW->>APP: BridgeService 回调
    APP->>AI: MCP 结果 (HTTP SSE)
```

## 目录结构

### 删除的文件/目录

```
src/                          # [DELETE] 整个遗留目录（41+ 文件，约4300行，无外部引用）
tsup.config.ts                # [DELETE] 构建旧 src/ 的废弃配置
packages/relay/               # [DELETE] 整个 relay 包（砍掉 local 后零消费者）
apps/local/                   # [DELETE] 整个 local app（统一为 NestJS 架构）
packages/plugin/scripts/build.js  # [DELETE] 遗留构建脚本
```

### 修改的文件

```
packages/shared/src/
└── types.ts                  # [MODIFY] CommandType 和 FigmaNodeType 从 enum 改为 as const 对象 + 推导类型

packages/mcp-server/src/
├── tool-presets.ts            # [MODIFY] 删除 getLocalTools/saveToTempFile/fs/os 依赖；getCloudTools 重命名为 getTools
├── index.ts                   # [MODIFY] 导出更新：移除 getLocalTools，getCloudTools 改为 getTools
└── command-sender.ts          # [MODIFY] 移除注释中对 apps/local 的引用

apps/cloud/src/
├── mcp/mcp.service.ts         # [MODIFY] import { getCloudTools } 改为 import { getTools }

packages/plugin/
├── package.json               # [MODIFY] devDependencies 添加 @vibe-design/shared
└── ui-src/
    └── main.ts                # [MODIFY] 拆分后仅保留入口逻辑（约40行）

package.json                   # [MODIFY] 移除 build:relay、build:local 脚本，build:cloud 改为 build:server
```

### 新增的文件

```
packages/plugin/ui-src/
├── config.ts                  # [NEW] 环境配置。ENV_CONFIG（仅 development/production）、EnvConfigItem 接口、从 @vibe-design/shared 导入常量、辅助函数（uuid、escapeHtml、$）
├── state.ts                   # [NEW] 全局状态声明。ws、reconnectTimer、currentToken、currentEnv 等变量，resetState() 管理函数
├── ws-manager.ts              # [NEW] WebSocket 生命周期。connect()、disconnect()、scheduleReconnect()、消息路由（COMMAND/HEARTBEAT）
├── token-manager.ts           # [NEW] Token 管理。fetchToken()（POST /api/token）、validateToken()、localStorage 持久化
├── ui-renderer.ts             # [NEW] UI 渲染。setStatus()、log()、clearLog()、renderMcpConfig()、updateStats()、环境切换 UI
└── message-bridge.ts          # [NEW] 消息桥接。window.onmessage 处理 ws-send、heartbeat-pong、log、editor-info
```

## 关键代码结构

### enum 改为 const 对象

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

### mcp-server tool-presets 简化后

```typescript
// packages/mcp-server/src/tool-presets.ts
export function getTools(): ToolDefinition<ZodRawShape>[];
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在执行大规模删除和重构前，全量搜索受影响的 import 路径、类型使用点和配置引用，确保不遗漏
- Expected outcome: 准确定位所有需要修改的文件及行号，避免遗漏引用导致编译失败