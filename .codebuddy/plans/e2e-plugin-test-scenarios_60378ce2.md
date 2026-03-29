---
name: e2e-plugin-test-scenarios
overview: 新建 packages/plugin-tests 独立包，通信层依赖注入，全部测试逻辑与 UI 层解耦；ui-src 中仅保留薄胶水层注入 postMessage 实现并调用 runner。
todos:
  - id: create-package
    content: "创建 packages/plugin-tests 包骨架: package.json, tsconfig.json, tsup.config.ts, src/types.ts(Transport/TestLogger/TestCase等接口), src/helpers.ts(从旧文件迁移genId/errorMsg/summarizeData/cmdTest并改为接收transport参数)"
    status: completed
  - id: create-e2e-helpers-and-l1l2
    content: 创建 src/e2e-helpers.ts(e2eTest工厂/collectNodeIds/cleanupNodes), 迁移 L1/L2 测试到 src/tests/l1-direct.ts 和 src/tests/l2-commands.ts(改用 Transport 接口)
    status: completed
    dependencies:
      - create-package
  - id: e2e-logo-dashboard
    content: 实现 src/tests/e2e-logo.ts(Logo 设计场景) 和 src/tests/e2e-dashboard.ts(Dashboard UI 场景)
    status: completed
    dependencies:
      - create-e2e-helpers-and-l1l2
  - id: e2e-poster-audit
    content: 实现 src/tests/e2e-poster.ts(海报+变体, 覆盖 I/C/U/M/R/D + FIND_EMPTY_SPACE) 和 src/tests/e2e-audit.ts(设计审查, 覆盖 EDITOR_STATE/VIEWPORT/SEARCH/REPLACE)
    status: completed
    dependencies:
      - create-e2e-helpers-and-l1l2
  - id: e2e-tokens
    content: 实现 src/tests/e2e-tokens.ts(Token 系统, SET/GET_VARIABLES 完整生命周期 + MasterGo NOT_SUPPORTED 兼容)
    status: completed
    dependencies:
      - create-e2e-helpers-and-l1l2
  - id: integrate-glue
    content: 创建 src/index.ts 入口, 重写 apps/figma-plugin/ui-src/api-tester.ts 为薄胶水层, 修改 apps/figma-plugin/package.json 添加依赖, 验证 DevToolbar.tsx import 正常和 lint 无错误
    status: completed
    dependencies:
      - e2e-logo-dashboard
      - e2e-poster-audit
      - e2e-tokens
---

## 用户需求

将现有单文件测试模块 `api-tester.ts` 重构为独立的 `packages/plugin-tests` 包（方案 B），通信层通过依赖注入，使测试逻辑与浏览器环境完全解耦。

## 产品概述

创建 `@vibe-design/plugin-tests` 独立包，包含全部 L1/L2 管道测试和 5 个真实设计师工作流 E2E 测试。UI 层仅保留一个薄胶水文件，注入 postMessage 实现后调用包的 runner。两个插件（Figma / MasterGo）共享同一份 UI 代码，天然兼容。

## 核心功能

- 架构重构：将 442 行 `api-tester.ts` 拆分到 `packages/plugin-tests` 独立包，通信层通过 `Transport` 接口注入
- Logo 设计：用图形组合 Logo，调样式，截图预览，导出 PNG/SVG
- Dashboard UI：创建多层嵌套布局，搜索节点，检查布局树，查看样式组件，截图
- 活动海报 + 变体：创建海报，找画布空间，复制变体，修改/移动/替换元素
- 设计审查：查编辑器状态，聚焦视口，搜索颜色圆角值，批量替换不规范值
- 设计系统 Token：创建变量集合，定义变量，更新，验证，删除，MasterGo 自动跳过

## 技术栈

- 语言: TypeScript（strict mode，ES2022 target）
- 包管理: npm workspaces + Turborepo
- 构建: tsup（与 packages/shared 一致）
- 通信: postMessage 桥接（通过 Transport 接口抽象，由调用方注入）
- 打包: Vite bundler（moduleResolution: bundler）

## 实现方案

### 核心策略

创建 `packages/plugin-tests` 独立包，将所有测试逻辑从 `apps/figma-plugin/ui-src/api-tester.ts` 迁移过去。通过 `Transport` 接口抽象通信层（`sendDirect` / `sendCommand`），使包本身零浏览器依赖。UI 侧保留一个薄胶水文件（约 60 行），实现 Transport 接口（基于 `parent.postMessage` / `window.addEventListener`），然后调用包的 `runAllTests()`。

### 关键技术决策

1. **Transport 接口（依赖注入核心）**: 抽象两个通信原语 `sendDirect()` 和 `sendCommand()`，包内所有测试通过 Transport 发送消息，不直接访问 `window` / `parent`。这使得测试逻辑可以在任何提供 Transport 实现的环境中运行。

