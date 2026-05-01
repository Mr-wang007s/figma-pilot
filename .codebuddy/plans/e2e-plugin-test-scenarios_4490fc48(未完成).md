---
name: e2e-plugin-test-scenarios
overview: 在现有 api-tester.ts 的管道测试之后，新增 4 个端到端集成测试场景（完整 UI、完整海报、CRUD 修改、变量生命周期），通过 BATCH_DESIGN/BATCH_GET/SET_VARIABLES/GET_VARIABLES 等命令链式调用，创建真实设计内容并验证，作为 AI 迭代的回归测试基准。
todos:
  - id: add-e2e-helpers
    content: 在 api-tester.ts 中新增 E2E 测试基础设施：e2eTest 工厂函数、collectNodeIds、cleanupNodes、assertField helpers
    status: pending
  - id: e2e-ui-layout
    content: 实现 [E2E] Complete UI Layout 测试：BATCH_DESIGN 创建 10 节点 UI + BATCH_GET/SNAPSHOT_LAYOUT/GET_SCREENSHOT 验证 + 清理
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-poster
    content: 实现 [E2E] Poster Design 测试：BATCH_DESIGN 创建海报含文字/图形/颜色 + BATCH_GET 验证结构 + 清理
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-crud
    content: 实现 [E2E] CRUD Lifecycle 测试：串行执行 I/U/BATCH_GET/C/M/R/D 全操作覆盖 + 中间验证 + 清理
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-variables
    content: 实现 [E2E] Variables Lifecycle 测试：SET/GET_VARIABLES 创建/验证/更新/删除 + MasterGo NOT_SUPPORTED 兼容
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: integrate-runner
    content: 将 4 个 E2E 测试注册到 allTests 数组，更新 runner 统计信息显示（L1 + L2 + E2E 分类计数）
    status: pending
    dependencies:
      - e2e-ui-layout
      - e2e-poster
      - e2e-crud
      - e2e-variables
---

## 用户需求

在现有 18 个管道测试（4 direct + 14 commands）全部通过的基础上，增加 4 个端到端（E2E）集成测试场景，作为 AI 驱动设计迭代的回归基准。

## 产品概述

通过 Test 按钮一键运行的自动化测试套件，不仅验证每个 API 管道是否畅通，还验证真实业务场景下的完整功能链路。测试结果输出到 ACTIVITY 日志面板。

## 核心场景

1. **完整 UI 布局** — 通过 BATCH_DESIGN 创建多层嵌套 UI（header/sidebar/content/footer），用 BATCH_GET 搜索验证节点结构，SNAPSHOT_LAYOUT 验证布局树，GET_SCREENSHOT 截图确认视觉正确性，最后清理所有节点
2. **完整海报** — 通过 BATCH_DESIGN 创建包含背景 frame、标题文字、副标题、装饰矩形的海报，验证 text content、fills 颜色、多节点层次结构，最后清理
3. **CRUD 全生命周期** — 按顺序执行 Insert -> Update -> BatchGet 读取验证 -> Copy -> Move -> Replace -> Delete，覆盖全部 7 种 DSL 操作类型（IMG 除外，尚未实现），确保每步结果可验证
4. **变量生命周期** — SET_VARIABLES 创建 collection 和多种类型变量（COLOR/FLOAT/STRING） -> GET_VARIABLES 验证 -> 更新变量值 -> 再验证 -> 删除全部 -> 确认清空。MasterGo 平台 gracefully skip

## 技术栈

- 语言: TypeScript
- 通信: postMessage 桥接（UI iframe <-> Plugin Sandbox）
- 现有基础: `sendDirect()`, `sendCommand()`, `cmdTest()` helpers

## 实现方案

在现有 `api-tester.ts` 中新增一个 **E2E 集成测试层**，与现有的 L1/L2 管道测试并列。每个 E2E 测试是一个多步骤的串行流程，内部使用 `sendCommand()` 执行多个命令并对返回数据做断言验证。

### 关键设计决策

1. **测试隔离与清理**: 每个 E2E 测试在远端坐标（x:99999, y:50000+offset）创建节点，测试结束后通过 BATCH_DESIGN `D()` 操作删除所有创建的节点。即使中间步骤失败，也通过 try/finally 保证清理执行。

