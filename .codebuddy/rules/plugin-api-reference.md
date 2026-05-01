---
description: MasterGo 插件 / Figma 插件 API 差异速查与代码生成约束。当你在 apps/mastergo-plugin 或 apps/figma-plugin 下编写/修改任何调用 `mg`、`figma`、SceneNode、FrameNode、TextNode、Paint 的代码时必须遵循本规则。
globs: apps/mastergo-plugin/**/*.ts,apps/mastergo-plugin/**/*.tsx,apps/figma-plugin/**/*.ts,apps/figma-plugin/**/*.tsx,packages/**/mastergo*/**/*.ts,packages/**/figma*/**/*.ts
alwaysApply: false
---

# Plugin API Reference — MasterGo vs Figma

> **真相来源（Single Source of Truth）**
>
> - MasterGo：`.codebuddy/rules/api-typings/mastergo-plugin-api.d.ts`（`@mastergo/plugin-typings@2.10.0`，截取自 `dist/index.d.ts`）
> - Figma：`.codebuddy/rules/api-typings/figma-plugin-api.d.ts`（`@figma/plugin-typings@1.123.0`，截取自 `plugin-api.d.ts`）
>
> **生成代码前先用 `search_content` / `read_file` 查证官方 d.ts**，再写代码。不要凭记忆。两个 API 高度相似但命名有系统性差异，混淆会导致属性静默失效。

---

## 0. 强制行为（必须）

**MUST**
- 修改 `apps/mastergo-plugin/**` 下代码前，先在 `.codebuddy/rules/api-typings/mastergo-plugin-api.d.ts` 中 `search_content` 目标 API / interface / 枚举值，确认字段名、参数签名、返回类型。
- 涉及 `FrameNode`、`TextNode`、auto-layout、`Paint`、`SolidPaint`、`GradientPaint`、sizing、auto-resize 等易错点时，必须查 d.ts 而非凭直觉。
- 当两端（mastergo-plugin、figma-plugin）需要对齐同一 DSL 时，差异点必须在 `nodes/base.ts`（或等价适配层）显式做双向别名映射，在层下面用各自原生字段写入。
- MasterGo 中 TextNode 的 per-range 样式（fontSize/fontName/lineHeight/letterSpacing/textDecoration/textCase/fills）**只能**用 `setRange*` 写入；直接赋值（`node.fontSize = x`）在 MasterGo 上静默无效。

**SHOULD**
- 提交前跑 `npm run typecheck`，确保两端都能通过严格模式。
- 新的 DSL 属性名应同时支持 Figma / MasterGo 两套名称（as alias），内部写入 MasterGo 原生字段。

**MUST NOT**
- 不得用 `(node as any).propName = ...` 绕过类型系统之后，再"默认"它会生效。先查 d.ts，再决定是直接赋值还是走方法。
- 不得在 MasterGo 的 `TextNode` 上直接写 `node.fontSize`、`node.fontName`、`node.fills`（用 `setRangeFills` 等）。
- 不得在 MasterGo 中调用 `FrameNode.resize(w, h)`（不存在该方法）——直接赋 `width`/`height`。
- 不得在 MasterGo 中使用 Figma 同步 `figma.createNodeFromSvg()`——MasterGo 只有 `mg.createNodeFromSvgAsync()`。

---

## 1. 全局入口

| 能力 | Figma | MasterGo |
|---|---|---|
| 全局对象 | `figma` | `mg`（兼容别名：`mastergo`，已弃用） |
| API 版本 | `figma.apiVersion` | `mg.apiVersion` |
| 当前用户 | `figma.currentUser` | `mg.currentUser` |
| "混合值"哨兵 | `figma.mixed: symbol` | `mg.mixed: string \| symbol` |
| 字体加载 | `figma.loadFontAsync(fn): Promise<void>` | `mg.loadFontAsync(fn): Promise<boolean>` |
| SVG | `figma.createNodeFromSvg(svg): FrameNode`（同步）| `mg.createNodeFromSvgAsync(svg): Promise<FrameNode>`（异步）|
| 颜色工具 | 无（需自己写）| `mg.hexToRGBA(hex) / mg.RGBAToHex(rgba)` |
| 事件名 | `selectionchange`、`currentpagechange`、`run`、`close`、`documentchange`、... | `selectionchange`、`layoutchange`、`currentpagechange`、`themechange`、`drop`、`run`、`close`、`beforeReadyForDev` |

