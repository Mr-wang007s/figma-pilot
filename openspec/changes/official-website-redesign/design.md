# Official Website Redesign — Design

## Context

design-pilot 官网基于 Rspress v2 构建（`apps/website`），当前为极简状态：一个 134 行的 `HomePage.tsx`（inline style + 3 张 Feature Card）+ 4 篇 MDX 文档（内嵌自定义 `<T en={} zh={} />` 双语组件）。目标受众为**设计师**，需要视觉精美、结果导向、低认知负担的呈现。

## Goals / Non-Goals

**Goals:**
- 首页重构为 7 个 Section 的完整 Landing Page，含动画和产品演示
- i18n 迁移到 Rspress 原生多目录方案（`/en/` + `/zh/`）
- 样式从 inline style 迁移到 CSS Modules + CSS Variables
- 文档页添加截图、Tab 组件、提示框等辅助元素
- 纯 CSS 动画实现滚动入场效果，零额外依赖
- 暗黑主题为主基调，匹配插件 UI 风格

**Non-Goals:**
- 引入 framer-motion 或其他动画库（纯 CSS 足够）
- 实现博客/Changelog 功能（V1 只做 Landing Page + 文档）
- 录制产品演示视频（使用静态截图 + CSS 模拟动画）
- 搭建 CMS 或动态内容系统
- 支持 3 种以上语言（V1 仅 en + zh）

## Decisions

### Decision 1: i18n 采用 Rspress 原生多目录方案

**Choice**: 使用 Rspress 内置 i18n，按语言分目录组织文档。

```
docs/
├── en/
│   ├── index.mdx           ← 英文首页
│   └── guide/
│       ├── _meta.json      ← 侧边栏配置
│       ├── getting-started.mdx
│       ├── what-can-i-do.mdx
│       ├── mcp-config.mdx
│       └── troubleshooting.mdx
├── zh/
│   ├── index.mdx           ← 中文首页
│   └── guide/
│       ├── _meta.json
│       ├── getting-started.mdx
│       ├── what-can-i-do.mdx
│       ├── mcp-config.mdx
│       └── troubleshooting.mdx
└── (删除旧的 index.mdx 和 guide/ 目录)
```

`rspress.config.ts` 配置：

```typescript
export default defineConfig({
  lang: 'en',           // 默认英文，英文路由无前缀
  locales: [
    { lang: 'en', label: 'English', title: 'design-pilot', description: '...' },
    { lang: 'zh', label: '简体中文', title: 'design-pilot', description: '...' },
  ],
});
```

URL 规则：
- 英文（默认）: `/guide/getting-started`（无前缀）
- 中文: `/zh/guide/getting-started`

**Rationale**:
- 每个 MDX 文件是纯净的 Markdown，可读性好
- Rspress 自动处理语言切换 UI、路由、SEO meta
- 每个语言可以独立定制内容和导航结构
- 移除自定义 `<T>` 组件和 LangProvider，减少约 170 行代码

**Alternatives considered**:
- 保持自定义 `<T>` 组件但优化实现: 本质问题未解决（MDX 源码仍不可读）
- 使用 `react-i18next`: 过度设计，Rspress 原生方案更简洁

### Decision 2: 首页组件化架构

**Choice**: 将首页拆分为独立的 Section 组件，每个组件有自己的 CSS Module。

```
components/
├── home/
│   ├── HeroSection.tsx          + HeroSection.module.css
│   ├── HowItWorks.tsx           + HowItWorks.module.css
│   ├── ProductDemo.tsx          + ProductDemo.module.css
│   ├── FeatureGrid.tsx          + FeatureGrid.module.css
│   ├── CompatibleTools.tsx      + CompatibleTools.module.css
│   ├── CallToAction.tsx         + CallToAction.module.css
│   ├── Footer.tsx               + Footer.module.css
│   └── shared.module.css        ← 共享 CSS Variables + 动画
├── HomePage.tsx                 ← 组合所有 Section
└── (删除旧的 LangProvider / LangToggle)
```

**Rationale**:
- 每个 Section 独立开发和测试
- CSS Module 自动作用域隔离，不污染 Rspress 默认主题
- 方便后续独立替换或增删 Section

### Decision 3: CSS Variables 作为设计系统基础

**Choice**: 定义一组 CSS Variables 作为首页的视觉基础，复用 Rspress 主题变量并扩展。

```css
/* shared.module.css */
:root {
  /* Brand */
  --dp-brand: #6366f1;
  --dp-brand-light: #818cf8;
  --dp-brand-dark: #4f46e5;

  /* Gradient */
  --dp-gradient: linear-gradient(135deg, #6366f1, #8b5cf6, #a78bfa);

  /* Surface (暗黑主题) */
  --dp-bg-primary: #0a0a0f;
  --dp-bg-secondary: #111118;
  --dp-bg-card: #16161f;
  --dp-border: rgba(255, 255, 255, 0.08);

  /* Text */
  --dp-text-primary: #f0f0f5;
  --dp-text-secondary: #9898a8;
  --dp-text-accent: #a78bfa;

  /* Spacing */
  --dp-section-padding: 80px 24px;
  --dp-max-width: 1100px;

  /* Animation */
  --dp-ease: cubic-bezier(0.16, 1, 0.3, 1);
  --dp-duration: 0.6s;
}
```

