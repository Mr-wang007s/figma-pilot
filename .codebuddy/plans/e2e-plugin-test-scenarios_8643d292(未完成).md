---
name: e2e-plugin-test-scenarios
overview: 在现有 18 个管道测试之后，新增 5 个模拟设计师真实工作流的 E2E 集成测试，自然覆盖全部 14 个 L2 命令，作为 AI 迭代回归基准。
todos:
  - id: add-e2e-helpers
    content: "在 api-tester.ts 中新增 E2E 基础设施: e2eTest 工厂函数(含 step 回调和 try/finally 清理)、collectNodeIds、cleanupNodes helpers"
    status: pending
  - id: e2e-logo-dashboard
    content: 实现场景1 Logo 设计(I/U/D+SCREENSHOT+EXPORT) 和场景2 Dashboard UI(I/D+BATCH_GET+SNAPSHOT_LAYOUT+STYLES+COMPONENTS+SCREENSHOT)
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-poster-audit
    content: 实现场景3 海报+变体(I/C/U/M/R/D+FIND_EMPTY_SPACE) 和场景4 设计审查(I/D+EDITOR_STATE+VIEWPORT+SEARCH/REPLACE_PROPERTIES)
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: e2e-tokens
    content: 实现场景5 Token 系统(SET/GET_VARIABLES 完整生命周期+MasterGo NOT_SUPPORTED 兼容)
    status: pending
    dependencies:
      - add-e2e-helpers
  - id: integrate-runner
    content: 注册全部 5 个 E2E 测试到 allTests，更新 runner 统计为 L1+L2+E2E 分类计数，验证 lint 无错误
    status: pending
    dependencies:
      - e2e-logo-dashboard
      - e2e-poster-audit
      - e2e-tokens
---

## 产品概述

在现有 18 个管道测试（4 direct + 14 commands）基础上，新增 5 个围绕设计师真实工作流的端到端集成测试场景，每个场景模拟一个完整的设计任务（Logo 设计、Dashboard UI、海报变体、设计审查、Token 系统），自然覆盖全部 14 个 L2 Plugin API，作为 AI 驱动设计迭代的回归测试基准。

## 核心场景

1. **Logo 设计** — 用基础图形组合 Logo（frame + rectangle + ellipse + star + text），调整样式，预览截图，导出 PNG/SVG 交付，最后清理
2. **Dashboard UI 页面** — 创建完整多层嵌套 UI 布局（header/sidebar/content/footer），搜索节点结构，检查布局树，查看文件样式与组件，截图预览，最后清理
3. **活动海报 + 变体** — 创建海报，找画布空间，复制做暗色变体，修改变体颜色文字，移动排列，替换元素为新图形，比较两版后清理
4. **设计审查（Design Audit）** — 创建含不同属性的测试节点，查看编辑器状态，聚焦视口，搜索全部唯一颜色与圆角值，批量替换不规范值，验证替换结果，最后清理
5. **建立设计系统 Token** — 创建变量集合，定义 COLOR/FLOAT/STRING 变量，验证，更新值，再验证，删除全部，确认清空；MasterGo 平台自动跳过

## 技术栈

- 语言: TypeScript
- 通信: postMessage 桥接（UI iframe 与 Plugin Sandbox）
- 现有基础: `sendDirect()`, `sendCommand()`, `cmdTest()`, `summarizeData()` helpers
- 修改文件: `apps/figma-plugin/ui-src/api-tester.ts`（唯一修改文件）

## 实现方案

### 核心策略

在现有 `api-tester.ts` 中新增 **E2E 集成测试层**（与 L1/L2 管道测试并列），每个 E2E 测试模拟一个设计师真实工作流，内部串行调用多个 `sendCommand()` 完成完整的设计任务链路。

### 关键技术决策

1. **e2eTest 工厂函数**: 封装多步骤测试模式。接收 `name` 和 async `runner` 函数，runner 内通过 `step()` 回调逐步记录每步结果。工厂自动处理计时、日志缩进输出、try/finally 清理。每步返回 `{ passed, detail }` 而不抛异常，确保后续步骤和清理均可执行。

2. **节点清理**: 所有测试节点创建在远端坐标 `x:99999`。runner 返回 `cleanupIds` 数组，e2eTest 在 finally 中逐个通过 `BATCH_DESIGN D()` 删除，单个删除失败不影响其他。

3. **nodeId 追踪**: 从 BATCH_DESIGN 响应的 `results[].nodeId` 提取真实 ID，传递给后续 BATCH_GET/GET_SCREENSHOT/EXPORT_NODES/SET_VIEWPORT/SEARCH_PROPERTIES 等需要真实 nodeId 的命令。`collectNodeIds()` helper 封装此提取逻辑。

4. **MasterGo 兼容**: 场景5（Token）检测 `NOT_SUPPORTED` 错误码，标记为 passed 显示 "Skipped (NOT_SUPPORTED)"，整个场景 gracefully skip。

5. **BATCH_DESIGN R 操作覆盖**: 融入场景3（海报变体）——复制海报后将某个装饰元素 Replace 为新图形，自然覆盖 R 操作。

6. **超时策略**: 普通 sendCommand 保持 10s 超时，EXPORT_NODES 使用 15s。

### API 覆盖矩阵