---

## 2. 节点通用属性（SceneNodeMixin）

| Figma | MasterGo |
|---|---|
| `visible: boolean` | **`isVisible: boolean`** |
| `locked: boolean` | **`isLocked: boolean`** |
| `exportAsync / exportSettings` | 对应 `ExportMixin`（两端都有但形状略不同，查 d.ts） |

`name`、`id`、`parent`、`remove()`、`getPluginData/setPluginData` 等一致。

---

## 3. 尺寸 & 布局（LayoutMixin）

| Figma | MasterGo |
|---|---|
| `FrameNode.resize(w, h): void` | **无该方法**——直接赋 `width` / `height` |
| `resizeWithoutConstraints(w,h)` | 无 |
| `rescale(scale)` | `rescale(scale, scaleOption?)` |
| `layoutAlign: 'MIN'\|'CENTER'\|'MAX'\|'STRETCH'\|'INHERIT'` | **`alignSelf: 'STRETCH' \| 'INHERIT'`** |
| `layoutGrow: 0 \| 1` | **`flexGrow: 0 \| 1`** |
| `layoutPositioning: 'AUTO' \| 'ABSOLUTE'` | `layoutPositioning: 'AUTO' \| 'ABSOLUTE'` |
| 无（fill-container / hug-contents 是 Figma 特有） | `alignSelf: 'STRETCH'` + `flexGrow: 1` 组合替代 |
| 无 | `minWidth / maxWidth / minHeight / maxHeight: number \| null` |

---

## 4. Auto-Layout（核心差异，最容易写错）

| Figma | MasterGo |
|---|---|
| `layoutMode: 'NONE' \| 'HORIZONTAL' \| 'VERTICAL'` | **`flexMode: 'NONE' \| 'HORIZONTAL' \| 'VERTICAL'`** |
| `primaryAxisAlignItems: 'MIN' \| 'CENTER' \| 'MAX' \| 'SPACE_BETWEEN'` | **`mainAxisAlignItems: 'FLEX_START' \| 'FLEX_END' \| 'CENTER' \| 'SPACING_BETWEEN'`** ⚠️（注意 `SPACING_BETWEEN`，不是 `SPACE_BETWEEN`！） |
| `counterAxisAlignItems: 'MIN' \| 'CENTER' \| 'MAX' \| 'BASELINE'` | **`crossAxisAlignItems: 'FLEX_START' \| 'FLEX_END' \| 'CENTER'`**（无 BASELINE） |
| `primaryAxisSizingMode: 'FIXED' \| 'AUTO'` | **`mainAxisSizingMode: 'FIXED' \| 'AUTO'`** |
| `counterAxisSizingMode: 'FIXED' \| 'AUTO'` | **`crossAxisSizingMode: 'FIXED' \| 'AUTO'`** |
| `layoutWrap: 'NO_WRAP' \| 'WRAP'` | **`flexWrap: 'WRAP' \| 'NO_WRAP'`** |
| `counterAxisSpacing: number \| null` | **`crossAxisSpacing: number \| null`** |
| `counterAxisAlignContent: 'AUTO' \| 'SPACE_BETWEEN'` | `crossAxisAlignContent: 'AUTO' \| 'SPACE_BETWEEN'` |
| `itemSpacing: number` | `itemSpacing: number` |
| `itemReverseZIndex: boolean` | `itemReverseZIndex: boolean` |
| `strokesIncludedInLayout: boolean` | `strokesIncludedInLayout: boolean` |
| `paddingTop/Right/Bottom/Left: number` | 一致 |
| `layoutSizingHorizontal: 'FIXED' \| 'HUG' \| 'FILL'` | **不存在** —— 用 `mainAxisSizingMode`/`crossAxisSizingMode`/`alignSelf`/`flexGrow` 组合等价表达 |
| `layoutSizingVertical` | 同上 |