**Rationale**:
- 集中管理颜色/间距，全局一致
- 暗黑色系匹配插件 UI（深灰 + 紫色渐变品牌色）
- 方便后续添加亮色主题支持

### Decision 4: 滚动动画使用 IntersectionObserver + CSS

**Choice**: 自定义 `useScrollReveal` hook，配合 CSS class 切换实现入场动画。

```typescript
// hooks/useScrollReveal.ts
function useScrollReveal(ref: RefObject<HTMLElement>, options?: { threshold?: number }) {
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          observer.unobserve(entry.target);
        }
      },
      { threshold: options?.threshold ?? 0.15 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
}
```

```css
/* 入场动画基础 */
.reveal {
  opacity: 0;
  transform: translateY(30px);
  transition: opacity var(--dp-duration) var(--dp-ease),
              transform var(--dp-duration) var(--dp-ease);
}
.reveal.revealed {
  opacity: 1;
  transform: translateY(0);
}
```

**Rationale**:
- 零依赖，纯 Web API
- 性能好（IntersectionObserver 不阻塞主线程）
- 动画简洁不花哨，适合工具类产品

### Decision 5: Hero Section 的 AI→Figma 演示采用 CSS 模拟

**Choice**: 使用 CSS 动画模拟一个 "打字机输入命令 → 工具执行 → 设计生成" 的效果，而非嵌入视频。

```
┌──────────────────────────────────────────────────────┐
│  ┌─ AI Command ─────────────────────────────────┐    │
│  │                                               │    │
│  │  > "Create a login card with email,           │    │
│  │     password fields and a submit button"      │    │ ← 打字机动画
│  │                                               │    │
│  │  ✓ batch_design: Created 6 nodes              │    │ ← 延迟出现
│  │  ✓ Screenshot verified ✅                     │    │ ← 延迟出现
│  └───────────────────────────────────────────────┘    │
│                                                        │
│         ↓ 连接线动画（虚线 + 流动）                     │
│                                                        │
│  ┌─ Figma Plugin ───────────────────────────────┐    │
│  │                                               │    │
│  │  [插件截图]                                   │    │ ← 真实截图
│  │                                               │    │
│  └───────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────┘
```

**Rationale**:
- 不需要录制视频，减少维护成本
- CSS 动画加载快，不影响首屏性能
- 可以精确控制节奏和视觉效果
- 后续可以用真实 GIF/视频替换

**Alternatives considered**:
- 嵌入 YouTube/视频: 加载慢，依赖外部服务
- Lottie 动画: 需要设计师制作 AE 动画文件，成本高
- 静态截图: 没有动感，不够吸引人

### Decision 6: 产品截图使用 `public/` 目录存放

**Choice**: 截图放在 `apps/website/public/images/` 下，MDX 和组件中通过 `/images/xxx.png` 引用。

```
apps/website/
├── public/
│   └── images/
│       ├── plugin-mcp-panel.png      ← 插件 MCP 面板截图
│       ├── plugin-chat-panel.png     ← 插件 Chat 面板截图（后续补充）
│       ├── tools/
│       │   ├── claude-code.svg       ← AI 工具 Logo
│       │   ├── cursor.svg
│       │   ├── codebuddy.svg
│       │   └── windsurf.svg
│       └── guide/
│           ├── step-install.png      ← 文档步骤截图（后续补充）
│           └── step-connect.png
```

**Rationale**:
- Rspress 的 `public/` 目录内容会直接复制到构建输出
- 路径简单直观（`/images/plugin-mcp-panel.png`）
- 方便后续增减图片资源

### Decision 7: 导航和侧边栏使用 `_nav.json` + `_meta.json`

**Choice**: 使用 Rspress 原生的文件系统约定配置导航和侧边栏，配合 `i18n.json`。

```json
// i18n.json (项目根目录)
{
  "guide": { "en": "Guide", "zh": "指南" },
  "gettingStarted": { "en": "Getting Started", "zh": "快速开始" },
  "whatCanIDo": { "en": "What Can I Do?", "zh": "功能概览" },
  "mcpConfig": { "en": "MCP Configuration", "zh": "MCP 配置" },
  "troubleshooting": { "en": "Troubleshooting", "zh": "故障排除" }
}
```

```json
// docs/en/_nav.json (和 docs/zh/_nav.json 相同结构)
[
  { "text": "guide", "link": "/guide/getting-started" }
]
```

```json
// docs/en/guide/_meta.json
[
  { "type": "file", "name": "getting-started", "label": "gettingStarted" },
  { "type": "file", "name": "what-can-i-do", "label": "whatCanIDo" },
  { "type": "file", "name": "mcp-config", "label": "mcpConfig" },
  { "type": "file", "name": "troubleshooting", "label": "troubleshooting" }
]
```

