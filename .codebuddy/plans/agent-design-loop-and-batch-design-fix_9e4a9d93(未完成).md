---
name: agent-design-loop-and-batch-design-fix
overview: 两个任务：1) 修复 batch-design.ts 中冗余的 createNode/applyProps，统一走 nodes/ 模块；2) 实现 AutoVerifier 并集成到 AgentLoop，形成 BATCH_DESIGN→截图→分析→修复的设计迭代闭环。
todos:
  - id: fix-batch-design
    content: 修复 batch-design.ts：删除本地 createNode/applyProps，改用 nodes/index.ts 的 createNode 统一节点创建
    status: pending
  - id: restore-auto-verifier
    content: 恢复 auto-verifier.ts 源文件到 apps/server/src/agent/，基于 dist 编译产物反向编写 TypeScript 版本
    status: pending
  - id: integrate-verifier-loop
    content: 在 AgentLoop 和 AgentService/AgentModule 中集成 AutoVerifier，实现视觉修改工具执行后自动截图+布局检查+LLM 消息注入
    status: pending
    dependencies:
      - restore-auto-verifier
  - id: build-verify
    content: 构建验证：执行 packages/plugin-tests、apps/figma-plugin、apps/server 三个包的构建确认无编译错误
    status: pending
    dependencies:
      - fix-batch-design
      - integrate-verifier-loop
  - id: e2e-visual-test
    content: 使用 [mcp:design-pilot-mg] 的 batch_design + get_screenshot 端到端验证 plugin code 修复效果（fontWeight/fills/effects 等属性正确生效）
    status: pending
    dependencies:
      - build-verify
---

## 产品概述

两个核心改进：修复 Figma 插件设计能力短板 + 实现 Agent 自动化设计迭代闭环。

## 核心功能

### 功能一：统一 batch-design 节点创建/属性处理

- 删除 `batch-design.ts` 中冗余的本地 `createNode()` (L403-441) 和 `applyProps()` (L443-516)
- 统一使用 `handlers/nodes/index.ts` 导出的 `createNode()` 创建节点
- 解决 fontWeight/rotation/blendMode/textAlign/letterSpacing/lineHeight/padding 等属性在新建节点时不生效的问题
- 解决 fills/strokes 不经过 `normalizePaints()` 导致颜色丢失的问题

### 功能二：Agent 设计迭代自动闭环

- 恢复 `auto-verifier.ts` 源文件到 `apps/server/src/agent/`
- 在 AgentLoop 的工具执行结果处理阶段，对视觉修改工具（batch_design/set_variables/replace_all_matching_properties）的成功结果自动触发截图和布局检查
- 将截图以 image content 注入 LLM 消息历史，让 LLM 能"看到"设计结果
- 将布局问题以文本注入 LLM 消息历史，让 LLM 能自我纠正
- 通过 SSE 事件（verify_screenshot/verify_layout）将验证结果推送给前端展示

## 技术栈

- 语言：TypeScript（严格模式）
- 插件端：Figma Plugin API（sandbox 环境）
- 服务端：NestJS + ESM
- 共享包：@vibe-design/shared（类型定义）、@vibe-design/mcp-server（工具定义）
- 构建：tsup（packages）、esbuild（figma-plugin）、tsc（server）

## 实现方案

### 任务一：统一 batch-design 节点创建

**策略**：将 `batch-design.ts` 中本地的 `createNode()` 替换为从 `nodes/index.ts` import 的同名函数，删除本地的 `createNode()` 和 `applyProps()` 两个函数（约115行代码）。

**关键决策**：

- `nodes/index.ts` 的 `createNode()` 已经覆盖所有节点类型（FRAME/TEXT/RECTANGLE/ELLIPSE/POLYGON/STAR/LINE/VECTOR/COMPONENT），且内部调用 `applyBaseProps()` 进行属性处理，走 `normalizePaints()` 规范化 fills/strokes
- TEXT 节点通过 `createTextNode()` 创建，内部调用 `determineFontStyle()` → `mapFontWeight()` 正确映射 fontWeight 到字体样式名
- 当前 `batch-design.ts` 第4行已经 import 了 `applyPropsToNode` 和 `applyLayoutSizing`，只需额外 import `createNode` 即可

**注意事项**：

- 需要用 `createNode as createNodeFromType` 或直接使用原名，因为本地也有同名函数需删除
- `nodes/index.ts` 的 `createNode` 不支持 SVG 类型（当前项目中也没有 SVG 节点创建的实现），不影响

### 任务二：Agent 设计迭代闭环

**策略**：从 `dist/agent/auto-verifier.js` 编译产物反向恢复 TypeScript 源文件，然后在 `AgentLoop.run()` 的工具结果处理阶段插入自动验证逻辑。

**三层集成架构**：

