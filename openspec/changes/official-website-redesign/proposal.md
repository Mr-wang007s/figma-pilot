# Proposal: Official Website Redesign

## Why

当前 design-pilot 官网（`apps/website`）存在严重的品质问题：

1. **视觉冲击力不足**——首页仅有一个渐变标题 + 3 张纯文字卡片，全部使用 inline style，没有动画、没有背景效果、没有产品截图/演示
2. **内容单薄**——首页只有 Hero + Feature Cards 两个区域，缺少 How it Works 流程、产品演示、兼容工具展示、CTA 引导等关键内容
3. **没有产品展示**——用户无法在官网上看到 design-pilot 的实际界面和使用效果
4. **i18n 实现粗糙**——使用自定义 `<T en={...} zh={...} />` 组件在 MDX 中内嵌双语，导致源码可读性极差、SEO 不友好、无法利用 Rspress 原生 i18n
5. **文档缺少引导**——Getting Started 等文档页是纯文字步骤，没有截图、Tab 组件、提示框等辅助元素

目标受众是**设计师**——他们期望视觉精美、情感化、结果导向的呈现方式，而非技术文档风格。

参考标杆：Cursor（沉浸式 IDE 演示 + 大佬引言）、v0.dev（强交互入口 + 用户案例）。

## What Changes

### 1. 首页全面重构

将 `HomePage.tsx` 从当前的 2 个区域扩展为 7 个 Section：

- **Hero Section**——全屏暗黑背景 + 渐变标题 + 副标题 + CTA 按钮 + CSS 模拟的 AI→Figma 动画演示
- **How it Works**——3 步流程（安装插件 → 连接 AI → 自然语言设计），每步配动画图标
- **Product Demo**——插件真实截图 + 功能亮点列表，左右布局
- **Feature Grid**——6 宫格特性展示，hover 浮起效果 + 示例命令
- **Compatible Tools**——支持的 AI 工具 Logo 展示（Claude Code / Cursor / CodeBuddy / Windsurf 等）
- **Final CTA**——再次引导，"Ready to let AI design for you?"
- **Footer**——MIT Licensed / GitHub / 版权信息

### 2. i18n 架构迁移

从自定义 `<T>` 组件迁移到 Rspress 原生 i18n 多目录方案：

```
docs/
├── en/
│   ├── index.mdx
│   └── guide/
│       ├── getting-started.mdx
│       ├── what-can-i-do.mdx
│       ├── mcp-config.mdx
│       └── troubleshooting.mdx
└── zh/
    ├── index.mdx
    └── guide/
        ├── getting-started.mdx
        ├── what-can-i-do.mdx
        ├── mcp-config.mdx
        └── troubleshooting.mdx
```

URL 结构：`/en/guide/getting-started` 和 `/zh/guide/getting-started`，默认语言为英文。

### 3. 样式系统重构

- 从 inline style 迁移到 CSS Modules + CSS Variables
- 以暗黑主题为主基调（匹配插件风格）
- 动画使用纯 CSS animation + IntersectionObserver，零额外依赖

### 4. 文档页增强

- 添加插件截图引导每个步骤
- 使用 Rspress 内置组件（Tab、Tip/Warning 提示框）
- 为不同 AI 工具（Cursor / Claude Code）的配置使用 Tab 切换

### 5. 清理旧 i18n 代码

移除不再需要的文件：
- `i18n/T.tsx`、`i18n/context.tsx`、`i18n/en.json`、`i18n/zh.json`
- `components/LangProvider.tsx`、`components/LangToggle.tsx`
- `theme/index.tsx`（简化为不再需要自定义 Layout）

## Capabilities

### New Capabilities

- `website-hero-section`: 全屏沉浸式 Hero，含 CSS 模拟的 AI→Figma 演示动画
- `website-how-it-works`: 3 步流程引导区
- `website-product-demo`: 产品截图展示区
- `website-feature-grid`: 6 宫格特性卡片，含 hover 动画和示例命令
- `website-compatible-tools`: AI 工具兼容性展示
- `website-scroll-animations`: 滚动触发的入场动画（IntersectionObserver + CSS）
- `website-rspress-i18n`: 基于 Rspress 原生的多目录 i18n

### Modified Capabilities

- `website-homepage`: 从 134 行简单组件重构为多 Section 丰富页面
- `website-docs`: 添加截图、Tab 组件、提示框等辅助元素
- `website-styling`: 从 inline style 迁移到 CSS Modules

### Removed Capabilities

- `website-custom-i18n`: 移除自定义 `<T>` 组件和 LangProvider/LangToggle

## Impact

- **新增文件**: ~15 个（首页子组件 + CSS Modules + 各语言 MDX）
- **删除文件**: ~6 个（旧 i18n 相关代码）
- **修改文件**: ~5 个（`rspress.config.ts`、`theme/index.tsx`、`docs/index.mdx` 等）
- **新增依赖**: 无（纯 CSS 动画，不引入 framer-motion 等库）
- **向后兼容**: URL 结构变化（增加语言前缀 `/en/`、`/zh/`），需要考虑旧链接重定向
- **构建影响**: 无，Rspress 原生支持 i18n 多目录