2. **链式命令与断言**: E2E 测试内部是多个 `sendCommand()` 串行调用，每步通过简单的条件判断做断言（检查 success、检查返回数据的关键字段）。断言失败时记录详细 detail 但不抛出异常，确保后续清理步骤能执行。

3. **节点 ID 追踪**: BATCH_DESIGN 返回 `results` 数组，每个 result 包含 `nodeId`。测试中收集所有创建的 nodeId，用于后续的 BATCH_GET 验证和最终清理。

4. **MasterGo 兼容**: 变量生命周期测试检测 `NOT_SUPPORTED` 错误码，在 MasterGo 平台上标记为 passed 并显示 "Skipped (NOT_SUPPORTED)"。

5. **超时策略**: E2E 测试涉及多个命令串行，单个 sendCommand 保持 10s 超时，整个 E2E 测试不设额外总超时（由各步骤超时保护）。

## 实现细节

### 测试命名规范

- `[E2E] Complete UI Layout` — 完整 UI 布局
- `[E2E] Poster Design` — 海报设计
- `[E2E] CRUD Lifecycle` — CRUD 全操作
- `[E2E] Variables Lifecycle` — 变量生命周期

### BATCH_DESIGN DSL 构造策略

**UI 布局**（约 10 个操作）:

```
root=I(document,{type:"frame",name:"__e2e_ui__",width:800,height:600,x:99999,y:50000,layoutMode:VERTICAL})
header=I(root,{type:"frame",name:"Header",width:800,height:60,fills:[{type:SOLID,color:{r:0.2,g:0.4,b:0.8}}]})
headerTitle=I(header,{type:"text",name:"HeaderTitle",content:"Dashboard",fontSize:24})
body=I(root,{type:"frame",name:"Body",width:800,height:480,layoutMode:HORIZONTAL})
sidebar=I(body,{type:"frame",name:"Sidebar",width:200,height:480,fills:[{type:SOLID,color:{r:0.95,g:0.95,b:0.95}}]})
sideItem=I(sidebar,{type:"text",name:"NavItem",content:"Menu Item",fontSize:14})
content=I(body,{type:"frame",name:"Content",width:600,height:480})
contentText=I(content,{type:"text",name:"ContentText",content:"Main Content Area",fontSize:16})
footer=I(root,{type:"frame",name:"Footer",width:800,height:60,fills:[{type:SOLID,color:{r:0.15,g:0.15,b:0.15}}]})
footerText=I(footer,{type:"text",name:"FooterText",content:"2026 Design Pilot",fontSize:12})
```

**海报**（约 8 个操作）:

```
poster=I(document,{type:"frame",name:"__e2e_poster__",width:400,height:560,x:99999,y:55000,cornerRadius:16,fills:[{type:SOLID,color:{r:0.06,g:0.1,b:0.2}}]})
accent=I(poster,{type:"rectangle",name:"AccentBar",width:60,height:4,x:170,y:40,fills:[{type:SOLID,color:{r:1,g:0.6,b:0.2}}]})
title=I(poster,{type:"text",name:"Title",content:"Design Pilot",fontSize:36,x:80,y:60})
subtitle=I(poster,{type:"text",name:"Subtitle",content:"AI-Powered Design",fontSize:16,x:110,y:110})
divider=I(poster,{type:"rectangle",name:"Divider",width:320,height:1,x:40,y:150,fills:[{type:SOLID,color:{r:0.3,g:0.3,b:0.4}}]})
body=I(poster,{type:"text",name:"Body",content:"Create beautiful designs with the power of AI.",fontSize:14,x:40,y:180})
decoCircle=I(poster,{type:"ellipse",name:"DecoCircle",width:80,height:80,x:160,y:440,fills:[{type:SOLID,color:{r:0.3,g:0.5,b:1}}],opacity:0.3})
footerText=I(poster,{type:"text",name:"Footer",content:"figma-pilot v1.0",fontSize:10,x:150,y:530})
```

**CRUD**（分多批次，每批 <= 25 操作）:

- 批次1: Insert 根 frame + 子节点
- 批次2: Update 属性
- 中间: BATCH_GET 验证
- 批次3: Copy
- 批次4: Move（需要真实 nodeId）
- 批次5: Replace
- 批次6: Delete 全部

**变量**:

- 步骤1: SET_VARIABLES create collection
- 步骤2: SET_VARIABLES create 3 个变量（需要 collectionId）
- 步骤3: GET_VARIABLES 验证
- 步骤4: SET_VARIABLES update
- 步骤5: GET_VARIABLES 验证
- 步骤6: SET_VARIABLES delete all
- 步骤7: GET_VARIABLES 确认清空

### 断言辅助函数

新增 `assert(condition, message)` 函数，失败时不抛异常而是收集错误信息，确保清理阶段可执行。

## 架构设计

```mermaid
graph TD
    A[runApiTests] --> B[L1: Direct Message Tests]
    A --> C[L2: Command Pipeline Tests]
    A --> D[E2E: Integration Tests]
    
    D --> D1["Complete UI Layout"]
    D --> D2["Poster Design"]
    D --> D3["CRUD Lifecycle"]
    D --> D4["Variables Lifecycle"]
    
    D1 --> |BATCH_DESIGN| S1[Create 10 nodes]
    S1 --> |BATCH_GET| S2[Verify structure]
    S2 --> |SNAPSHOT_LAYOUT| S3[Verify layout]
    S3 --> |GET_SCREENSHOT| S4[Capture screenshot]
    S4 --> |BATCH_DESIGN D| S5[Cleanup]
    
    D3 --> |I| C1[Insert]
    C1 --> |U| C2[Update]
    C2 --> |BATCH_GET| C3[Verify]
    C3 --> |C| C4[Copy]
    C4 --> |M| C5[Move]
    C5 --> |R| C6[Replace]
    C6 --> |D| C7[Delete All]
```

## 目录结构

```
apps/figma-plugin/ui-src/
  api-tester.ts   # [MODIFY] 新增 4 个 E2E 集成测试场景，包含：
                  #   - e2eCompleteUI: 完整 UI 布局测试（BATCH_DESIGN + BATCH_GET + SNAPSHOT_LAYOUT + GET_SCREENSHOT + 清理）
                  #   - e2ePosterDesign: 海报设计测试（BATCH_DESIGN 创建海报 + BATCH_GET 验证 + 清理）
                  #   - e2eCrudLifecycle: CRUD 全生命周期测试（I/U/C/M/R/D 全覆盖 + BATCH_GET 中间验证）
                  #   - e2eVariablesLifecycle: 变量生命周期测试（SET_VARIABLES + GET_VARIABLES 创建/读取/更新/删除）
                  #   - 新增 helper: collectNodeIds(), cleanupNodes(), assertField()
                  #   - 更新 allTests 数组和 runner 统计信息
```

## 关键代码结构

```typescript
/** E2E 测试的多步骤结果收集器 */
interface E2EStepResult {
  step: string;
  passed: boolean;
  detail?: string;
}

/** E2E 测试工厂函数 */
function e2eTest(
  name: string,
  runner: (ctx: ApiTestContext) => Promise<{ passed: boolean; steps: E2EStepResult[] }>,
): TestCase;

/** 从 BATCH_DESIGN 响应中提取所有 nodeId */
function collectNodeIds(data: unknown): string[];

/** 批量删除节点（容错） */
function cleanupNodes(nodeIds: string[]): Promise<void>;
```

## Agent Extensions

### MCP

- **design-pilot-mg**
- Purpose: 提供 BATCH_DESIGN、BATCH_GET、GET_SCREENSHOT 等 MCP 工具的完整参数文档，用于构建精确的测试 DSL 和参数
- Expected outcome: 确保测试用例的 DSL 语法和参数结构与实际 MCP 工具规范完全一致

### SubAgent

- **code-explorer**
- Purpose: 深度探索现有 api-tester.ts 和 handler 代码，确认 DSL 解析规则、返回值结构
- Expected outcome: 获取精确的返回值 schema 用于构建断言逻辑