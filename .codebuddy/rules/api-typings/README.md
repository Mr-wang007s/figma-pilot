# Plugin API Typings（只读真相源）

本目录存放两个插件平台的官方 TypeScript 声明文件，供 AI 和开发者在生成/修改插件代码前**核对字段名、方法签名、枚举值**使用。

## 文件清单

| 文件 | 来源包 | 版本 | 字节 |
|---|---|---|---|
| `mastergo-plugin-api.d.ts` | [`@mastergo/plugin-typings`](https://www.npmjs.com/package/@mastergo/plugin-typings) | 2.10.0 | ~70 KB |
| `figma-plugin-api.d.ts`    | [`@figma/plugin-typings`](https://www.npmjs.com/package/@figma/plugin-typings) | 1.123.0 | ~434 KB |

> 这两份 `.d.ts` 是从本地 `node_modules/@mastergo/plugin-typings/dist/index.d.ts` 和 `node_modules/@figma/plugin-typings/plugin-api.d.ts` 拷贝而来。

## 更新方式

```bash
# 在 figma-pilot 仓库根目录
cp node_modules/@mastergo/plugin-typings/dist/index.d.ts .codebuddy/rules/api-typings/mastergo-plugin-api.d.ts
cp node_modules/@figma/plugin-typings/plugin-api.d.ts       .codebuddy/rules/api-typings/figma-plugin-api.d.ts
```

升级 npm 包后务必同步这两份文件，并在 `plugin-api-reference.md` 顶部更新版本号。

## 使用建议

1. **先查再写**：修改 `apps/mastergo-plugin/**` 或 `apps/figma-plugin/**` 下的代码前，先 `grep` 这份 d.ts 验证你要写的字段名是否存在、类型是什么。
2. **差异速查**：端到端差异对照请看 `../plugin-api-reference.md`，涵盖 auto-layout、TextNode range API、Paint 结构、节点创建等最容易踩坑的点。
3. **别用记忆**：两个 API 高度相似但字段名有系统性不同（`layoutMode` vs `flexMode`、`primaryAxisAlignItems` vs `mainAxisAlignItems`、`SPACE_BETWEEN` vs `SPACING_BETWEEN` …），凭记忆写基本会错。

## 已知关键差异（完整列表见 `plugin-api-reference.md`）

- **全局**：`figma` ↔ `mg`
- **SceneNode**：`visible` / `locked` ↔ `isVisible` / `isLocked`
- **auto-layout**：`layoutMode` ↔ `flexMode`；`primaryAxisAlignItems` ↔ `mainAxisAlignItems`；`SPACE_BETWEEN` ↔ `SPACING_BETWEEN`；`counterAxisAlignItems` ↔ `crossAxisAlignItems`；`layoutAlign` ↔ `alignSelf`；`layoutGrow` ↔ `flexGrow`
- **TextNode**：Figma 直接属性 ↔ MasterGo `setRange*` 方法
- **Paint**：Figma `SolidPaint.opacity` 外层 ↔ MasterGo 折入 `color.a`；`gradientTransform` ↔ `transform`；`imageHash` ↔ `imageRef`
- **SVG**：`createNodeFromSvg` 同步 ↔ `createNodeFromSvgAsync` 异步
- **FrameNode**：Figma 有 `resize()` ↔ MasterGo 直接赋 `width`/`height`