> **Figma→MasterGo 值转换**：
> - `'MIN'` → `'FLEX_START'`
> - `'MAX'` → `'FLEX_END'`
> - `'SPACE_BETWEEN'` → `'SPACING_BETWEEN'`
>
> **FILL/HUG 在 MasterGo 中的等价写法**（父级已 auto-layout）：
> - `layoutSizingHorizontal = 'FILL'`：
>   - 若当前节点在父的**主轴**方向 → `flexGrow = 1`
>   - 若在**副轴**方向 → `alignSelf = 'STRETCH'`
> - `layoutSizingHorizontal = 'HUG'`：
>   - 当前节点自己也是 auto-layout → 对应轴 `mainAxisSizingMode='AUTO'` / `crossAxisSizingMode='AUTO'`
> - `layoutSizingHorizontal = 'FIXED'`：对应轴 `mainAxisSizingMode='FIXED'` / `crossAxisSizingMode='FIXED'`

---

## 5. TextNode（最多坑）

**Figma**：`fontSize`、`fontName`、`fontWeight`（只读）、`lineHeight`、`letterSpacing`、`textDecoration`、`textCase`、`fills` 都是可读写的直接属性（返回 `T | typeof figma.mixed`）。

**MasterGo**：这些字段**不是 TextNode 的直接属性**！只能通过以下方法读写：

| 写入方法 | 读取方式 |
|---|---|
| `setRangeFontName(start, end, fontName)` | 遍历 `textStyles: ReadonlyArray<TextSegStyle>` 读取 `.textStyle.fontName` |
| `setRangeFontSize(start, end, fontSize)` | `textStyles[i].textStyle.fontSize` |
| `setRangeLineHeight(start, end, lineHeight)` | `textStyles[i].textStyle.lineHeight` |
| `setRangeLetterSpacing(start, end, value)` | `textStyles[i].textStyle.letterSpacing` |
| `setRangeTextDecoration(start, end, decoration)` | `textStyles[i].textStyle.textDecoration` |
| `setRangeTextCase(start, end, textCase)` | `textStyles[i].textStyle.textCase` |
| `setRangeFills(start, end, paints)` | 遍历 `textStyles` 或 `setRangeFills` 反查 |
| `setRangeFillStyleId(start, end, id)` | 同上 |
| `setRangeTextStyleId(start, end, id)` | 同上 |
| `setRangeHyperlink(start, end, hyperlink)` | `hyperlinks: Array<HyperlinkWithRange>` |
| `setRangeListStyle(start, end, type)` | `listStyles: ReadonlyArray<ListStyle>` |

**TextNode 的直接可读写属性**（MasterGo）：
- `characters: string`（写入前必须先 `loadFontAsync` 当前 fontName）
- `textAlignHorizontal: 'LEFT' \| 'CENTER' \| 'RIGHT' \| 'JUSTIFIED'`
- `textAlignVertical: 'TOP' \| 'CENTER' \| 'BOTTOM'`
- `textAutoResize: 'NONE' \| 'WIDTH_AND_HEIGHT' \| 'HEIGHT' \| 'TRUNCATE'`
- `paragraphSpacing: number`
- `hasMissingFont: boolean`（只读）
- `hyperlinks`（只读数组）
- `textStyles`（只读数组）
- `listStyles`（只读数组）

**正确顺序**：
1. `await mg.loadFontAsync({ family, style })`（可能返回 `false`，但报错时走 fallback）
2. `setRangeFontName(0, n, { family, style })`（此时字符串可能还是空）
3. `node.characters = '...'`
4. 再次拿 `node.characters.length` 作为 `end`，调用 `setRangeFontSize / setRangeFills / setRangeLineHeight / ...`

---

## 6. Paint（最容易颜色不对）

