---
name: architecture-optimization
overview: 统一架构优化：删除遗留代码（src/、apps/local、packages/relay），重组目录结构（apps/cloud→apps/server、packages/plugin→apps/figma-plugin），enum 改 const 对象，简化 tool-presets，plugin 模块化拆分。
todos:
  - id: move-and-rename
    content: 使用 git mv 将 apps/cloud 重命名为 apps/server、packages/plugin 移动到 apps/figma-plugin，更新两者 package.json 包名和 description
    status: completed
  - id: update-infra-refs
    content: 更新 railway.json、Dockerfile（14处路径）、根 package.json scripts、command-sender.ts 注释中所有 apps/cloud 和 packages/plugin 引用
    status: completed
    dependencies:
      - move-and-rename
  - id: delete-legacy
    content: 使用 [subagent:code-explorer] 确认无外部引用后，删除 src/ 目录、根 tsup.config.ts、apps/local/、packages/relay/、figma-plugin/scripts/build.js
    status: completed
    dependencies:
      - update-infra-refs
  - id: enum-to-const
    content: 将 packages/shared/src/types.ts 中 CommandType 和 FigmaNodeType 从 enum 改为 as const 对象+推导类型
    status: completed
    dependencies:
      - delete-legacy
  - id: simplify-tool-presets
    content: 简化 mcp-server/tool-presets.ts：移除 getLocalTools/saveToTempFile 及 fs/os 依赖，重命名 getCloudTools 为 getTools，更新 index.ts 导出和 apps/server 的 import
    status: completed
    dependencies:
      - enum-to-const
  - id: plugin-modularize
    content: figma-plugin 添加 @vibe-design/shared 依赖，将 ui-src/main.ts 拆分为 config/state/ws-manager/token-manager/ui-renderer/message-bridge 六个模块，清理所有 local 模式代码（含 index.html、CSS、manifest.json）
    status: completed
    dependencies:
      - enum-to-const
      - update-infra-refs
  - id: verify-and-docs
    content: 运行 turbo build 和 turbo typecheck 全量验证，重写 README.md 架构说明，使用 [skill:openspec-propose] 记录变更提案
    status: completed
    dependencies:
      - simplify-tool-presets
      - plugin-modularize
---

## 用户需求

对 vibe-design 项目进行架构审查与优化，统一部署架构。

## 产品概述

vibe-design 是一个通过 MCP 协议让 AI 代理程序化操作 Figma 设计文件的工具。当前项目采用 Turborepo monorepo 结构，需要从 local/cloud 双模式架构统一为单一 NestJS 服务架构，通过 Railway 部署，仅区分 development 和 production 环境。同时需要调整目录结构以支持未来多设计平台插件扩展（MasterGo 等）。

## 核心优化点

1. **重新分类目录结构** -- `apps/cloud` 重命名为 `apps/server`；`packages/plugin` 移动到 `apps/figma-plugin`（plugin 是独立部署的应用端，不是库）
2. **删除 `apps/local` 和 `packages/relay`** -- 统一用 NestJS 架构，开发与生产环境均通过 HTTP SSE 连接
3. **清理遗留代码** -- 删除整个 `src/` 目录（41+ 文件，约 4300 行死代码）和根目录废弃的 `tsup.config.ts`
4. **简化 mcp-server 的 tool-presets** -- 移除 `getLocalTools`/`saveToTempFile` 及 `node:fs`/`node:os` 依赖，`getCloudTools` 重命名为 `getTools`
5. **将 shared 包中的 TypeScript enum 改为 `as const` 对象映射**（符合编码规范）
6. **让 figma-plugin 的 ui-src 引入 `@vibe-design/shared` 常量**，消除手动硬编码重复
7. **将 ui-src/main.ts（607 行单体文件）拆分为职责清晰的模块**，同时清理所有 local 模式相关代码
8. **更新所有配置文件和文档**（railway.json、Dockerfile、README.md 等）

## 技术栈

