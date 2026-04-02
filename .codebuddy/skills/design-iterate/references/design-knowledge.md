# Design Knowledge — 设计知识库

此文件在每次设计迭代中持续积累更新。

---

## Plugin Code 属性支持清单

### 支持的节点类型

| 类型字符串 | Figma 类型 | 创建函数 |
|-----------|-----------|---------|
| FRAME | FrameNode | createFrameNode |
| TEXT | TextNode | createTextNode |
| RECTANGLE | RectangleNode | createRectangleNode |
| ELLIPSE | EllipseNode | createEllipseNode |
| POLYGON | PolygonNode | createPolygonNode |
| STAR | StarNode | createStarNode |
| LINE | LineNode | createLineNode |
| VECTOR | VectorNode | createVectorNode |
| COMPONENT | ComponentNode | createComponentNode |

> `createNode()` 对 type 做 `toUpperCase()`，输入不区分大小写。

### 通用属性 (base.ts — applyBaseProps)

适用于所有 SceneNode 类型。

| 属性 | 类型 | 说明 |
|------|------|------|
| `name` | string | 节点名称 |
| `visible` | boolean | 是否可见 |
| `locked` | boolean | 是否锁定 |
| `x` | number | X 坐标 |
| `y` | number | Y 坐标 |
| `width` | number \| "fill_container" \| "hug_contents" | 宽度 |
| `height` | number \| "fill_container" \| "hug_contents" | 高度 |
| `rotation` | number | 旋转角度 |
| `opacity` | number | 不透明度 (0~1) |
| `blendMode` | string | 混合模式 (MULTIPLY/SCREEN/OVERLAY 等) |
| `fills` | Paint[] | 填充数组 |
| `fill` | string \| Paint | 填充简写 (hex 颜色或单个 paint) |
| `strokes` | Paint[] | 描边数组 |
| `strokeWeight` | number | 描边粗细 |
| `strokeAlign` | "INSIDE" \| "OUTSIDE" \| "CENTER" | 描边对齐 |
| `cornerRadius` | number | 统一圆角 |
| `topLeftRadius` | number | 左上圆角 |
| `topRightRadius` | number | 右上圆角 |
| `bottomLeftRadius` | number | 左下圆角 |
| `bottomRightRadius` | number | 右下圆角 |
| `effects` | Effect[] | 效果数组 (阴影/模糊等) |
| `constraints` | Constraints | 约束设置 |
| `clipContent` / `clipsContent` | boolean | 裁剪内容 |
| `isMask` | boolean | 是否为蒙版 |

### Auto Layout 属性 (base.ts)

仅适用于 FrameNode / ComponentNode。

| 属性 | 类型 | 说明 |
|------|------|------|
| `layoutMode` | "HORIZONTAL" \| "VERTICAL" \| "NONE" | 布局方向 |
| `layout` | "horizontal" \| "vertical" \| "none" | 布局简写 |
| `itemSpacing` | number | 子项间距 |
| `gap` | number | 间距简写 (= itemSpacing) |
| `counterAxisSpacing` | number | 交叉轴间距 |
| `paddingLeft/Right/Top/Bottom` | number | 各方向内边距 |
| `padding` | number \| {top,right,bottom,left} | 内边距简写 |
| `primaryAxisAlignItems` | "MIN" \| "CENTER" \| "MAX" \| "SPACE_BETWEEN" | 主轴对齐 |
| `counterAxisAlignItems` | "MIN" \| "CENTER" \| "MAX" | 交叉轴对齐 |
| `primaryAxisSizingMode` | "FIXED" \| "AUTO" | 主轴尺寸模式 |
| `counterAxisSizingMode` | "FIXED" \| "AUTO" | 交叉轴尺寸模式 |
| `layoutSizingHorizontal` | "FIXED" \| "HUG" \| "FILL" | 水平布局尺寸 |
| `layoutSizingVertical` | "FIXED" \| "HUG" \| "FILL" | 垂直布局尺寸 |
| `layoutAlign` | string | 布局对齐 |
| `layoutGrow` | number | 布局增长因子 |
| `layoutWrap` | string | 布局换行 |
| `itemReverseZIndex` | boolean | 子项反转 Z 序 |
| `strokesIncludedInLayout` | boolean | 描边计入布局 |

### 文本属性 (text.ts — applyTextProps)

仅适用于 TextNode。

| 属性 | 类型 | 说明 |
|------|------|------|
| `content` / `characters` | string | 文本内容 |
| `fontSize` | number | 字号 |
| `fontFamily` | string | 字体族 (默认使用平台默认字体) |
| `fontStyle` | string | 字体样式 ("Bold"/"Italic" 等) |
| `fontWeight` | number | 字体粗细 (100~900，自动映射) |
| `fontName` | {family, style} | 字体名对象 |
| `textAlign` / `textAlignHorizontal` | "LEFT" \| "CENTER" \| "RIGHT" \| "JUSTIFIED" | 水平对齐 |
| `textAlignVertical` | "TOP" \| "CENTER" \| "BOTTOM" | 垂直对齐 |
| `textAutoResize` | "NONE" \| "WIDTH_AND_HEIGHT" \| "HEIGHT" \| "TRUNCATE" | 自动调整 |
| `textDecoration` | TextDecoration | 文本装饰 |
| `textCase` | TextCase | 大小写 |
| `lineHeight` | number \| LineHeight | 行高 (数字=像素) |
| `letterSpacing` | number \| LetterSpacing | 字间距 (数字=像素) |
| `paragraphSpacing` | number | 段间距 |
| `paragraphIndent` | number | 段落缩进 |
| `fills` / `fill` | Paint[] \| string | 文本填充 |

