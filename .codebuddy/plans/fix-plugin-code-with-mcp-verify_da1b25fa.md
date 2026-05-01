---
name: fix-plugin-code-with-mcp-verify
overview: 修复 batch-design.ts 冗余实现统一走 nodes/ 模块，然后通过 MCP 工具执行设计+截图验证 plugin code 修复效果。
todos:
  - id: fix-batch-design
    content: 修复 batch-design.ts：import 追加 createNode，删除本地 createNode/applyProps（L403-516），3 处调用自动指向 nodes/ 模块
    status: completed
  - id: build-verify
    content: 构建验证：执行 plugin-tests 和 figma-plugin 构建确认无编译错误
    status: completed
    dependencies:
      - fix-batch-design
  - id: mcp-e2e-verify
    content: 使用 [mcp:design-pilot-mg] 的 batch_design 创建测试内容（fontWeight/fills/effects/rotation），get_screenshot 截图分析验证修复效果
    status: completed
    dependencies:
      - build-verify
---

## 用户需求

在 CodeBuddy 中通过 MCP 工具（design-pilot-mg）调用 batch_design 创建设计内容，再调用 get_screenshot 截图回来分析，发现 plugin code 渲染问题后直接修复插件源码，重新构建后再验证。核心目标是提升 plugin code 的设计能力。

## 产品概述

修复 Figma/MasterGo 插件核心设计能力短板，并建立 MCP 驱动的端到端验证流程。

## 核心功能

- 统一 batch-design.ts 中节点创建和属性处理逻辑，消除冗余的本地 createNode/applyProps 实现
- 修复 fontWeight、fills normalization、rotation、blendMode、letterSpacing、lineHeight 等属性在新建节点时不生效的问题
- 通过 MCP batch_design + get_screenshot 进行端到端验证，截图分析后反向修复 plugin code

## 技术栈

- 语言：TypeScript（Figma Plugin API sandbox 环境）
- 构建：esbuild（figma-plugin）、tsup（plugin-tests）
- 运行时：Figma/MasterGo Plugin Sandbox

## 实现方案

### 策略

将 `batch-design.ts` 中本地的 `createNode()` (L403-441) 和 `applyProps()` (L443-516) 删除，统一使用 `handlers/nodes/index.ts` 已导出的 `createNode()` 函数。该函数内部对每种节点类型路由到专门的创建器（createTextNode/createFrameNode/createRectangleNode 等），创建后自动调用 `applyBaseProps()` 和文本专用的 `applyTextProps()` 完成属性设置。

### 关键决策

1. **直接替换而非渐进迁移**：本地 `createNode`/`applyProps` 与 `nodes/` 模块功能完全重叠且是严格子集，无任何独有逻辑，可安全删除。
2. **import 调整最小化**：`batch-design.ts` L4 已 import `applyPropsToNode` 和 `applyLayoutSizing`，只需在同一行追加 `createNode`。删除本地同名函数后，L229/L243/L293 的三处调用自动指向 nodes 模块的实现。
3. **不处理 SVG 类型**：MCP tool description 提到 SVG 节点类型，但当前 DSL parser 和 nodes/ 模块均无 SVG 支持，这属于后续功能，不在本次范围内。

### 影响分析

| 属性 | 修复前（本地 applyProps） | 修复后（nodes/ 模块） |
| --- | --- | --- |
| fontWeight | break 跳过 | mapFontWeight 映射 700->Bold |
| fills | 直接 as Paint[] | normalizePaints 格式化 |
| strokes | 直接 as Paint[] | normalizePaints 格式化 |
| rotation | 不支持 | 支持 |
| blendMode | 不支持 | 支持 |
| textAlignHorizontal | 不支持 | 支持 |
| letterSpacing | 不支持 | 支持 |
| lineHeight | 不支持 | 支持 |
| padding 简写 | 不支持 | 支持 |
| strokeAlign | 不支持 | 支持 |
| 四角圆角 | 不支持 | 支持 |
| isMask | 不支持 | 支持 |


### 调用点确认

`batch-design.ts` 中调用本地 `createNode()` 共 3 处：

- L229：I 操作创建新节点
- L243：I 操作创建 inline children
- L293：R 操作创建替换节点

U 和 C 操作已经走正式的 `applyPropsToNode()`，不受影响。

## 实现注意事项

- import 行修改：`import { applyPropsToNode, applyLayoutSizing } from './nodes/index.js'` 变为 `import { createNode, applyPropsToNode, applyLayoutSizing } from './nodes/index.js'`
- 删除 L403-516 共约 114 行代码（本地 createNode + applyProps）
- 保持 rollback 逻辑、binding 系统、resolveTarget 等辅助函数完全不变
- 修复后 MCP 工具验证重点：fontWeight:700 的文字应显示为粗体，fills 使用 `{type:"SOLID",color:{r,g,b}}` 格式应正确渲染

## 目录结构

```
apps/figma-plugin/src/handlers/
├── batch-design.ts              # [MODIFY] L4 import 追加 createNode；删除 L403-516 本地 createNode/applyProps
└── nodes/
    └── index.ts                 # [不变] 已导出 createNode、applyPropsToNode、applyLayoutSizing
```

## Agent Extensions

### MCP

- **design-pilot-mg**
- Purpose: 修复完成并构建后，调用 batch_design 创建包含 fontWeight/fills/effects/rotation 等属性的测试节点，再调用 get_screenshot 截图验证渲染效果
- Expected outcome: 截图中 fontWeight:700 的文字显示为粗体、fills 颜色正确、effects 阴影可见、rotation 旋转生效