**Rationale**:
- 利用 Rspress 原生能力，自动处理语言切换
- `i18n.json` 中的 key 同时服务于导航、侧边栏和自定义组件
- 文件系统约定 > 集中配置，更直观

## Architecture: 首页组件层级

```
HomePage
 │
 ├── HeroSection
 │   ├── 标题/副标题/CTA 按钮
 │   └── DemoAnimation (CSS 模拟的 AI→Figma 流程)
 │       ├── CommandWindow (打字机效果)
 │       └── PluginPreview (真实截图 + 发光边框)
 │
 ├── HowItWorks
 │   ├── StepCard × 3 (安装/连接/设计)
 │   └── ConnectionLine (步骤间连接动画)
 │
 ├── ProductDemo
 │   ├── PluginScreenshot (左侧大图)
 │   └── HighlightList (右侧功能亮点)
 │
 ├── FeatureGrid
 │   └── FeatureCard × 6 (hover 浮起 + 示例命令)
 │
 ├── CompatibleTools
 │   └── ToolLogo × N (AI 工具图标滚动展示)
 │
 ├── CallToAction
 │   └── CTA 标题 + 按钮组
 │
 └── Footer
     └── 链接 + 版权
```

## Data Flow: i18n 文本流转

```
i18n.json (定义 key → 多语言值)
     │
     ├── rspress.config.ts (locales 配置)
     │   └── Rspress 核心处理路由/语言切换
     │
     ├── _nav.json / _meta.json (使用 key 引用)
     │   └── Rspress 自动翻译导航/侧边栏
     │
     └── 自定义组件 (useI18n hook)
         └── HomePage 等组件获取翻译文本
```

## 文件变更清单

### 新增文件

```
apps/website/
├── i18n.json                              ← i18n 文本定义
├── public/images/
│   └── plugin-mcp-panel.png               ← 插件截图
├── components/home/
│   ├── HeroSection.tsx + .module.css
│   ├── HowItWorks.tsx + .module.css
│   ├── ProductDemo.tsx + .module.css
│   ├── FeatureGrid.tsx + .module.css
│   ├── CompatibleTools.tsx + .module.css
│   ├── CallToAction.tsx + .module.css
│   ├── Footer.tsx + .module.css
│   └── shared.module.css
├── hooks/
│   └── useScrollReveal.ts
├── docs/en/
│   ├── _nav.json
│   ├── index.mdx
│   └── guide/
│       ├── _meta.json
│       ├── getting-started.mdx
│       ├── what-can-i-do.mdx
│       ├── mcp-config.mdx
│       └── troubleshooting.mdx
└── docs/zh/
    ├── _nav.json
    ├── index.mdx
    └── guide/
        ├── _meta.json
        ├── getting-started.mdx
        ├── what-can-i-do.mdx
        ├── mcp-config.mdx
        └── troubleshooting.mdx
```

### 修改文件

```
apps/website/
├── rspress.config.ts                      ← 添加 locales + lang 配置
├── components/HomePage.tsx                ← 重构为组合 Section 组件
└── theme/index.tsx                        ← 简化（移除 LangToggle）
```

### 删除文件

```
apps/website/
├── i18n/T.tsx
├── i18n/context.tsx
├── i18n/en.json
├── i18n/zh.json
├── components/LangProvider.tsx
├── components/LangToggle.tsx
├── docs/index.mdx                         ← 替换为 docs/en/index.mdx
└── docs/guide/                            ← 替换为 docs/en/guide/ + docs/zh/guide/
    ├── getting-started.mdx
    ├── what-can-i-do.mdx
    ├── mcp-config.mdx
    └── troubleshooting.mdx
```

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Rspress v2 i18n 行为与文档不符 | Medium | Medium | 先做 i18n 迁移验证构建，再做首页重构 |
| CSS 模拟动画在移动端表现差 | Low | Low | 使用 `prefers-reduced-motion` 媒体查询降级 |
| 旧 URL 断链（缺少语言前缀） | Medium | Low | 英文为默认语言，无前缀，与旧 URL 兼容 |
| 截图资源后续需要更新 | High | Low | 截图放 `public/images/`，随时替换 |
| 首页内容偏多导致加载慢 | Low | Low | CSS 动画轻量，图片使用 WebP + lazy load |

## Implementation Strategy

分 3 个 Phase，每个 Phase 可独立验证：

### Phase 1: i18n 迁移 + 基础架构
- 配置 Rspress 原生 i18n
- 创建 `docs/en/` + `docs/zh/` 目录结构
- 迁移 4 篇文档到新结构（内容不变，只去掉 `<T>` 组件）
- 删除旧 i18n 代码
- 验证构建 + 语言切换功能

### Phase 2: 首页重构
- 创建 CSS Variables 和 shared.module.css
- 实现 `useScrollReveal` hook
- 逐一实现 7 个 Section 组件
- 组合到 HomePage.tsx
- 验证首页效果

### Phase 3: 文档增强 + 收尾
- 文档添加截图引导
- 添加 Tab 组件（不同 AI 工具配置）
- 添加 Tip/Warning 提示框
- 响应式适配检查
- 最终验证
