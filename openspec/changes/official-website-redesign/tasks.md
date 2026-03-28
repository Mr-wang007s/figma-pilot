# Official Website Redesign — Tasks

## Phase 1: i18n 迁移 + 基础架构

### 1. Rspress i18n 配置

- [x] 1.1 创建 `apps/website/i18n.json`：定义导航/侧边栏/首页组件用到的所有 i18n key（guide、gettingStarted、whatCanIDo、mcpConfig、troubleshooting、首页文案等）
- [x] 1.2 修改 `apps/website/rspress.config.ts`：添加 `lang: 'en'`、`locales` 数组（en + zh），配置每个语言的 title/description/label；移除 `globalUIComponents`（不再需要 LangProvider）；更新 `themeConfig` 中的 nav/sidebar 配置方式
- [x] 1.3 简化 `apps/website/theme/index.tsx`：移除 `LangToggle` 引入，恢复为直接导出 Rspress 默认 Layout（不再需要 beforeNavTitle slot）
- [x] 1.4 在 `apps/website/tsconfig.json` 中添加 `paths: { "i18n": ["./i18n.json"] }` 以支持 `useI18n` 类型提示

### 2. 文档目录结构迁移

- [x] 2.1 创建 `docs/en/guide/` 目录，将现有 4 篇 MDX 文件迁移过去，移除所有 `<T>` 组件引用，保留纯英文内容
- [x] 2.2 创建 `docs/zh/guide/` 目录，将现有 4 篇 MDX 文件的中文内容提取为独立文件
- [x] 2.3 创建 `docs/en/index.mdx`：`pageType: custom`，引入 HomePage 组件
- [x] 2.4 创建 `docs/zh/index.mdx`：`pageType: custom`，引入 HomePage 组件（中文版）
- [x] 2.5 创建 `docs/en/_nav.json` 和 `docs/zh/_nav.json`：配置导航栏（使用 i18n key）
- [x] 2.6 创建 `docs/en/guide/_meta.json` 和 `docs/zh/guide/_meta.json`：配置侧边栏（使用 i18n key）

### 3. 清理旧 i18n 代码

- [x] 3.1 删除 `apps/website/i18n/T.tsx`
- [x] 3.2 删除 `apps/website/i18n/context.tsx`
- [x] 3.3 删除 `apps/website/i18n/en.json` 和 `apps/website/i18n/zh.json`
- [x] 3.4 删除 `apps/website/components/LangProvider.tsx` 和 `apps/website/components/LangToggle.tsx`
- [x] 3.5 删除旧的 `docs/index.mdx` 和 `docs/guide/` 目录

### 4. Phase 1 验证

- [x] 4.1 `rspress build` 构建通过
- [x] 4.2 `rspress dev` 启动后验证：英文路由（`/guide/getting-started`）正常、中文路由（`/zh/guide/getting-started`）正常、语言切换功能正常
- [x] 4.3 首页在两种语言下都能正常渲染

---

## Phase 2: 首页重构

### 5. 样式系统搭建

- [x] 5.1 创建 `components/home/shared.module.css`：定义 CSS Variables（品牌色、渐变、表面色、文字色、间距、动画曲线）；定义 `.reveal` / `[data-revealed]` 入场动画基类；定义 `.section` / `.container` 布局基类
- [x] 5.2 创建 `hooks/useScrollReveal.ts`：IntersectionObserver + data-attribute 切换的 hook，支持 threshold 参数，进入视口后自动添加 `data-revealed` 属性并停止观察

### 6. Hero Section

- [x] 6.1 创建 `components/home/HeroSection.tsx` + `HeroSection.module.css`：全屏暗黑背景 + 微弱网格背景效果（纯 CSS）；渐变大标题；副标题（使用 `useI18n` 获取翻译）；两个 CTA 按钮（Get Started + GitHub）；Lucide `Terminal` 图标
- [x] 6.2 在 HeroSection 中实现 DemoAnimation 区域：CSS 模拟的 "命令窗口"——打字机动画；延迟出现的执行结果行；连接线动画（Lucide `ArrowDown`）；底部图片占位（📸 AI 生成的 Figma 设计结果截图）