### fontWeight 映射表

| 数字范围 | 映射样式名 |
|---------|-----------|
| ≤ 100 | Thin |
| 101~200 | Extra Light |
| 201~300 | Light |
| 301~400 | Regular |
| 401~500 | Medium |
| 501~600 | Semi Bold |
| 601~700 | Bold |
| 701~800 | Extra Bold |
| > 800 | Black |

---

## 已知问题映射表

| 截图现象 / 测试失败 | Warning 信号 | 根因 | 修复位置 | 状态 |
|---------------------|-------------|------|---------|------|
| 新建节点的 fontWeight 不生效 | — | batch-design.ts 本地 createNode 绕过 nodes/ 模块 | batch-design.ts L4 import + 删除 L403-516 | ✅ 已修复 (v0.3) |
| 新建节点的 fills 不走 normalize | — | 同上，本地 applyProps 直接 `as Paint[]` | 同上 | ✅ 已修复 (v0.3) |
| MasterGo 上所有文本属性（fontSize/fontWeight/fontStyle）不生效 | 无 warning | MasterGo 的 loadFontAsync 静默失败，不抛异常。请求的字体样式（Bold/Light 等）在 "Source Han Sans" 中可能名称不同或不存在。Fallback 到 Regular 后，后续 applyTextProps 中的 fontWeight 也无法生效，导致 fontSize 等属性全部停留在默认值 12。 | 需要进一步调查 MasterGo 支持的字体样式名列表，可能需要平台特定的字体映射。已修复 createTextNode 的 fallback 链使用平台默认字体，但根本问题是 MasterGo 的字体 API 行为与 Figma 不同。 | 🔍 调查中 |
| "Unknown property X" | `Unknown property "X" on TYPE node` | 属性 X 在 base.ts switch case 中缺失 | base.ts applyBaseProps | — |
| "Failed to set X" | `Failed to set "X" on TYPE: ...` | 属性处理代码有 bug | 对应的 nodes/*.ts | — |
| fontWeight 写 700 但显示不加粗 | 无 warning（字体加载成功但样式不对） | 可能是目标字体不支持 Bold 样式 | 检查可用字体样式，使用 fallback | — |

---

## DSL 最佳实践

### Fills 格式

```javascript
// 推荐：完整的 Paint 对象
fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:1}]

// 简写：hex 字符串（仅支持 SOLID）
fill:"#3B82F6"

// 透明填充
fills:[]

// 半透明
fills:[{type:"SOLID",color:{r:0.25,g:0.48,b:1},opacity:0.5}]
```

### Effects 格式

```javascript
// DROP_SHADOW
effects:[{type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.25},offset:{x:0,y:4},radius:12,spread:0,visible:true}]

// INNER_SHADOW
effects:[{type:"INNER_SHADOW",color:{r:0,g:0,b:0,a:0.1},offset:{x:0,y:2},radius:4,spread:0,visible:true}]

// 多个效果
effects:[
  {type:"DROP_SHADOW",color:{r:0,g:0,b:0,a:0.4},offset:{x:0,y:16},radius:48,spread:-8,visible:true},
  {type:"INNER_SHADOW",color:{r:1,g:1,b:1,a:0.04},offset:{x:0,y:1},radius:0,spread:0,visible:true}
]
```

### Auto Layout

```javascript
// 垂直布局 + 居中
{layoutMode:"VERTICAL",itemSpacing:12,paddingTop:16,paddingRight:16,paddingBottom:16,paddingLeft:16,primaryAxisAlignItems:"CENTER",counterAxisAlignItems:"CENTER"}

// padding 简写
{layoutMode:"HORIZONTAL",padding:16,itemSpacing:8}

// fill_container 宽度（需要父节点有 Auto Layout）
{width:"fill_container",height:"fill_container"}
```

### SVG 节点

```javascript
// SVG 通过 type:"svg" 创建
I(parent,{type:"svg",svg:'<svg xmlns="http://www.w3.org/2000/svg" ...>...</svg>',name:"Icon"})
```

---

## MCP Tool 使用技巧

### batch_design

- **操作上限**: 每次 batch_design 最多 25 个操作
- **binding 名**: 同一次调用内的 binding 名不能重复
- **路径引用**: 用 `"nodeId/childName"` 或 `binding+"/childName"` 引用子节点
- **所有操作是顺序执行的**，一个失败则回滚所有
- **D() 操作**: 只接受 nodeId 字符串，不接受 binding

### batch_get

- **patterns 搜索**: `{name: "xxx"}` 按名称搜索，`{reusable: true}` 搜组件
- **readDepth**: 控制返回子节点层数，默认 1。> 3 可能数据量过大
- **searchDepth**: 控制搜索深度，默认 1

### get_screenshot

- **scale**: 1 为原始大小，2 为 2 倍清晰度。验证用 scale:1 即可，导出用 scale:2
- **返回 base64**: 可以直接作为 image content 给 AI 分析
- **需要 nodeId**: 必须指定截图的节点 ID

### snapshot_layout

- **maxDepth=0**: 只返回目标节点，子节点为 stub
- **maxDepth=1**: 返回目标+子节点详情（默认）
- **problemsOnly=true**: 只返回布局问题（重叠/溢出）
