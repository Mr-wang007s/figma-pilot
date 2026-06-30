---
name: e2e-plugin-test-scenarios
overview: 将 api-tester.ts 重构为模块化架构 api-tester/ 目录，然后新增 5 个真实设计师工作流 E2E 测试，覆盖全部 14 个 L2 命令。
todos:
  - id: add-e2e-helpers
    content: 创建 api-tester/ 目录结构，新建 types.ts、helpers.ts、e2e-helpers.ts 三个基础模块（从旧文件提取类型和工具函数）
    status: pending
  - id: e2e-logo-dashboard
    content: 迁移 L1/L2 测试到 tests/l1-direct.ts 和 tests/l2-commands.ts，并实现 e2e-logo.ts（Logo 设计）和 e2e-dashboard.ts（Dashboard UI）
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-poster-audit
    content: 实现 tests/e2e-poster.ts（海报加变体，覆盖 I/C/U/M/R/D + FIND_EMPTY_SPACE）和 tests/e2e-audit.ts（设计审查，覆盖 EDITOR_STATE + VIEWPORT + SEARCH/REPLACE PROPERTIES）
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-tokens
    content: 实现 tests/e2e-tokens.ts（Token 系统，SET/GET_VARIABLES 完整生命周期 + MasterGo NOT_SUPPORTED 兼容）
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: integrate-runner
    content: 创建 api-tester/index.ts 入口汇总所有测试，删除旧 api-tester.ts，验证 DevToolbar.tsx import 正常、lint 无错误
    status: pending
    dependencies:
      - e2e-logo-dashboard
      - e2e-poster-audit
      - e2e-tokens
---

## 产品概述

将现有的单文件测试模块 `api-tester.ts` 重构为可扩展的模块化目录结构，并在此架构上新增 5 个模拟设计师真实工作流的 E2E 集成测试场景。

## 核心功能

1. **架构重构** -- 将 `api-tester.ts`（442 行）拆分为 `api-tester/` 目录，按类型、工具函数、L1 测试、L2 测试、E2E 测试独立模块化，每个新增场景只需新增一个文件
2. **Logo 设计** -- 用基础图形组合 Logo，调整样式，预览截图，导出 PNG/SVG 交付
3. **Dashboard UI 页面** -- 创建完整多层嵌套布局，搜索节点结构，检查布局树，查看样式与组件，截图预览
4. **活动海报加变体** -- 创建海报，找画布空间，复制做变体，修改/移动/替换元素，比较两版
5. **设计审查** -- 查看编辑器状态，聚焦视口，搜索所有颜色与圆角值，批量替换不规范值
6. **建立设计系统 Token** -- 创建变量集合，定义多种类型变量，更新，验证，删除，MasterGo 自动跳过

所有 14 个 L2 命令和 6 种 DSL 操作类型（I/U/C/M/R/D）完整覆盖，对外导出接口不变。

## 技术栈

- 语言: TypeScript（strict mode）
- 打包: Vite bundler（moduleResolution: bundler，支持目录 index.ts 自动解析）
- 通信: postMessage 桥接（UI iframe 与 Plugin Sandbox）
- 现有依赖: 无第三方依赖，纯原生 API

## 实现方案

### 核心策略

将单文件 `api-tester.ts` 重构为 `api-tester/` 目录，按职责拆分为类型定义、通信工具、测试用例三层。对外导出接口 `{ runApiTests, ApiTestContext }` 保持不变，`DevToolbar.tsx` 的 `import { runApiTests } from '../api-tester'` 无需修改（bundler moduleResolution 自动解析 `api-tester/index.ts`）。

### 关键技术决策

1. **目录替换文件**: 删除 `api-tester.ts`，创建 `api-tester/` 目录。Vite bundler 的 moduleResolution 会将 `'../api-tester'` 解析到 `api-tester/index.ts`，所有消费方 import 路径零改动。

2. **模块划分原则**:

- `types.ts` — 共享接口（ApiTestContext, TestResult, TestCase, E2EStep），零依赖
- `helpers.ts` — L1/L2 通信原语（sendDirect, sendCommand, genId, errorMsg, summarizeData, cmdTest），仅依赖 types
- `e2e-helpers.ts` — E2E 专用工具（e2eTest 工厂函数, collectNodeIds, cleanupNodes），依赖 helpers + types
- `tests/*.ts` — 每个文件导出 `TestCase[]`，各场景完全独立，新增场景只需加文件并在 index 注册

3. **e2eTest 工厂函数**: 封装多步骤测试模式。接收 name 和 async runner，runner 内通过 `step()` 回调逐步记录结果，每步返回 `{ passed, detail }` 不抛异常。工厂自动处理计时、步骤日志缩进输出、try/finally 清理。runner 返回 `cleanupIds: string[]`，e2eTest 在 finally 中逐个通过 BATCH_DESIGN `D()` 删除。

4. **节点清理**: 所有 E2E 测试节点创建在远端坐标 `x:99999`，通过 `cleanupNodes()` 容错删除。单个 `D()` 失败不影响其他清理。

5. **nodeId 追踪**: `collectNodeIds(data)` 从 BATCH_DESIGN 响应的 `results[].nodeId` 提取真实 ID，用于后续命令。

6. **MasterGo 兼容**: Token 场景检测 `NOT_SUPPORTED` 错误码，整个场景 gracefully skip。

7. **超时策略**: 普通 sendCommand 10s，EXPORT_NODES 15s。

### API 覆盖矩阵

| 场景 | 覆盖的 API |
| --- | --- |
| Logo 设计 | BATCH_DESIGN(I/U/D), GET_SCREENSHOT, EXPORT_NODES(PNG+SVG) |
| Dashboard UI | BATCH_DESIGN(I/D), BATCH_GET, SNAPSHOT_LAYOUT, GET_LOCAL_STYLES, GET_LOCAL_COMPONENTS, GET_SCREENSHOT |
| 海报加变体 | BATCH_DESIGN(I/C/U/M/R/D), FIND_EMPTY_SPACE_ON_CANVAS |
| 设计审查 | BATCH_DESIGN(I/D), GET_EDITOR_STATE, SET_VIEWPORT, SEARCH_ALL_UNIQUE_PROPERTIES, REPLACE_ALL_MATCHING_PROPERTIES |
| Token 系统 | SET_VARIABLES, GET_VARIABLES |


## 实现注意事项

- 删除旧文件前确保新 `api-tester/index.ts` 导出签名完全一致
- `DevToolbar.tsx` 的 import 路径 `'../api-tester'` 不需要修改
- 每个 tests 文件导出的是 `TestCase[]` 数组，index.ts 用 `...spread` 合并
- runner 统计从 `Tests: 18 (4 direct + 14 commands)` 更新为 `Tests: 23 (4 direct + 14 commands + 5 e2e)`
- E2E 步骤日志用 `   ` 缩进前缀

## 目录结构