- Monorepo: Turborepo + npm workspaces
- 语言: TypeScript（严格模式）
- 构建: tsup（packages）、Vite（plugin UI，viteSingleFile 内联打包）、esbuild（plugin code.ts IIFE）、tsc（NestJS app）
- 应用层: NestJS v11 + WebSocket Gateway + HTTP SSE（Streamable HTTP）
- 协议: MCP SDK（@modelcontextprotocol/sdk）
- 部署: Railway（Dockerfile 多阶段构建）

## 实现方案

### 整体策略

将 monorepo 从"packages 放所有东西 + apps 只放 server"的旧布局，调整为语义清晰的新布局：`packages/` 仅放可被 import 的库，`apps/` 放所有独立运行的端。同时清理所有 local 模式代码和遗留文件，简化为单一部署架构。

### 一、目录重命名与移动

**`apps/cloud` → `apps/server`：**

影响文件清单：

- `railway.json`：`dockerfilePath` 和 `startCommand` 中的 `apps/cloud` → `apps/server`
- `apps/server/Dockerfile`（移动后）：内部 14 处 `apps/cloud` 路径引用全部改为 `apps/server`
- `apps/server/package.json`（移动后）：`name` 从 `@vibe-design/cloud-app` 改为 `@vibe-design/server`，`description` 更新
- `apps/server/README.md`（移动后）：内部 `apps/cloud` 引用更新
- 根 `package.json`：`build:cloud` 脚本的 filter 从 `@vibe-design/cloud-app` 改为 `@vibe-design/server`
- `packages/mcp-server/src/command-sender.ts`：注释中 `apps/cloud` 引用更新

**`packages/plugin` → `apps/figma-plugin`：**

影响文件清单：

- `packages/plugin/package.json`：`name` 从 `@vibe-design/plugin` 改为 `@vibe-design/figma-plugin`
- 根 `package.json`：`build:plugin` 脚本的 filter 从 `@vibe-design/plugin` 改为 `@vibe-design/figma-plugin`
- 根 `package.json` 的 `workspaces: ["packages/*", "apps/*"]` — glob 模式自动匹配，无需改动
- `turbo.json` — 基于 workspace name 自动发现，无需改动
- 无其他包依赖 `@vibe-design/plugin`，零外部 import 需更新

### 二、删除 apps/local + packages/relay + src/ + 根 tsup.config.ts

**安全性验证**:

- `@vibe-design/relay`：仅 `apps/local/src/relay.ts` 和 `apps/local/package.json` 引用
- `@vibe-design/local-app`：仅根 `package.json` scripts 引用
- `apps/cloud` 完全不依赖 `packages/relay`（用 NestJS RelayGateway + ChannelService 自行实现）
- `src/` 目录：全量搜索确认无任何外部 import 指向（与 packages/ 100% 重复的旧代码）
- 根 `tsup.config.ts`：构建入口指向 `src/server` 和 `src/relay`，均为废弃代码
- `packages/plugin/scripts/build.js`：遗留构建脚本，功能已被 `package.json` scripts 覆盖

### 三、简化 mcp-server tool-presets

1. 从 `tool-presets.ts` 移除 `getLocalTools()`、`saveToTempFile()` 及 `node:fs`/`node:path`/`node:os` 导入
2. `getCloudTools()` 重命名为 `getTools()`
3. 更新 `index.ts` 导出：`export { getTools }` 替代 `getLocalTools + getCloudTools`
4. 更新 `apps/server/src/mcp/mcp.service.ts`：`import { getCloudTools }` → `import { getTools }`，`getCloudTools()` → `getTools()`，`this.cloudTools` → `this.tools`
5. 更新 `create-server.ts` 注释：移除 local/cloud 二分法描述

### 四、enum 改为 as const 对象

将 `CommandType`（14 值）和 `FigmaNodeType`（25 值）从 `enum` 改为 `as const` 对象 + 同名推导类型：

```typescript
export const CommandType = {
  BATCH_DESIGN: 'BATCH_DESIGN',
  // ...14 个值
} as const;
export type CommandType = typeof CommandType[keyof typeof CommandType];
```

**兼容性**：`CommandType.BATCH_DESIGN` 属性访问方式完全不变，`command: CommandType` 类型注解也不变。所有消费方零改动。