### SolidPaint
- **Figma**：`{ type: 'SOLID', color: RGB, opacity?: number, visible?: boolean, blendMode?: BlendMode }`
  - 颜色在 `color`（RGB，不含 alpha）
  - 透明度在外层 `opacity`
- **MasterGo**：`{ type: 'SOLID', color: RGBA, alpha?: number, isVisible?: boolean, blendMode?: BlendMode }`
  - 颜色在 `color`（**RGBA**，alpha 就在 color.a 里）
  - 顶层 `alpha` 在 SOLID 模式下始终为 1，**要设透明度请改 color.a**

颜色范围都是 `0 - 1`（不是 `0-255`）。写适配代码时：

```ts
// Figma 形状 → MasterGo 形状
function toMasterGoPaint(p: FigmaPaint): MasterGoPaint {
  if (p.type === 'SOLID') {
    return {
      type: 'SOLID',
      color: { r: p.color.r, g: p.color.g, b: p.color.b, a: p.opacity ?? 1 },
      isVisible: p.visible,
      blendMode: p.blendMode,
    };
  }
  // ...
}
```

### GradientPaint
- **Figma**：`gradientTransform: Transform`，`gradientStops: ColorStop[]`（`ColorStop.color: RGBA`）
- **MasterGo**：**`transform: Transform`**（字段名短！）+ `gradientStops: ColorStop[]`（`ColorStop.color: RGBA`）+ 可选 `gradientHandlePositions`

### ImagePaint
- **Figma**：`imageHash: string` + `scaleMode`
- **MasterGo**：**`imageRef: string`** + `scaleMode: 'FILL' \| 'TILE' \| 'STRETCH' \| 'FIT' \| 'CROP'`

---

## 7. 节点创建 API 对照

| 操作 | Figma | MasterGo |
|---|---|---|
| 矩形 | `figma.createRectangle()` | `mg.createRectangle()` |
| 椭圆 | `figma.createEllipse()` | `mg.createEllipse()` |
| 多边形 | `figma.createPolygon()` | `mg.createPolygon()` |
| 星形 | `figma.createStar()` | `mg.createStar()` |
| 直线 | `figma.createLine()` | `mg.createLine()` |
| 钢笔/向量 | `figma.createVector()` | **`mg.createPen()`**（返回 `PenNode`，不是 `VectorNode`） |
| 文本 | `figma.createText()` | `mg.createText()` |
| 帧 | `figma.createFrame()` | **`mg.createFrame(children?)`**（可选初始子节点） |
| 组件 | `figma.createComponent()` | **`mg.createComponent(children?)`** |
| 分区 | `figma.createSection()` | `mg.createSection()` |
| 页面 | `figma.createPage()` | `mg.createPage()` |
| 切片 | `figma.createSlice()` | `mg.createSlice()` |
| 连接器 | `figma.createConnector()` | `mg.createConnector()` |
| 从 SVG | **`figma.createNodeFromSvg(svg)` 同步** | **`mg.createNodeFromSvgAsync(svg)` 异步** ⚠️ |

---

## 8. 节点查询

| Figma | MasterGo |
|---|---|
| `figma.getNodeById(id)` | `mg.getNodeById<T>(id)`（支持泛型） |
| `figma.getNodeByIdAsync(id)` | 无 |
| 无 | **`mg.getNodeByPosition({x,y})`** |
| `findAll / findOne / findChildren / findChild / findAllWithCriteria` | 一致 |

---

## 9. UI 通信

两端 `showUI` + `postMessage` 模型一致。但 MasterGo `ui` 多了：
- `viewport: UIViewport`
- `onmessage: ((pluginMessage, origin) => void) \| undefined`

Figma：`figma.ui.on('message', cb)` 事件订阅风格；MasterGo 更偏向直接赋 `onmessage` 回调。

---

## 10. 撤销栈

- **Figma**：`figma.commitUndo()`
- **MasterGo**：`mg.commitUndo()` + `mg.triggerUndo()`（额外触发一次撤销）

---

## 11. 常见"静默失败"清单（MasterGo）

