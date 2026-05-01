---
name: e2e-plugin-test-scenarios
overview: 在现有 18 个管道测试之后，新增 7 个端到端集成测试场景，覆盖全部 14 个 L2 命令 + 5 个 L1 直接消息类型，构建真实设计工作流作为 AI 迭代的回归测试基准。
todos:
  - id: add-e2e-helpers
    content: "在 api-tester.ts 中新增 E2E 基础设施: e2eTest 工厂函数、collectNodeIds、cleanupNodes helpers"
    status: pending
  - id: e2e-ui-and-poster
    content: 实现场景1 Complete UI Layout 和场景2 Poster Design 两个 BATCH_DESIGN 密集型 E2E 测试
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-crud
    content: "实现场景3 CRUD Lifecycle: 多批次串行 I/U/BATCH_GET/C/M/R/D 全操作覆盖"
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-vars-editor-export
    content: 实现场景4 Variables Lifecycle 和场景5 Editor+Viewport+Export 测试（含 MasterGo NOT_SUPPORTED 兼容）
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-styles-props-canvas
    content: 实现场景6 Styles+Components 和场景7 Property Search+Replace+Canvas Space 测试
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: integrate-runner
    content: 注册全部 7 个 E2E 测试到 allTests，更新 runner 统计信息为 L1+L2+E2E 分类计数
    status: pending
    dependencies:
      - e2e-ui-and-poster
      - e2e-crud
      - e2e-vars-editor-export
      - e2e-styles-props-canvas
---

## 产品概述

在现有 18 个管道测试（4 direct + 14 commands）基础上，扩展为 7 个端到端（E2E）集成测试场景，覆盖全部 14 个 L2 Plugin API，构建真实设计场景进行功能验证，作为 AI 驱动设计迭代的回归测试基准。

## 核心场景

1. **[E2E] Complete UI Layout** — BATCH_DESIGN 创建 10 节点多层嵌套 UI 布局，BATCH_GET 搜索+读取验证节点结构，SNAPSHOT_LAYOUT 验证布局树，GET_SCREENSHOT 截图确认，最后清理
2. **[E2E] Poster Design** — BATCH_DESIGN 创建包含文字、矩形、椭圆、填色的海报，BATCH_GET 验证结构，最后清理
3. **[E2E] CRUD Lifecycle** — 串行执行 Insert/Update/BatchGet验证/Copy/Move/Replace/Delete，覆盖全部 6 种 DSL 操作类型（IMG 除外），每步中间验证
4. **[E2E] Variables Lifecycle** — SET_VARIABLES 创建 collection 和 COLOR/FLOAT/STRING 变量，GET_VARIABLES 验证，更新，再验证，删除，确认清空；MasterGo 平台 gracefully skip
5. **[E2E] Editor & Viewport & Export** — GET_EDITOR_STATE 获取编辑器状态，SET_VIEWPORT 聚焦到节点+设置 x/y/zoom，EXPORT_NODES 导出 PNG/SVG 格式，最后清理
6. **[E2E] Styles & Components** — 创建 COMPONENT 节点，GET_LOCAL_STYLES 验证样式结构，GET_LOCAL_COMPONENTS 验证组件发现，最后清理
7. **[E2E] Property Search & Canvas Space** — 创建含不同属性的子节点，SEARCH_ALL_UNIQUE_PROPERTIES 搜索唯一属性值，REPLACE_ALL_MATCHING_PROPERTIES 批量替换验证，FIND_EMPTY_SPACE_ON_CANVAS 查找空间，最后清理

全部 14 个 L2 API 覆盖完整，每个场景通过 try/finally 保证节点清理，测试结果输出到 ACTIVITY 日志面板。

## 技术栈

- 语言: TypeScript
- 通信: postMessage 桥接（UI iframe 与 Plugin Sandbox）
- 现有基础: `sendDirect()`, `sendCommand()`, `cmdTest()`, `summarizeData()` helpers
- 修改文件: `apps/figma-plugin/ui-src/api-tester.ts`

## 实现方案

### 核心策略