### 7. How It Works Section

- [x] 7.1 创建 `components/home/HowItWorks.tsx` + `HowItWorks.module.css`：3 个 StepCard，Lucide 图标（`Download` `Link` `Sparkles`）；步骤间连接线；`useScrollReveal` 滚动入场

### 8. Product Demo Section

- [x] 8.1 创建 `apps/website/public/images/` 目录，放入 SVG 占位图 + `ImagePlaceholder` 组件（📸 Figma 插件 MCP 面板截图占位）
- [x] 8.2 创建 `components/home/ProductDemo.tsx` + `ProductDemo.module.css`：左右分栏布局；Lucide 图标（`Wifi` `Clipboard` `Activity` `Cable`）

### 9. Feature Grid Section

- [x] 9.1 创建 `components/home/FeatureGrid.tsx` + `FeatureGrid.module.css`：6 宫格卡片，Lucide 图标（`Paintbrush` `Search` `LayoutGrid` `Palette` `Replace` `Download`）；hover 浮起 + 示例命令

### 10. Compatible Tools Section

- [x] 10.1 创建占位 AI 工具图标：Lucide 图标（`Bot` `Zap` `Code2` `Wind` `Braces`）各带品牌色，后续替换为官方 Logo
- [x] 10.2 创建 `components/home/CompatibleTools.tsx` + `CompatibleTools.module.css`

### 11. CTA + Footer Section

- [x] 11.1 创建 `components/home/CallToAction.tsx` + `CallToAction.module.css`：Lucide 图标（`ArrowRight` `BookOpen` `Stars`）
- [x] 11.2 创建 `components/home/Footer.tsx` + `Footer.module.css`：Lucide 图标（`CodeXml` `Heart`）

### 12. 首页组装

- [x] 12.1 重构 `components/HomePage.tsx`：组合所有 Section 组件
- [x] 12.2 更新 `docs/en/index.mdx` 和 `docs/zh/index.mdx`

### 13. Phase 2 验证

- [x] 13.1 `rspress build` 构建通过
- [x] 13.2 `rspress dev` 启动后验证首页 7 个 Section 全部正常渲染
- [x] 13.3 滚动动画正常触发（修复 CSS Module hash 问题，改用 data-revealed 属性）
- [x] 13.4 中英文切换后首页文案正确变化
- [x] 13.5 移动端响应式布局正常（350px ~ 768px ~ 1200px）

---

## Phase 3: 文档增强 + 收尾

### 14. 文档页增强

- [x] 14.1 Getting Started：使用 `<Steps>` 组件包裹步骤流程；为不同 AI 工具配置添加 `<Tabs>` 切换（Claude Code / Cursor / Other）；添加 `:::tip` 提示框
- [x] 14.2 What Can I Do：每个功能类别添加 Emoji 装饰；添加 `:::tip Try it` 提示框突出示例命令；添加 `<Badge>` 标注工具数量；添加工具参考表格
- [x] 14.3 MCP Configuration：添加 `{3}` 代码行高亮；添加 `:::warning` 提示框（Token 过期注意事项）；添加 `<Tabs>` 组件切换不同 AI 工具配置
- [x] 14.4 Troubleshooting：使用 `<details>` 折叠面板组织问题列表；添加 `:::info` 提示框

### 15. 响应式 + 无障碍

- [x] 15.1 所有 Section 组件添加 `prefers-reduced-motion` 媒体查询（shared.module.css + HeroSection.module.css）
- [x] 15.2 检查首页在 375px 和 768px 断点的布局（所有 CSS Module 都有响应式断点）
- [x] 15.3 确保所有图片有 `alt` 属性，CTA 按钮有文字内容

### 16. 最终验证

- [x] 16.1 `rspress build` 全量构建通过，无 error
- [x] 16.2 英文首页 + 文档全流程验证
- [x] 16.3 中文首页 + 文档全流程验证
- [x] 16.4 语言切换在首页和文档页均正常
- [x] 16.5 移动端响应式验证
- [x] 16.6 暗黑模式下所有元素视觉正确