2. **包引用方式**: `packages/plugin-tests/package.json` 中 `name: "@vibe-design/plugin-tests"`，`apps/figma-plugin/package.json` 的 `devDependencies` 添加 `"@vibe-design/plugin-tests": "*"`。现有 monorepo workspaces 配置 `["packages/*", "apps/*"]` 已支持自动解析。

3. **构建配置**: 与 `packages/shared` 保持一致，使用 tsup 构建，`format: ['esm']`，`dts: true`。Turborepo `dependsOn: ["^build"]` 确保构建顺序正确。但考虑到 Vite bundler 的 `moduleResolution: bundler` 和 monorepo 本地引用，也可以直接引用 TS 源码（通过 `exports` 字段指向 `src/index.ts`），跳过中间构建步骤。采用 tsup 构建方式以保持与 shared 包一致。

4. **e2eTest 工厂函数**: 封装多步骤测试模式。接收 name 和 async runner，runner 内通过 `step()` 回调逐步记录结果。每步返回 `{ passed, detail }` 不抛异常，确保后续步骤和清理可继续。runner 返回 `cleanupIds: string[]`，e2eTest 在 finally 中逐个通过 BATCH_DESIGN `D()` 删除。

5. **节点清理**: 所有 E2E 测试节点创建在远端坐标 `x:99999`，`cleanupNodes()` 容错删除，单个 `D()` 失败不影响其他。

6. **MasterGo 兼容**: Token 场景检测 `NOT_SUPPORTED` 错误码，整个场景 gracefully skip 并标记 passed。

7. **超时策略**: 普通 sendCommand 10s，EXPORT_NODES 15s。

### API 覆盖矩阵

| 场景 | 覆盖的 API |
| --- | --- |
| Logo 设计 | BATCH_DESIGN(I/U/D), GET_SCREENSHOT, EXPORT_NODES(PNG+SVG) |
| Dashboard UI | BATCH_DESIGN(I/D), BATCH_GET, SNAPSHOT_LAYOUT, GET_LOCAL_STYLES, GET_LOCAL_COMPONENTS, GET_SCREENSHOT |
| 海报+变体 | BATCH_DESIGN(I/C/U/M/R/D), FIND_EMPTY_SPACE_ON_CANVAS |
| 设计审查 | BATCH_DESIGN(I/D), GET_EDITOR_STATE, SET_VIEWPORT, SEARCH_ALL_UNIQUE_PROPERTIES, REPLACE_ALL_MATCHING_PROPERTIES |
| Token 系统 | SET_VARIABLES, GET_VARIABLES |


## 实现注意事项

- `DevToolbar.tsx` 的 `import { runApiTests } from '../api-tester'` 路径不变，胶水文件保持 `api-tester.ts` 文件名
- 胶水层导出签名 `{ runApiTests, ApiTestContext }` 完全不变
- runner 统计更新为 `Tests: 23 (4 direct + 14 commands + 5 e2e)`
- E2E 步骤日志用缩进前缀区分
- tsup 构建中 `platform: 'neutral'`（非 node 非 browser），因为包本身不依赖任何平台 API

## 架构设计

```mermaid
graph TD
    subgraph "packages/plugin-tests"
        T[types.ts<br/>Transport / TestCase / E2EStep]
        H[helpers.ts<br/>genId / cmdTest / summarizeData]
        EH[e2e-helpers.ts<br/>e2eTest / collectNodeIds / cleanupNodes]
        L1[tests/l1-direct.ts<br/>4 direct tests]
        L2[tests/l2-commands.ts<br/>14 command tests]
        E1[tests/e2e-logo.ts]
        E2[tests/e2e-dashboard.ts]
        E3[tests/e2e-poster.ts]
        E4[tests/e2e-audit.ts]
        E5[tests/e2e-tokens.ts]
        IDX[index.ts<br/>runAllTests]
    end

    subgraph "apps/figma-plugin/ui-src"
        AT[api-tester.ts<br/>thin glue: postMessage Transport]
        DT[DevToolbar.tsx]
    end

    T --> H
    T --> EH
    H --> EH
    H --> L1
    H --> L2
    EH --> E1
    EH --> E2
    EH --> E3
    EH --> E4
    EH --> E5
    L1 --> IDX
    L2 --> IDX
    E1 --> IDX
    E2 --> IDX
    E3 --> IDX
    E4 --> IDX
    E5 --> IDX
    IDX --> AT
    AT --> DT
```

## 目录结构