在现有 `api-tester.ts` 中新增 E2E 集成测试层，与 L1/L2 管道测试并列。每个 E2E 测试是多步骤串行流程，内部复用 `sendCommand()` 执行多个命令并对返回数据做断言。

### 关键技术决策

1. **E2E 工厂函数 `e2eTest()`**: 封装多步骤测试模式，接收 name 和 async runner 函数，runner 返回 `{ steps, nodeIdsToCleanup }`,工厂函数自动处理计时、日志输出、try/finally 清理。

2. **节点清理机制**: 每个 E2E 测试在远端坐标（x:99999, y:50000+offset）创建节点。收集所有 nodeId，无论成功失败，在 finally 中通过 BATCH_DESIGN `D()` 操作逐个删除。单个 `D()` 失败不影响其他清理。

3. **步骤级结果收集**: 每步通过 `addStep(name, fn)` 模式记录，fn 返回 `{ passed, detail }`。断言失败不抛异常，只记录失败信息，确保后续步骤和清理可继续执行。

4. **nodeId 提取**: 从 BATCH_DESIGN 响应的 `results` 数组中提取 `nodeId`，用于后续 BATCH_GET/SNAPSHOT_LAYOUT/GET_SCREENSHOT/EXPORT_NODES 等需要真实 nodeId 的命令。

5. **MasterGo 兼容**: 场景4（Variables）检测 `NOT_SUPPORTED` 错误码，标记为 passed 并显示 "Skipped"。场景6 中 COMPONENT 创建在 MasterGo 上行为一致（`mg.createComponent()`），无需特殊处理。

6. **超时策略**: 单个 sendCommand 保持 10s 超时，EXPORT_NODES 等重操作使用 15s。

### 实现细节

#### E2E Helper 接口

```typescript
interface E2EStep {
  step: string;
  passed: boolean;
  detail?: string;
}

/** 从 BATCH_DESIGN 响应提取所有 nodeId */
function collectNodeIds(data: unknown): string[];

/** 批量删除节点,容错处理 */
async function cleanupNodes(ids: string[]): Promise<void>;

/** E2E 测试工厂 */
function e2eTest(
  name: string,
  runner: () => Promise<{ steps: E2EStep[]; cleanupIds: string[] }>,
): TestCase;
```

#### 7 个场景的 DSL / 参数设计

**场景1 UI 布局** (~10 ops):

```
root=I(document,{type:"frame",name:"__e2e_ui__",width:800,height:600,x:99999,y:50000,layoutMode:VERTICAL})
header=I(root,{type:"frame",name:"Header",width:800,height:60,fills:[...]})
headerTitle=I(header,{type:"text",name:"HeaderTitle",content:"Dashboard",fontSize:24})
body=I(root,{type:"frame",name:"Body",width:800,height:480,layoutMode:HORIZONTAL})
sidebar=I(body,{type:"frame",name:"Sidebar",width:200,height:480})
sideItem=I(sidebar,{type:"text",name:"NavItem",content:"Menu",fontSize:14})
content=I(body,{type:"frame",name:"Content",width:600,height:480})
contentText=I(content,{type:"text",name:"ContentText",content:"Main Content",fontSize:16})
footer=I(root,{type:"frame",name:"Footer",width:800,height:60})
footerText=I(footer,{type:"text",name:"FooterText",content:"2026 Pilot",fontSize:12})
```

**场景3 CRUD** (分多批次):

- 批次1: I 创建 root + child
- 批次2: U 更新属性 (通过 nodeId)
- 中间: BATCH_GET 验证
- 批次3: C 复制 (通过 nodeId)
- 批次4: M 移动 (通过 nodeId)
- 批次5: R 替换 (通过 nodeId)
- 批次6: D 删除全部

**场景5 Export**: EXPORT_NODES 参数为 `{ nodeId, format: 'PNG', scale: 1 }` 和 `{ nodeId, format: 'SVG' }`

**场景7 Property**: SEARCH 参数 `{ parentIds: [rootId], properties: ['fillColor','cornerRadius'] }`，REPLACE 参数 `{ parentIds: [rootId], properties: { cornerRadius: [{ from: '8', to: '16' }] } }`