| 症状 | 原因 | 修复 |
|---|---|---|
| 所有文字都是默认字号 12 / 字体 Source Han Sans | 用 `(node as any).fontSize = x` 直接赋值 | 改用 `setRangeFontSize(0, node.characters.length, x)` |
| `layoutMode` 设了但不生效 | MasterGo 叫 `flexMode` | 赋 `flexMode` |
| 容器宽度被内容"hug"掉，不是想要的 1440 | `mainAxisSizingMode` 默认 `AUTO`（hug） | 显式设 `mainAxisSizingMode = 'FIXED'` |
| `SPACE_BETWEEN` 未居中到两端 | MasterGo 枚举值叫 `SPACING_BETWEEN` | 用 `'SPACING_BETWEEN'` |
| 文字颜色写了但还是默认色 | 在 TextNode 上赋 `fills = [...]`；应用 range API | 改用 `setRangeFills(0, n, paints)` |
| SOLID 颜色写了但看起来没透明度 | 外层写 `opacity` 但 MasterGo SOLID 不支持 | 把透明度折进 `color.a` |
| resize 报错 undefined | MasterGo 没有 `resize()` | 直接 `node.width = w; node.height = h` |
| SVG 创建抛 `is not a function` | 用了 `createNodeFromSvg` | 改用 `createNodeFromSvgAsync` + `await` |
| 默认 padding = 10（不是 0） | MasterGo Frame 创建时默认有 10px padding | 手动显式设 `paddingTop/.../paddingLeft = 0` |

---

## 12. 调用流程速查（在 MasterGo 生成一个「蓝色渐变 + 居中白字 + 圆角按钮」 banner）

```ts
// 1) 创建容器（显式固定尺寸，否则会 hug）
const banner = mg.createFrame();
banner.name = 'Hero Banner';
banner.width = 1440;
banner.height = 400;
banner.cornerRadius = 24;
banner.flexMode = 'HORIZONTAL';
banner.mainAxisSizingMode = 'FIXED';   // 关键：宽不被 hug 掉
banner.crossAxisSizingMode = 'FIXED';  // 关键：高也固定
banner.mainAxisAlignItems = 'SPACING_BETWEEN';
banner.crossAxisAlignItems = 'CENTER';
banner.paddingTop = banner.paddingBottom = 64;
banner.paddingLeft = banner.paddingRight = 72;
banner.itemSpacing = 48;
banner.fills = [{
  type: 'GRADIENT_LINEAR',
  transform: [[1, 0, 0], [0, 1, 0]],     // ← Figma 是 gradientTransform，MasterGo 是 transform
  gradientStops: [
    { position: 0, color: { r: 0.29, g: 0.24, b: 0.91, a: 1 } },
    { position: 1, color: { r: 0.58, g: 0.21, b: 0.87, a: 1 } },
  ],
}];

// 2) 文本：字号、颜色必须走 setRange*
const title = mg.createText();
await mg.loadFontAsync({ family: 'Inter', style: 'Bold' });
title.setRangeFontName(0, 0, { family: 'Inter', style: 'Bold' });
title.characters = 'Design faster.';
title.setRangeFontSize(0, title.characters.length, 52);
title.setRangeFills(0, title.characters.length, [{
  type: 'SOLID',
  color: { r: 1, g: 1, b: 1, a: 1 },
}]);
banner.appendChild(title);
```

---

## 13. 修改代码前的查证动作

**每次**当前任务涉及 MasterGo / Figma 插件 API 调用时，AI 应当执行：

1. `search_content` 目标字段/方法在 `.codebuddy/rules/api-typings/mastergo-plugin-api.d.ts` 中的定义；
2. 若是跨两端适配，也去 `figma-plugin-api.d.ts` 查对应 Figma 写法，做别名双向映射；
3. 写代码时严格用 d.ts 的字段名，不用别名"猜测"；
4. 在 commit message 中说明"根据官方 typings vX.Y.Z 的 d.ts 验证"。

d.ts 文件本身就在仓库里（`.codebuddy/rules/api-typings/`），`search_content` 即可，不需要联网。
