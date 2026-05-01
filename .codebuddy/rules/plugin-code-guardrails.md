---
description: Plugin 代码生成硬性约束 —— 修改 apps/mastergo-plugin 或 apps/figma-plugin 前必须先查官方 d.ts。
alwaysApply: true
---

# Plugin Code Generation Guardrails

## 规则生效时机

当用户请求涉及以下场景时，本规则自动生效：
- 修改 `apps/mastergo-plugin/**/*.ts` 或 `apps/figma-plugin/**/*.ts`
- 调用 `mg.*`、`figma.*` 全局 API
- 操作 `SceneNode`、`FrameNode`、`TextNode`、`Paint`、auto-layout 等节点 API
- 生成 MasterGo 插件或 Figma 插件相关代码

## 硬性要求

**在编写/修改插件代码前，必须先读取对应平台的官方 TypeScript 声明文件**：

- MasterGo 任务 → `.codebuddy/rules/api-typings/mastergo-plugin-api.d.ts`（`@mastergo/plugin-typings@2.10.0`）
- Figma 任务    → `.codebuddy/rules/api-typings/figma-plugin-api.d.ts`（`@figma/plugin-typings@1.123.0`）
- 跨端适配 → 两份都查

**具体动作**：对目标接口/方法/枚举值使用 `search_content`（推荐）或 `read_file` 查验，**不要凭记忆写字段名**。

## 详细差异速查

完整的 MasterGo vs Figma 差异对照表（auto-layout、TextNode range API、Paint 结构、节点创建等）见：

**[`.codebuddy/rules/plugin-api-reference.md`](./plugin-api-reference.md)**

该文件含：
- 12 类差异速查表
- 常见"静默失败"症状 → 原因 → 修复清单
- MasterGo 正确的完整调用示例

## 禁止事项

- ❌ 直接 `(node as any).xxx = yyy` 绕过类型检查，然后默认它会生效
- ❌ 在 MasterGo `TextNode` 上直接赋 `fontSize / fontName / fills`（必须用 `setRange*`）
- ❌ 在 MasterGo 上调用 `FrameNode.resize(w, h)`（该方法不存在）
- ❌ 使用 `createNodeFromSvg`（MasterGo 只有 `createNodeFromSvgAsync`）
- ❌ 以 Figma 的属性名（`layoutMode` / `primaryAxisAlignItems` / `SPACE_BETWEEN` / `layoutAlign` / `layoutGrow` / `visible` / `locked`）写 MasterGo 代码

## 验证清单

在提交 MasterGo / Figma 插件代码改动前必须确认：
1. ✅ 改动涉及的每个 API 名都在对应 `.d.ts` 中存在（用 `search_content` 查证）
2. ✅ `npm run typecheck` 通过
3. ✅ `npm run build:code`（MasterGo）/ `npm run build`（Figma）通过
4. ✅ 若适配 DSL，在 base 层做双向别名映射而不是要求调用侧改名