#### Runner 统计更新

runner 输出从 `Tests: 18 (4 direct + 14 commands)` 更新为 `Tests: 25 (4 direct + 14 commands + 7 e2e)`，E2E 测试内部各步骤用缩进展示。

## 架构设计

```mermaid
graph TD
    A[runApiTests] --> B[L1: 4 Direct Tests]
    A --> C[L2: 14 Command Tests]
    A --> D[E2E: 7 Integration Tests]
    
    D --> D1["Complete UI Layout<br/>BATCH_DESIGN + BATCH_GET<br/>+ SNAPSHOT_LAYOUT + GET_SCREENSHOT"]
    D --> D2["Poster Design<br/>BATCH_DESIGN(text/rect/ellipse)<br/>+ BATCH_GET"]
    D --> D3["CRUD Lifecycle<br/>I / U / C / M / R / D<br/>+ BATCH_GET verify"]
    D --> D4["Variables Lifecycle<br/>SET_VARIABLES + GET_VARIABLES<br/>create/update/delete"]
    D --> D5["Editor Viewport Export<br/>GET_EDITOR_STATE + SET_VIEWPORT<br/>+ EXPORT_NODES PNG/SVG"]
    D --> D6["Styles & Components<br/>GET_LOCAL_STYLES<br/>+ GET_LOCAL_COMPONENTS"]
    D --> D7["Property & Canvas<br/>SEARCH + REPLACE PROPERTIES<br/>+ FIND_EMPTY_SPACE"]
```

## 目录结构

```
apps/figma-plugin/ui-src/
  api-tester.ts   # [MODIFY] 新增 E2E 集成测试层:
                  #   - E2E helpers: e2eTest(), collectNodeIds(), cleanupNodes()
                  #   - e2eCompleteUI: 场景1 完整 UI 布局 (BATCH_DESIGN+BATCH_GET+SNAPSHOT_LAYOUT+GET_SCREENSHOT)
                  #   - e2ePosterDesign: 场景2 海报设计 (BATCH_DESIGN+BATCH_GET)
                  #   - e2eCrudLifecycle: 场景3 CRUD 全操作 (I/U/C/M/R/D+BATCH_GET)
                  #   - e2eVariables: 场景4 变量生命周期 (SET_VARIABLES+GET_VARIABLES)
                  #   - e2eEditorExport: 场景5 编辑器+视口+导出 (GET_EDITOR_STATE+SET_VIEWPORT+EXPORT_NODES)
                  #   - e2eStylesComponents: 场景6 样式与组件 (GET_LOCAL_STYLES+GET_LOCAL_COMPONENTS)
                  #   - e2ePropertyCanvas: 场景7 属性搜索替换+画布空间 (SEARCH/REPLACE_PROPERTIES+FIND_EMPTY_SPACE)
                  #   - 更新 allTests 数组和 runner 统计显示
```

## 关键代码结构

```typescript
/** E2E 步骤结果 */
interface E2EStep {
  step: string;
  passed: boolean;
  detail?: string;
}

/** E2E 测试工厂 -- 封装多步骤 + 自动清理 */
function e2eTest(
  name: string,
  runner: () => Promise<{ steps: E2EStep[]; cleanupIds: string[] }>,
): TestCase;

/** 从 BATCH_DESIGN 响应中提取所有 nodeId */
function collectNodeIds(data: unknown): string[];

/** 通过 BATCH_DESIGN D() 批量清理节点 */
function cleanupNodes(ids: string[]): Promise<void>;
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在实现前验证 api-tester.ts 现有代码结构，确认 sendCommand/TestCase/allTests 的精确签名和位置
- Expected outcome: 获取精确的代码插入位置和已有 helper 的完整签名

### MCP

- **design-pilot-mg**
- Purpose: 实现完成后通过 get_editor_state 等工具验证 E2E 测试场景的参数格式与实际 MCP 工具规范一致
- Expected outcome: 确保 DSL 语法和参数结构正确