```
apps/figma-plugin/ui-src/
  api-tester.ts                     # [DELETE] 旧单文件，拆分到目录中
  api-tester/                       # [NEW] 模块化测试目录
    index.ts                        # [NEW] 入口文件。汇总所有测试模块，导出 runApiTests() 和 ApiTestContext。
                                    #   从 tests/ 各模块收集 TestCase[]，合并为 allTests 数组，
                                    #   runner 顺序执行并输出分类统计（L1/L2/E2E）。
    types.ts                        # [NEW] 共享类型定义。ApiTestContext, TestResult, TestCase, E2EStep, StepFn。
                                    #   零依赖，被所有其他模块引用。
    helpers.ts                      # [NEW] L1/L2 通信工具函数。从旧 api-tester.ts 迁移：
                                    #   sendDirect(), sendCommand(), genId(), errorMsg(),
                                    #   summarizeData(), cmdTest() 工厂函数。
    e2e-helpers.ts                  # [NEW] E2E 专用工具。e2eTest() 工厂函数（含 step 回调、
                                    #   try/finally 清理、步骤日志输出），collectNodeIds(),
                                    #   cleanupNodes()。依赖 helpers.ts + types.ts。
    tests/                          # [NEW] 测试用例目录，每个文件导出 TestCase[]
      l1-direct.ts                  # [NEW] L1 直接消息测试（4个）。从旧文件迁移：
                                    #   heartbeat-ping, get-editor-info, resize, get-user-id。
      l2-commands.ts                # [NEW] L2 命令管道测试（14个）。从旧文件迁移：
                                    #   全部 14 个 cmdTest() 定义。
      e2e-logo.ts                   # [NEW] Logo 设计场景。BATCH_DESIGN 创建图形组合 Logo
                                    #   (frame+rect+ellipse+star+text)，U 调整样式，
                                    #   GET_SCREENSHOT 预览，EXPORT_NODES PNG+SVG 导出，D 清理。
      e2e-dashboard.ts              # [NEW] Dashboard UI 场景。BATCH_DESIGN 创建 10 节点嵌套布局，
                                    #   BATCH_GET 搜索+读取，SNAPSHOT_LAYOUT 验证布局树，
                                    #   GET_LOCAL_STYLES+GET_LOCAL_COMPONENTS 查看样式组件，
                                    #   GET_SCREENSHOT 截图，D 清理。
      e2e-poster.ts                 # [NEW] 海报加变体场景。BATCH_DESIGN I 创建海报 8 节点，
                                    #   FIND_EMPTY_SPACE 找空间，C 复制变体，U 修改颜色文字，
                                    #   M 移动排列，R 替换元素，D 清理。覆盖全部 6 种 DSL 操作。
      e2e-audit.ts                  # [NEW] 设计审查场景。BATCH_DESIGN I 创建含不同属性的测试节点，
                                    #   GET_EDITOR_STATE 查看状态，SET_VIEWPORT 聚焦，
                                    #   SEARCH_ALL_UNIQUE_PROPERTIES 搜索，
                                    #   REPLACE_ALL_MATCHING_PROPERTIES 替换，再搜索验证，D 清理。
      e2e-tokens.ts                 # [NEW] Token 系统场景。SET_VARIABLES 创建 collection+变量，
                                    #   GET_VARIABLES 验证，更新值，再验证，删除全部，确认清空。
                                    #   MasterGo NOT_SUPPORTED 自动跳过。
```

## 关键代码结构

```typescript
/** types.ts -- 共享接口 */
export interface ApiTestContext {
  log: (msg: string, cls?: string) => void;
}
export interface TestResult {
  name: string;
  passed: boolean;
  duration: number;
  detail?: string;
}
export type TestCase = (ctx: ApiTestContext) => Promise<TestResult>;
export interface E2EStep {
  step: string;
  passed: boolean;
  detail?: string;
}
export type StepFn = (
  name: string,
  fn: () => Promise<{ passed: boolean; detail?: string }>,
) => Promise<void>;
```

```typescript
/** e2e-helpers.ts -- E2E 工厂函数签名 */
export function e2eTest(
  name: string,
  runner: (step: StepFn) => Promise<string[]>,
): TestCase;
export function collectNodeIds(data: unknown): string[];
export function cleanupNodes(ids: string[]): Promise<void>;
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在实现各 todo 时验证旧 api-tester.ts 的精确代码边界（函数起止行号），确保拆分迁移不遗漏
- Expected outcome: 获取每个函数/测试定义的精确行号范围，用于准确拆分

### MCP

- **design-pilot-mg**
- Purpose: 验证 E2E 测试场景的 DSL 语法和 API 参数格式与实际插件规范一致
- Expected outcome: 确保 BATCH_DESIGN DSL、EXPORT_NODES 参数等与 MCP 工具规范匹配