### 五、figma-plugin ui-src 引入 shared + 模块化拆分 + 清理 local 模式

**添加依赖**：`apps/figma-plugin/package.json` 的 `devDependencies` 添加 `"@vibe-design/shared": "workspace:*"`

**替换硬编码常量**：

- `RECONNECT_DELAYS` → `import { RECONNECT_DELAYS } from '@vibe-design/shared'`
- `DEFAULT_CHANNEL_ID` → 删除（local 模式移除后不再需要）
- `MAX_RECONNECT` 保留在本地（shared 未导出此值）

**模块化拆分**（607 行 → 6 模块 + 1 入口）：

| 模块 | 职责 |
| --- | --- |
| `config.ts` | ENV_CONFIG（仅 development/production）、从 shared 导入常量 |
| `state.ts` | 全局状态变量、重置函数 |
| `ws-manager.ts` | WebSocket 连接/断开/重连/心跳/消息分发 |
| `token-manager.ts` | Token 获取/验证/持久化 |
| `ui-renderer.ts` | DOM 操作、状态指示灯、MCP 配置显示 |
| `message-bridge.ts` | code.ts ↔ WebSocket 消息桥接 |
| `main.ts` | 入口：导入各模块、绑定事件、初始化 |


**清理 local 模式代码**：

- 移除 `ENV_CONFIG.local` 配置项
- 移除 `mode: 'local' | 'cloud'` 类型和 `currentMode` 状态
- 移除 `connect()` 中的 local 分支（channel join）
- 移除 `renderMcpConfig()` 和 `getConfigText()` 中的 local 分支（npx 命令）
- 移除 `LOCAL_RELAY_URL`、`DEFAULT_CHANNEL_ID` 变量
- 移除 `switchEnv()` 中 `currentMode === 'local'` 分支
- 移除 `getWsUrl()` 中 local 分支
- 更新 `index.html`：移除 `data-env="local"` 的环境切换按钮
- 更新 CSS：移除 `.env-tab.active.local-active` 样式
- 更新 `manifest.json`：移除 `devAllowedDomains` 中的 `localhost:3055` 和 `127.0.0.1:3088`（旧 relay 端口），保留 `localhost:3000`

## 实现注意事项

### 性能

- enum 改 const 对象：运行时零开销，减少编译产物（enum 编译为 IIFE，const 对象为普通字面量）
- plugin ui-src 引入 shared：Vite tree-shaking 仅保留使用的常量，增加约 1-2KB
- 模块拆分不影响产物（Vite `inlineDynamicImports: true` 打包成单文件）

### 向后兼容

- `CommandType.BATCH_DESIGN` 等属性访问方式完全保持
- `createVibeDesignServer()` API 不变
- Plugin 构建产物格式不变（dist/code.js + dist/ui.html + manifest.json）

### 风险控制

- 目录移动通过 `git mv` 保留 git 历史
- enum 迁移采用同名值对象 + 同名类型导出，消费方零改动
- 每步完成后运行 `turbo build` + `turbo typecheck` 验证

## 架构设计

### 优化后目录结构

```
figma-pilot/
├── packages/
│   ├── shared/              ← 协议 + 类型（as const）+ 常量（可被 import 的库）
│   └── mcp-server/          ← MCP 工具定义引擎（纯定义，无 fs/os，可被 import 的库）
├── apps/
│   ├── server/              ← NestJS 服务（dev: localhost:3000 / prod: Railway）
│   └── figma-plugin/        ← Figma 插件端（独立构建产物，交付 Figma 运行时）
│   └── mastergo-plugin/     ← [未来] MasterGo 插件端
├── turbo.json
├── package.json
└── railway.json
```

### 优化后依赖关系

```mermaid
graph TD
    subgraph "packages/ 可 import 的库"
        SHARED["@vibe-design/shared<br/>协议 + 类型 + 常量"]
        MCP["@vibe-design/mcp-server<br/>MCP 工具定义引擎"]
    end

    subgraph "apps/ 独立运行的端"
        SERVER["apps/server<br/>NestJS 服务<br/>dev: localhost:3000<br/>prod: Railway"]
        FIGMA["apps/figma-plugin<br/>Figma 插件"]
        MASTERGO["apps/mastergo-plugin<br/>[未来] MasterGo 插件"]
    end

    MCP --> SHARED
    FIGMA -.->|"Vite 构建内联"| SHARED
    SERVER --> SHARED
    SERVER --> MCP
    MASTERGO -.->|"[未来]"| SHARED
```