```
packages/plugin-tests/                  # [NEW] 独立测试包 @vibe-design/plugin-tests
  package.json                          # [NEW] name: @vibe-design/plugin-tests, type: module
                                        #   依赖: 无运行时依赖; devDependencies: tsup, typescript
  tsconfig.json                         # [NEW] 与 packages/shared 一致, target ES2022, moduleResolution bundler
  tsup.config.ts                        # [NEW] 与 packages/shared 一致, format esm, dts true, platform neutral
  src/
    index.ts                            # [NEW] 入口: 导出 runAllTests(), 导出全部类型
                                        #   从 tests/ 各模块收集 TestCase[], 合并后顺序执行
                                        #   输出分类统计 L1/L2/E2E
    types.ts                            # [NEW] 共享类型: Transport, TestLogger, TestResult, TestCase,
                                        #   E2EStep, StepFn. 零依赖.
    helpers.ts                          # [NEW] 通用工具: genId(), errorMsg(), summarizeData(),
                                        #   cmdTest() 工厂. 通过 Transport 参数发送命令.
    e2e-helpers.ts                      # [NEW] E2E 工具: e2eTest() 工厂(含 step 回调/try-finally 清理),
                                        #   collectNodeIds(), cleanupNodes(). 依赖 helpers + types.
    tests/
      l1-direct.ts                      # [NEW] 从旧文件迁移 4 个 L1 测试, 使用 Transport.sendDirect
      l2-commands.ts                    # [NEW] 从旧文件迁移 14 个 L2 测试, 使用 cmdTest(transport, ...)
      e2e-logo.ts                       # [NEW] Logo 设计: I(frame+rect+ellipse+star+text) U D
                                        #   GET_SCREENSHOT EXPORT_NODES(PNG+SVG)
      e2e-dashboard.ts                  # [NEW] Dashboard UI: I(10 节点嵌套布局) BATCH_GET
                                        #   SNAPSHOT_LAYOUT GET_LOCAL_STYLES GET_LOCAL_COMPONENTS
                                        #   GET_SCREENSHOT D
      e2e-poster.ts                     # [NEW] 海报+变体: I(8 节点) FIND_EMPTY_SPACE C U M R D
                                        #   覆盖全部 6 种 DSL 操作
      e2e-audit.ts                      # [NEW] 设计审查: I GET_EDITOR_STATE SET_VIEWPORT
                                        #   SEARCH_ALL_UNIQUE_PROPERTIES
                                        #   REPLACE_ALL_MATCHING_PROPERTIES D
      e2e-tokens.ts                     # [NEW] Token 系统: SET_VARIABLES GET_VARIABLES
                                        #   create/update/delete lifecycle
                                        #   MasterGo NOT_SUPPORTED gracefully skip

apps/figma-plugin/ui-src/
  api-tester.ts                         # [REWRITE] 薄胶水层(约 60 行):
                                        #   实现 Transport 接口(postMessage 桥接),
                                        #   调用 @vibe-design/plugin-tests 的 runAllTests(),
                                        #   导出 { runApiTests, ApiTestContext }(签名不变)
apps/figma-plugin/
  package.json                          # [MODIFY] devDependencies 添加 "@vibe-design/plugin-tests": "*"
```

## 关键代码结构

```typescript
/** packages/plugin-tests/src/types.ts */
export interface Transport {
  sendDirect(
    message: Record<string, unknown>,
    responseType: string,
    timeoutMs?: number,
  ): Promise<Record<string, unknown>>;

  sendCommand(
    command: string,
    params?: Record<string, unknown>,
    timeoutMs?: number,
  ): Promise<{
    success: boolean;
    data?: unknown;
    error?: { code: string; message: string };
  }>;

  /** 发送无响应消息(如 resize) */
  postMessage(message: Record<string, unknown>): void;
}

export interface TestLogger {
  log: (msg: string, cls?: string) => void;
}

export interface TestResult {
  name: string;
  passed: boolean;
  duration: number;
  detail?: string;
}

export type TestCase = (
  transport: Transport,
  logger: TestLogger,
) => Promise<TestResult>;
```

```typescript
/** packages/plugin-tests/src/index.ts (签名) */
export async function runAllTests(
  transport: Transport,
  logger: TestLogger,
): Promise<void>;

export type { Transport, TestLogger, TestCase, TestResult, E2EStep };
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在实现各 todo 时验证旧 api-tester.ts 的精确代码边界和 packages/shared 的构建配置细节，确保新包配置正确
- Expected outcome: 获取精确的代码行号范围和构建配置参数

### MCP

- **design-pilot-mg**
- Purpose: 验证 E2E 测试场景的 DSL 语法和 API 参数格式与实际插件规范一致
- Expected outcome: 确保 BATCH_DESIGN DSL、EXPORT_NODES 参数等与 MCP 工具规范匹配