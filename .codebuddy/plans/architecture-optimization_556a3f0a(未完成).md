---
name: architecture-optimization
overview: 砍掉 apps/local 和 packages/relay，清理 src/ 遗留代码，enum 改 const 对象，简化 tool-presets，plugin 引入 shared 包并模块化拆分 ui-src。
todos:
  - id: delete-legacy-and-unused
    content: 使用 [subagent:code-explorer] 确认无外部引用后，删除 src/ 目录、根 tsup.config.ts、apps/local/、packages/relay/、plugin/scripts/build.js，更新根 package.json 移除 build:relay 和 build:local 脚本
    status: pending
  - id: enum-to-const
    content: 将 packages/shared/src/types.ts 中 CommandType 和 FigmaNodeType 从 enum 改为 as const 对象+推导类型，验证所有消费方兼容
    status: pending
    dependencies:
      - delete-legacy-and-unused
  - id: simplify-tool-presets
    content: 简化 mcp-server/tool-presets.ts：移除 getLocalTools/saveToTempFile 及 fs/os 依赖，重命名 getCloudTools 为 getTools，更新 index.ts 导出和 apps/cloud 的 import
    status: pending
    dependencies:
      - enum-to-const
  - id: plugin-shared-and-modularize
    content: plugin 添加 @vibe-design/shared 依赖，将 ui-src/main.ts 拆分为 config/state/ws-manager/token-manager/ui-renderer/message-bridge 六个模块，清理所有 local 模式代码
    status: pending
    dependencies:
      - enum-to-const
  - id: build-verify-and-docs
    content: 运行 turbo build 和 turbo typecheck 全量验证，更新 README.md 架构说明，使用 [skill:openspec-propose] 记录变更提案
    status: pending
    dependencies:
      - simplify-tool-presets
      - plugin-shared-and-modularize
---

## 用户需求

对 vibe-design 项目的 plugin、mcp-server 及整体架构进行代码审查与优化。

## 产品概述

vibe-design 是一个通过 MCP 协议让 AI 代理程序化操作 Figma 设计文件的工具。当前项目采用 Turborepo monorepo 结构，从单体架构迁移而来。用户确认统一使用 NestJS 架构，通过 Railway 部署，仅区分 development 和 production 两个环境，不再需要本地 stdio 模式。

## 核心优化点

1. 删除 `apps/local` 和 `packages/relay` -- 统一用 NestJS 架构（apps/cloud），开发与生产环境均通过 HTTP SSE 连接
2. 清理遗留代码 -- 删除整个 `src/` 目录（41+ 文件，约 4300 行死代码）和根目录废弃的 `tsup.config.ts`
3. 简化 mcp-server 的 tool-presets -- 移除 `getLocalTools`/`saveToTempFile` 及 `node:fs`/`node:os` 依赖，仅保留 `getCloudTools` 并重命名为 `getTools`
4. 将 shared 包中的 TypeScript enum 改为 `as const` 对象映射（符合编码规范）
5. 让 plugin 的 ui-src 引入 `@vibe-design/shared` 常量，消除手动硬编码重复
6. 将 plugin ui-src/main.ts（607 行单体文件）拆分为职责清晰的模块
7. 清理 plugin ui-src 中的 local 模式相关代码（ENV_CONFIG.local、channelId 相关逻辑）
8. 更新根 package.json 中的 scripts，移除 `build:relay` 和 `build:local`

## 技术栈

- Monorepo: Turborepo + npm workspaces
- 语言: TypeScript（严格模式）
- 构建: tsup（packages）、Vite（plugin UI，viteSingleFile 内联打包）、esbuild（plugin code.ts IIFE）
- 应用层: NestJS v11 + WebSocket Gateway + HTTP SSE（Streamable HTTP）
- 协议: MCP SDK（@modelcontextprotocol/sdk）
- 部署: Railway（Dockerfile 多阶段构建）

## 实现方案

### 一、删除 apps/local + packages/relay

**策略**: 直接删除两个目录。

**安全性验证**:

- `@vibe-design/relay` 仅在 `apps/local` 中被引用（`apps/local/src/relay.ts`, `apps/local/package.json`）
- `@vibe-design/local-app` 仅在根 `package.json` scripts 和 `README.md` 中被引用
- `apps/cloud` 完全不依赖 `packages/relay`，它用 NestJS `RelayGateway` + `ChannelService` 自行实现了 relay 功能
- 删除后需更新：根 `package.json`（移除 `build:relay`、`build:local` 脚本）、`README.md`

### 二、清理遗留代码

**策略**: 删除整个 `src/` 目录和根 `tsup.config.ts`。

**验证依据**:

- 全量搜索确认无任何外部 import 指向 `src/` 目录（搜索 `from '../src/` 和 `from '../../src/` 结果为 0）
- `src/shared/` 与 `packages/shared/src/` 100% 相同
- 根 `tsup.config.ts` 构建入口是 `src/server/index.ts` 和 `src/relay/index.ts`，均为废弃代码
- 根 `package.json` 的 build 脚本是 `turbo build`，不依赖根 tsup

### 三、简化 mcp-server tool-presets

**策略**:

1. 从 `tool-presets.ts` 移除 `getLocalTools()`、`saveToTempFile()` 函数，以及 `node:fs`、`node:path`、`node:os` 导入
2. 将 `getCloudTools()` 重命名为 `getTools()`（不再有 local/cloud 之分）
3. 更新 `index.ts` 导出：`export { getTools } from './tool-presets.js'`，移除 `getLocalTools`
4. 更新 `apps/cloud/src/mcp/mcp.service.ts` 的 import：`getCloudTools` -> `getTools`
5. 更新 `create-server.ts` 的注释，移除 local/cloud 二分法描述

**收益**: mcp-server 成为纯工具定义包，零运行时 I/O 依赖。

### 四、enum 改为 as const 对象

**策略**: 将 `CommandType`（14 值）和 `FigmaNodeType`（25 值）从 `enum` 改为 `as const` 对象 + 同名推导类型。

**模式**:

```typescript
export const CommandType = {
  BATCH_DESIGN: 'BATCH_DESIGN',
  // ...
} as const;
export type CommandType = typeof CommandType[keyof typeof CommandType];
```

**兼容性**: `CommandType.BATCH_DESIGN` 属性访问方式完全不变，`command: CommandType` 类型注解也不变。所有消费方零改动：

- `packages/shared/src/protocol.ts`
- `packages/mcp-server/src/command-sender.ts`
- `packages/mcp-server/src/tools/*.ts`
- `apps/cloud/src/bridge/bridge.service.ts`

### 五、plugin ui-src 引入 shared 常量

**策略**:

1. 在 `packages/plugin/package.json` 的 devDependencies 添加 `"@vibe-design/shared": "workspace:*"`
2. Vite 构建会通过 `viteSingleFile` + `inlineDynamicImports` 将 shared 代码内联，最终仍输出单 HTML 文件
3. 替换 `ui-src/main.ts` 中硬编码常量为 shared 包导入：

- `DEFAULT_CHANNEL_ID` -> 删除（local 模式已移除，不再需要）
- `RECONNECT_DELAYS = [1000, 2000, ...]` -> `import { RECONNECT_DELAYS } from '@vibe-design/shared'`
- `HEARTBEAT_INTERVAL`（若需要心跳场景可引入）

### 六、plugin ui-src 模块化拆分 + 清理 local 模式

**策略**: 将 607 行单体文件拆分为 6 个模块 + 1 个入口，同时移除所有 local 模式相关代码：