| 场景 | 覆盖的 API |
| --- | --- |
| Logo 设计 | BATCH_DESIGN(I/U/D), GET_SCREENSHOT, EXPORT_NODES(PNG+SVG) |
| Dashboard UI | BATCH_DESIGN(I/D), BATCH_GET, SNAPSHOT_LAYOUT, GET_LOCAL_STYLES, GET_LOCAL_COMPONENTS, GET_SCREENSHOT |
| 海报+变体 | BATCH_DESIGN(I/C/U/M/R/D), FIND_EMPTY_SPACE_ON_CANVAS |
| 设计审查 | BATCH_DESIGN(I/D), GET_EDITOR_STATE, SET_VIEWPORT, SEARCH_ALL_UNIQUE_PROPERTIES, REPLACE_ALL_MATCHING_PROPERTIES |
| Token 系统 | SET_VARIABLES, GET_VARIABLES |


全部 14 个 L2 命令 + 全部 6 种 DSL 操作（I/U/C/M/R/D）完整覆盖。

### 实现细节

#### E2E Helper 核心接口

```typescript
interface E2EStep {
  step: string;
  passed: boolean;
  detail?: string;
}

function collectNodeIds(data: unknown): string[];
async function cleanupNodes(ids: string[]): Promise<void>;
function e2eTest(
  name: string,
  runner: (step: StepFn) => Promise<string[]>,
): TestCase;

type StepFn = (name: string, fn: () => Promise<{ passed: boolean; detail?: string }>) => Promise<void>;
```

#### 场景 DSL 设计

**Logo 设计** (约 5+2 ops):

- 批次1: I 创建 logo frame + bgShape(rectangle/圆角) + accent(ellipse) + deco(star) + brandText(text)
- U: 调整 bgShape 的 cornerRadius
- GET_SCREENSHOT + EXPORT_NODES(PNG) + EXPORT_NODES(SVG)
- D: 清理 logo frame

**Dashboard UI** (约 10 ops):

- I: root(frame/VERTICAL) → header(frame) → headerTitle(text) → body(frame/HORIZONTAL) → sidebar(frame) → navItem(text) → content(frame) → contentText(text) → footer(frame) → footerText(text)
- BATCH_GET patterns + nodeIds
- SNAPSHOT_LAYOUT nodeId=rootId maxDepth=2
- GET_LOCAL_STYLES + GET_LOCAL_COMPONENTS
- GET_SCREENSHOT
- D: 清理

**海报+变体** (多批次):

- 批次1 I: poster frame + accentBar + title + subtitle + divider + bodyText + decoCircle + footerText
- FIND_EMPTY_SPACE_ON_CANVAS direction="right"
- C: 复制整个 poster
- U: 修改变体颜色/文字
- M: 移动变体到找到的空间位置
- R: 替换变体中的 decoCircle 为 star
- D: 清理两个 poster

**设计审查** (多步):

- I: auditRoot + rect1(cornerRadius:8,fill:red) + rect2(cornerRadius:8,fill:blue) + rect3(cornerRadius:16,fill:red)
- GET_EDITOR_STATE
- SET_VIEWPORT nodeId=auditRootId
- SET_VIEWPORT x/y/zoom
- SEARCH_ALL_UNIQUE_PROPERTIES parentIds=[auditRootId] properties=["fillColor","cornerRadius"]
- REPLACE_ALL_MATCHING_PROPERTIES properties={cornerRadius:[{from:"8",to:"16"}]}
- SEARCH_ALL_UNIQUE_PROPERTIES 验证替换
- D: 清理

**Token 系统**:

- SET_VARIABLES create collection → 提取 collectionId
- SET_VARIABLES create 3 variables → 提取 variableIds
- GET_VARIABLES 验证
- SET_VARIABLES update 值
- GET_VARIABLES 验证更新
- SET_VARIABLES delete all
- GET_VARIABLES 确认清空

#### Runner 统计更新

输出从 `Tests: 18 (4 direct + 14 commands)` 更新为 `Tests: 23 (4 direct + 14 commands + 5 e2e)`，E2E 测试内部各步骤用缩进 `  ` 前缀展示。

## 目录结构

```
apps/figma-plugin/ui-src/
  api-tester.ts   # [MODIFY] 新增 E2E 集成测试层:
                  #   - E2E helpers: e2eTest 工厂函数、collectNodeIds、cleanupNodes、StepFn 类型
                  #   - e2eLogoDesign: Logo 设计场景 (I/U/D + GET_SCREENSHOT + EXPORT_NODES)
                  #   - e2eDashboardUI: Dashboard UI 场景 (I/D + BATCH_GET + SNAPSHOT_LAYOUT + STYLES + COMPONENTS + SCREENSHOT)
                  #   - e2ePosterVariant: 海报+变体场景 (I/C/U/M/R/D + FIND_EMPTY_SPACE)
                  #   - e2eDesignAudit: 设计审查场景 (I/D + EDITOR_STATE + VIEWPORT + SEARCH/REPLACE PROPERTIES)
                  #   - e2eDesignTokens: Token 系统场景 (SET/GET_VARIABLES)
                  #   - 更新 allTests 数组和 runner 统计显示
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在实现前验证 api-tester.ts 现有代码结构，确认 sendCommand/TestCase/allTests 的精确签名和位置
- Expected outcome: 获取精确的代码插入位置和已有 helper 的完整签名