### 优化后数据流

```mermaid
sequenceDiagram
    participant AI as AI Agent (Cursor等)
    participant APP as apps/server (NestJS)
    participant MCP as mcp-server
    participant RELAY as RelayGateway (WS)
    participant UI as Figma Plugin UI
    participant CODE as Plugin code.ts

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
tsup.config.ts                    # [DELETE] 根目录废弃构建配置
```

### 移动/重命名的文件

```
apps/cloud/       → apps/server/         # [MOVE] NestJS 服务，包名改为 @vibe-design/server
packages/plugin/  → apps/figma-plugin/   # [MOVE] Figma 插件，包名改为 @vibe-design/figma-plugin
```

### 修改的文件

```
packages/shared/src/
└── types.ts                              # [MODIFY] CommandType 和 FigmaNodeType 从 enum 改为 as const 对象 + 推导类型

packages/mcp-server/src/
├── tool-presets.ts                       # [MODIFY] 移除 getLocalTools/saveToTempFile 及 fs/os 依赖，getCloudTools 重命名为 getTools
├── index.ts                              # [MODIFY] 导出 getTools 替代 getLocalTools + getCloudTools
├── create-server.ts                      # [MODIFY] 更新注释和 CreateServerOptions 的 JSDoc
└── command-sender.ts                     # [MODIFY] 更新注释中的 apps/cloud → apps/server

apps/server/                              # [MODIFY] 移动后
├── package.json                          # [MODIFY] name → @vibe-design/server，description 更新
├── Dockerfile                            # [MODIFY] 14 处 apps/cloud → apps/server
├── README.md                             # [MODIFY] apps/cloud → apps/server 引用更新
└── src/mcp/mcp.service.ts                # [MODIFY] getCloudTools → getTools，cloudTools → tools

apps/figma-plugin/                        # [MODIFY] 移动后
├── package.json                          # [MODIFY] name → @vibe-design/figma-plugin，添加 shared 依赖
├── manifest.json                         # [MODIFY] 移除 devAllowedDomains 中旧 relay 端口
├── scripts/build.js                      # [DELETE] 遗留构建脚本
├── index.html                            # [MODIFY] 移除 local 环境按钮
└── ui-src/
    ├── main.ts                           # [MODIFY] 拆分后仅保留入口（约50行）
    ├── config.ts                         # [NEW] 环境配置（development/production）、从 shared 导入常量
    ├── state.ts                          # [NEW] 全局状态变量及重置函数
    ├── ws-manager.ts                     # [NEW] WebSocket 连接/断开/重连/心跳/消息分发
    ├── token-manager.ts                  # [NEW] Token 获取/验证/localStorage 持久化
    ├── ui-renderer.ts                    # [NEW] DOM 操作、状态指示灯、MCP 配置、环境切换 UI
    ├── message-bridge.ts                 # [NEW] code.ts ↔ WebSocket 消息桥接
    └── styles/index.css                  # [MODIFY] 移除 .env-tab.active.local-active 样式

railway.json                              # [MODIFY] apps/cloud → apps/server
package.json                              # [MODIFY] 移除 build:relay/build:local，更新 build:cloud/build:plugin 的 filter
README.md                                 # [MODIFY] 重写架构说明，移除 local 模式文档
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在删除和移动操作前，全量搜索 `apps/local`、`packages/relay`、`src/`、`apps/cloud`、`packages/plugin` 的所有引用点，确保无遗漏依赖
- Expected outcome: 准确定位所有需要修改的文件及行号，保证重构安全

### Skill

- **openspec-propose**
- Purpose: 将最终架构优化方案记录为正式的 OpenSpec 变更提案，替换旧的 cloud-monorepo-migration 提案
- Expected outcome: 生成包含设计文档和任务列表的完整变更提案，便于跟踪实施进度