| 模块 | 职责 | 约行数 |
| --- | --- | --- |
| `config.ts` | ENV_CONFIG（仅 development/production）、从 shared 导入常量 | ~30 |
| `state.ts` | 全局状态变量声明（ws、token、env 等）、重置函数 | ~30 |
| `ws-manager.ts` | WebSocket 连接/断开/重连/心跳/消息分发 | ~150 |
| `token-manager.ts` | Token 获取（POST /api/token）、验证、刷新、localStorage 持久化 | ~70 |
| `ui-renderer.ts` | DOM 操作：状态指示灯、日志面板、MCP 配置显示、环境切换器、一键复制 | ~150 |
| `message-bridge.ts` | code.ts postMessage 桥接（ws-message/ws-send/heartbeat-pong/log/editor-info） | ~60 |
| `main.ts` | 入口：import 各模块、bindEvents、detectDevMode、init 启动 | ~50 |


**清理内容**:

- 移除 `ENV_CONFIG.local` 配置项
- 移除 `mode: 'local' | 'cloud'` 类型和 `currentMode` 状态（统一为 cloud 模式）
- 移除 `connect()` 中的 local 分支（channel join 逻辑）
- 移除 `renderMcpConfig()` 中的 local 分支（npx 命令配置）
- 移除 `LOCAL_RELAY_URL` 变量和相关逻辑
- 移除 `DEFAULT_CHANNEL_ID` 常量（local relay 的 channel 概念）

Vite 自动处理模块依赖图，最终仍 bundle 成单文件。

### 七、更新根配置和文档

**变更清单**:

- 根 `package.json`：移除 `build:relay`、`build:local` 两个脚本
- `README.md`：更新架构说明，移除 local 模式相关文档
- `railway.json`：保持不变（已指向 `apps/cloud/Dockerfile`）

## 实现注意事项

### 性能

- enum 改 const 对象：运行时零开销，减少编译产物体积（enum 编译为 IIFE，const 对象为普通对象字面量）
- plugin ui-src 引入 shared 包：Vite tree-shaking 仅保留使用的常量，增加约 1-2KB
- 模块拆分不影响最终产物（Vite inlineDynamicImports 打包成单文件）

### 向后兼容

- `CommandType.BATCH_DESIGN` 等属性访问方式完全保持
- `createVibeDesignServer()` API 不变
- `getCloudTools()` 重命名为 `getTools()`，仅 `apps/cloud/src/mcp/mcp.service.ts` 一处需更新
- Plugin 构建产物格式不变（dist/code.js + dist/ui.html + manifest.json）

### 风险控制

- 删除前全量搜索引用确认无遗漏
- enum 迁移采用 `as const` 对象 + 同名类型导出，消费方零改动
- 每步完成后运行 `turbo build` 验证

## 架构设计

### 优化后目录结构

```
figma-pilot/
├── packages/
│   ├── shared/           ← 协议 + 类型（as const）+ 常量
│   ├── mcp-server/       ← MCP 工具定义引擎（纯定义，无 fs/os）
│   └── plugin/           ← Figma 插件（模块化 ui-src）
├── apps/
│   └── cloud/            ← NestJS 服务（HTTP SSE + WebSocket Gateway）
├── turbo.json
├── package.json
└── railway.json
```

### 优化后依赖关系

```mermaid
graph TD
    subgraph "packages/ 核心库"
        SHARED["@vibe-design/shared<br/>协议 + 类型 + 常量<br/>(无运行时依赖)"]
        MCP["@vibe-design/mcp-server<br/>MCP 工具定义引擎<br/>(纯定义，无 fs/os)"]
        PLUGIN["@vibe-design/plugin<br/>Figma 插件"]
    end

    subgraph "apps/"
        CLOUD["apps/cloud<br/>NestJS 服务<br/>(HTTP SSE + WS Gateway)<br/>dev: localhost:3000<br/>prod: Railway"]
    end

    MCP --> SHARED
    PLUGIN -.->|"Vite 构建内联"| SHARED
    CLOUD --> SHARED
    CLOUD --> MCP
```

### 优化后数据流