```mermaid
flowchart TD
    A[LLM 决定调用 batch_design] --> B[executeToolCall]
    B --> C{工具执行成功?}
    C -->|否| D[记录失败, 继续]
    C -->|是| E{是视觉修改工具?}
    E -->|否| F[yield tool_result]
    E -->|是| G[AutoVerifier.verify]
    G --> H[GET_SCREENSHOT 截图]
    G --> I[SNAPSHOT_LAYOUT 布局检查]
    H --> J[yield verify_screenshot SSE]
    I --> K[yield verify_layout SSE]
    J --> L[注入截图到 LLM 消息]
    K --> L
    L --> M[LLM 看到截图 + 布局问题]
    M --> N{LLM 决定是否修复}
    N -->|需要修复| A
    N -->|满意| O[生成最终回复]
```

**截图注入方式**：

- 使用 `ChatMessageContent` 的多模态格式（`image_url` content part）将 base64 截图注入 tool result 消息
- 这样 LLM 在下一轮推理时能直接"看到"设计效果
- 布局问题以文本追加到 tool result 后面

**性能考量**：

- 截图只在视觉修改工具成功执行后触发，非视觉工具（batch_get/get_variables 等）不触发
- 截图使用 scale=1 避免过大图片
- 截图失败为非致命（warn 级别日志），不影响主流程

## 实现注意事项

### batch-design.ts 修复

- import 变更：添加 `createNode` 到已有的 `from './nodes/index.js'` import 中（注意重命名避免冲突）
- 删除范围精确：L403-516（本地 createNode + applyProps）
- I 操作 L229 和 R 操作 L293 中的 `createNode()` 调用自动指向 nodes/ 的实现
- inline children 处理 L241-246 中的 `createNode()` 同样指向新实现
- 保持 rollback 逻辑、binding 逻辑、resolveTarget 等不变

### AgentLoop 集成

- AutoVerifier 通过构造函数注入 AgentLoop（与 ContextInjector 同模式）
- 在工具结果处理循环中（L196-252 区域），对成功的视觉修改工具追加验证
- 验证是异步的，在 yield tool_result 之后执行
- 验证结果通过额外的 tool message 注入消息历史（非替换原有 tool result）

### 向后兼容

- AutoVerifier 可选注入（构造函数参数默认 null），不影响无 verifier 的场景
- 前端已有 verify_screenshot / verify_layout 事件处理（use-chat.ts L331-346），无需修改

## 架构设计

### 修改后的 batch-design.ts 依赖关系

```mermaid
graph LR
    BD[batch-design.ts] -->|import createNode, applyPropsToNode, applyLayoutSizing| NI[nodes/index.ts]
    NI --> Base[nodes/base.ts]
    NI --> Text[nodes/text.ts]
    NI --> Frame[nodes/frame.ts]
    NI --> Shapes[nodes/shapes.ts]
    Base --> Color[utils/color.ts]
```

### AgentLoop 修改后的依赖关系

```mermaid
graph LR
    AS[AgentService] -->|创建| AL[AgentLoop]
    AS -->|注入| AV[AutoVerifier]
    AL -->|工具执行| TA[tool-adapter]
    AL -->|验证| AV
    AV -->|GET_SCREENSHOT| CS[CommandSender]
    AV -->|SNAPSHOT_LAYOUT| CS
    AL -->|yield| SSE[SSE Events]
```

## 目录结构

```
apps/figma-plugin/src/handlers/
├── batch-design.ts              # [MODIFY] 删除本地 createNode()/applyProps()，import nodes/index.ts 的 createNode
├── nodes/
│   └── index.ts                 # [不变] 已有完整的 createNode 和 applyPropsToNode

apps/server/src/agent/
├── auto-verifier.ts             # [NEW] 从 dist 编译产物反向恢复的 TypeScript 源文件。实现 AutoVerifier 类：isVisualModification() 判断工具类型、verify() 执行截图+布局检查、generateEvents() 生成 SSE 事件、formatForLLM() 格式化验证结果
├── agent-loop.ts                # [MODIFY] 构造函数增加 autoVerifier 参数；工具结果处理中对视觉修改工具成功结果调用 autoVerifier.verify()，yield SSE 事件，注入截图到 LLM 消息历史
├── agent.service.ts             # [MODIFY] 注入 AutoVerifier，传递给 AgentLoop 构造函数
└── agent.module.ts              # [MODIFY] providers 数组添加 AutoVerifier
```

## Agent Extensions

### MCP

- **design-pilot-mg**
- Purpose: 完成代码修改后，使用 batch_design + get_screenshot 进行端到端验证，确认 plugin code 修复后属性（fontWeight、fills normalization、rotation 等）正确生效
- Expected outcome: 在 MasterGo 中创建测试节点验证 fontWeight 映射正确、fills 格式化正确等

### SubAgent

- **code-explorer**
- Purpose: 探索 batch-design.ts 中所有调用本地 createNode 的位置，确保替换完整无遗漏
- Expected outcome: 确认所有 createNode 调用点和 applyProps 引用都已正确替换