```mermaid
sequenceDiagram
    participant AI as AI Agent (Cursor等)
    participant APP as apps/cloud (NestJS)
    participant MCP as mcp-server
    participant RELAY as RelayGateway (WS)
    participant UI as Plugin UI (WebSocket)
    participant CODE as Plugin code.ts (Sandbox)

    AI->>APP: MCP 命令 (HTTP SSE)
    APP->>MCP: createVibeDesignServer()
    MCP->>APP: CommandSender.sendCommand()
    APP->>RELAY: BridgeService 转发
    RELAY->>UI: WebSocket 消息
    UI->>CODE: postMessage
    CODE->>CODE: handleCommand()
    CODE->>UI: postMessage (响应)
    UI->>RELAY: WebSocket 响应
    RELAY->>APP: BridgeService 回调
    APP->>AI: MCP 结果
```

## 目录结构

### 删除的文件/目录

```
src/                              # [DELETE] 遗留目录（41+ 文件，约4300行，无外部引用）
apps/local/                       # [DELETE] 本地模式 app（统一为 NestJS 架构）
packages/relay/                   # [DELETE] WebSocket 中继包（唯一消费者 local 已删除）
tsup.config.ts                    # [DELETE] 根目录废弃构建配置（构建入口指向已删除的 src/）
packages/plugin/scripts/build.js  # [DELETE] 遗留构建脚本（功能已被 package.json scripts 覆盖）
```

### 修改和新增的文件

```
packages/shared/src/
└── types.ts                       # [MODIFY] CommandType 和 FigmaNodeType 从 enum 改为 as const 对象 + 推导类型。保持同名导出，所有消费方属性访问和类型注解方式完全不变。

packages/mcp-server/src/
├── tool-presets.ts                # [MODIFY] 移除 getLocalTools()、saveToTempFile() 及 node:fs/os/path 导入。将 getCloudTools() 重命名为 getTools()。
├── index.ts                       # [MODIFY] 导出 getTools 替代 getLocalTools + getCloudTools。
└── create-server.ts               # [MODIFY] 更新注释，移除 local/cloud 二分法描述。

apps/cloud/src/mcp/
└── mcp.service.ts                 # [MODIFY] import { getCloudTools } 改为 import { getTools }。

packages/plugin/
├── package.json                   # [MODIFY] devDependencies 添加 "@vibe-design/shared": "workspace:*"。
└── ui-src/
    ├── main.ts                    # [MODIFY] 拆分后仅保留入口（约50行）：导入各模块、bindEvents、detectDevMode、init 启动逻辑。
    ├── config.ts                  # [NEW] 环境配置。定义 ENV_CONFIG（仅 development/production）、EnvConfigItem 接口。从 @vibe-design/shared 导入 RECONNECT_DELAYS 等常量。
    ├── state.ts                   # [NEW] 全局状态管理。声明 ws、reconnectTimer、currentToken、currentEnv 等状态变量及重置/更新函数。
    ├── ws-manager.ts              # [NEW] WebSocket 生命周期。实现 connect()、disconnect()、scheduleReconnect()、toggleConnection()，处理 COMMAND/HEARTBEAT 消息路由。
    ├── token-manager.ts           # [NEW] Token 管理。实现 fetchToken()（POST /api/token 获取或恢复 token）、localStorage 持久化。
    ├── ui-renderer.ts             # [NEW] UI 渲染。实现 setStatus()、log()、clearLog()、renderMcpConfig()、copyConfig()、uptime 管理、环境切换 UI。
    └── message-bridge.ts          # [NEW] 消息桥接。处理 code.ts 与 WebSocket 间的 postMessage 转发（ws-send 响应回传、heartbeat-pong、log、editor-info）。

package.json                       # [MODIFY] 移除 build:relay、build:local 脚本。
README.md                          # [MODIFY] 更新架构说明，移除 local 模式和 relay 包相关文档。
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在删除 apps/local、packages/relay、src/ 前，全量搜索所有引用点，确保无遗漏依赖；在 enum 迁移时搜索所有 CommandType/FigmaNodeType 使用点
- Expected outcome: 准确定位所有需要修改/确认的文件及行号，保证重构安全

### Skill

- **openspec-propose**
- Purpose: 将架构优化方案记录为正式的 OpenSpec 变更提案，便于跟踪实施进度
- Expected outcome: 生成包含设计文档和任务列表的完整变更提案