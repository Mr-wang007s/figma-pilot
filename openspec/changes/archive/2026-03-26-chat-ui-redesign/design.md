# Chat UI Redesign — Design

## Context

Design Pilot 的 Chat UI 已完成 Phase 1-2 功能开发（Agent Loop、工具调用、上下文注入、自动验证），但首屏体验停留在"配置表单"状态，且消息渲染能力不足。本次重构聚焦于：

1. 服务端 API Key 预埋（AiCodeWith 唯一渠道）
2. Welcome Screen 品牌化重设计
3. ChatInput 模型选择器内嵌
4. 移除多余的配置组件
5. **Thinking/Reasoning 可视化**（Claude extended thinking 全链路打通）
6. **Markdown 渲染升级**（react-markdown 替代自制正则）

## Goals / Non-Goals

**Goals:**
- 用户打开 Chat Tab 即可直接对话，零配置
- Welcome Screen 传递产品价值和品牌温度
- 模型切换能力保留但弱化（嵌入输入框底部）
- API Key 安全存储在服务端环境变量
- AI 思考过程可视化——ThinkingBlock 可折叠面板 + ThinkingBar 状态指示
- 产品级 Markdown 渲染——代码块、表格、标题、引用

**Non-Goals:**
- 新增对话管理 UI（历史对话切换留到后续）
- 多 Provider 回归（当前固定 AiCodeWith）
- 动态 Lottie 动画（V1 用静态 SVG）
- 代码块语法高亮（V1 仅样式区分，highlight.js 留到后续）

## Decisions

### Decision 1: API Key 预埋选服务端环境变量

**Choice**: 在 `agent.service.ts` 中增加 `process.env.BUILTIN_API_KEY` fallback，客户端不传 apiKey 时自动使用。

```
apiKey 优先级:
  1. 客户端传入的 config.apiKey (保留扩展性)
  2. process.env.BUILTIN_API_KEY (内置 key)
  3. '' (空 → 报错)
```

**Rationale**:
- API Key 不暴露在前端 JS bundle 中（Figma 插件包可被解压查看）
- Railway 部署已有 env var 管理能力，加一个变量成本为零
- 保留客户端 override 能力，为将来"用户自带 Key"留口子

**Alternatives considered**:
- 前端 `import.meta.env.VITE_BUILTIN_API_KEY`: Key 明文嵌入 JS bundle，安全风险高 ❌
- 前端加密后嵌入 + 服务端解密: 过度设计，且加密密钥也在前端 ❌

### Decision 2: AiCodeWith 唯一渠道，移除 Provider 切换

**Choice**: 移除 DeepSeek provider，简化 `PROVIDER_PRESETS` 为单一 AiCodeWith，UI 层不再展示 Provider/Endpoint 选择。

**Rationale**:
- 用户是设计师，不应关心"Provider 是什么"
- AiCodeWith 已封装 Claude API，用户无需知道底层模型提供商
- 减少认知负担：唯一选择 = 最优选择
- 保留模型切换（Sonnet 4 / Opus 4 / Haiku 4），用户可按需选择

**服务端 Provider 代码保留**:
- `AIProviderFactory`、`AnthropicProvider`、`DeepSeekProvider` 保留不删
- 仅 UI 层移除多 Provider 选择
- 服务端仍接受 `config.provider` 参数，为将来开放多 Provider 留口子

### Decision 3: Logo 采用 Figma 图层交叠风格

**Choice**: SVG 静态 Logo，设计概念为"两个圆角矩形交叠 + 中心星点"。

```
  ┌──────────┐
  │ ┌──────────┐
  │ │    ✦     │  ← 两个圆角矩形交叠
  └─│          │     背景层: blue-500/20 (半透明)
    └──────────┘     前景层: violet-500/20 (半透明)
                     中心: ✦ 星点 (blue-400 实色)
                     size: 48x48px
```

**Rationale**:
- 呼应 Figma 的"图层"概念
- 渐变色 blue→violet 与现有 UI 色彩系统一致（accent 蓝色 + AmbientGlow 紫色）
- SVG 体积小（<1KB），无额外依赖
- 简洁几何图形，在 12px-48px 范围内都清晰

### Decision 4: 模型选择器嵌入 ChatInput 底部

**Choice**: ChatInput 组件内部新增底部工具栏，包含紧凑型模型选择器和设置按钮。

```
┌──────────────────────────────────────┐
│  描述你想要的设计...              ✈️  │  ← textarea + 发送按钮
├──────────────────────────────────────┤
│  🤖 Claude Sonnet 4 ▼          ⚙️   │  ← 底部工具栏
└──────────────────────────────────────┘
```

**Rationale**:
- 参考主流 AI 聊天产品（参考截图），模型选择在输入框附近
- 不占用消息区域空间（原方案 Agent 状态栏占了一行）
- 用户在输入前即可看到当前模型，随时切换
- ⚙️ 按钮打开设置弹窗（未来扩展：连接状态、高级设置）

### Decision 5: Settings 用 Modal 弹窗而非内联展开

**Choice**: 点击 ⚙️ 打开 Modal 弹窗，而非在消息区域内联展开配置。

**Rationale**:
- Figma Plugin 宽度仅 ~350px，内联展开配置表单会挤压消息区域
- Modal 有明确的打开/关闭语义，不影响聊天上下文
- V1 设置弹窗内容极简（仅模型切换 + 连接状态），后续可扩展

### Decision 6: UI 组件采用 prompt-kit copy-paste 参考策略

**Choice**: 参考 [prompt-kit](https://prompt-kit.com/) 组件设计，以 copy-paste 方式提取所需组件源码到项目中，而非引入完整 UI 框架。

```
方案对比:

                    assistant-ui    prompt-kit      Vercel AI SDK    TDesign Chat
                    ──────────      ──────────      ─────────────    ────────────
接入方式            npm 包 (runtime)  copy-paste      npm 包 (hook)    npm 包
Thinking 组件       ⚠️ 无原生        ✅ 3 个组件      ⚠️ reasoning     ✅ 思考态
Tool Call 组件      ✅ 内置          ✅ Tool 组件     ✅ toolInvocation ✅
Markdown            ✅               ✅               ✅               ✅
Figma Plugin 兼容   ❌ runtime 冲突   ✅ 零依赖       ⚠️ 需 Next.js    ⚠️ 设计体系不同
Bundle 影响         ~50KB+           0 (源码)         ~30KB+          ~80KB+
```

**Rationale**:
- Figma Plugin 通过 `vite-plugin-singlefile` 打包为单一 HTML，bundle 体积敏感
- 已有 `useChat` hook + `agent-manager` SSE 通信层，不需要框架级 runtime
- prompt-kit 基于 **Tailwind CSS + shadcn/ui**，与当前项目技术栈完全匹配
- copy-paste 模式可完全自定义，适配暗黑主题和 350px 窄屏
- 重点参考组件：`Thinking Bar`、`Chain of Thought`（→ ThinkingBlock）、`Reasoning`、`Tool`、`Markdown`

**Alternatives considered**:
- 引入 assistant-ui 完整框架：自带 runtime 与已有 useChat 冲突，且增加 50KB+ bundle ❌
- 引入 Vercel AI SDK useChat：假设 Next.js 后端路由，与 NestJS SSE 不匹配 ❌
- 引入 TDesign AI Chat：React 版刚发布，设计体系与 Figma Plugin 暗黑主题不兼容 ❌

### Decision 7: Thinking 展示全链路设计

**Choice**: 从 Server 到 UI 全链路打通 Claude extended thinking，采用可折叠面板 + 状态指示条的双组件方案。

```
                      数据链路
                      ════════

Anthropic API                 Server                        SSE                      Plugin UI
┌─────────────┐      ┌────────────────────┐      ┌──────────────────┐      ┌────────────────────────┐
│ content_block│      │ ChatCompletionChunk│      │ AgentSSEEvent    │      │ ChatState              │
│  type:       │      │                    │      │                  │      │                        │
│  "thinking"  │ ───> │ { type:            │ ───> │ { event:         │ ───> │ thinkingContent: ''    │
│  text: "..."│      │   'thinking_delta',│      │   'thinking'     │      │ isThinking: true       │
│              │      │   content: '...' } │      │   data: {        │      │                        │
│ content_block│      │                    │      │     content,     │      │ ThinkingBlock          │
│  type:       │      │ { type:            │      │     done } }     │      │  ┌─ 🧠 思考中... ─────┐│
│  "text"      │ ───> │   'thinking_done'} │      │                  │      │  │ 正在分析设计布局... ││
│              │      │                    │      │                  │      │  │ 用户需要一个...     ││
└─────────────┘      └────────────────────┘      └──────────────────┘      │  └──────────── ▼ 折叠 ┘│
                                                                            │                        │
                                                                            │ ThinkingBar            │
                                                                            │  🧠 思考了 3.2s        │
                                                                            └────────────────────────┘

                      UI 组件交互
                      ════════════

Thinking 进行中:                    Thinking 完成:
┌────────────────────────────┐     ┌────────────────────────────┐
│ 🧠 正在思考...              │     │ 🧠 思考了 3.2s         ▶   │  ← 折叠态，点击可展开
│ ┌────────────────────────┐ │     └────────────────────────────┘
│ │ 分析用户请求...          │ │        点击展开 ↓
│ │ 需要创建一个按钮组件    │ │     ┌────────────────────────────┐
│ │ 检查设计系统变量...     │ │     │ 🧠 思考了 3.2s         ▼   │
│ │ ▌(流式光标)             │ │     │ ┌────────────────────────┐ │
│ └────────────────────────┘ │     │ │ 分析用户请求...          │ │
└────────────────────────────┘     │ │ 需要创建一个按钮组件    │ │
                                    │ │ 检查设计系统变量...     │ │
                                    │ └────────────────────────┘ │
                                    └────────────────────────────┘
```

**Rationale**:
- Claude Sonnet 4 / Opus 4 支持 extended thinking，思考过程对设计师有价值
- 可折叠面板：thinking 内容通常较长，完成后自动折叠不占空间
- ThinkingBar：thinking 完成后的紧凑摘要（时长），点击展开查看详情
- 流式渲染：thinking token 实时追加，带打字光标效果
- 合并 SSE 事件：将 `thinking_delta` 和 `thinking_done` 合并为单一 `thinking` 事件（`{ content, done }`），减少事件类型数量

**Alternatives considered**:
- 不展示 thinking（直接跳过）：浪费了产品差异化机会 ❌
- 全部内联展示（不折叠）：thinking 可能占数百行，挤掉有用内容 ❌
- Tab 切换展示（Thinking/Response 两个 Tab）：过度设计，350px 空间不够 ❌

### Decision 8: Markdown 渲染用 react-markdown 替代自制正则

**Choice**: 引入 `react-markdown` + `remark-gfm`，替代现有的 `MarkdownContent` 正则渲染函数。

```
现有渲染能力:             升级后渲染能力:
────────────             ────────────────
✅ **bold**              ✅ **bold**
✅ `inline code`         ✅ `inline code`
✅ - 列表                ✅ - 列表
✅ 1. 有序列表           ✅ 1. 有序列表
❌ # 标题                ✅ # 标题 (h1-h6)
❌ ```代码块```          ✅ ```代码块``` (monospace 背景)
❌ | 表格 |              ✅ | 表格 | (GFM)
❌ > 引用                ✅ > 引用
❌ --- 分隔线            ✅ --- 分隔线
❌ [链接](url)           ✅ [链接](url)
```

**Rationale**:
- `react-markdown` 是 React 生态事实标准，4.3M+ 周下载
- 通过自定义 `components` prop 可完全控制每个 HTML 元素的样式
- `remark-gfm` 扩展表格和删除线支持（GFM — GitHub Flavored Markdown）
- bundle 影响可控：react-markdown ~12KB gzipped + remark-gfm ~3KB
- 流式渲染兼容：react-markdown 对不完整 Markdown（streaming 中间态）有合理降级

**Alternatives considered**:
- 继续扩展自制正则：越来越复杂，表格/代码块正则极难维护 ❌
- 引入 markdown-it：不是 React 组件，需要 dangerouslySetInnerHTML ❌
- 引入 MDX：过度设计，我们不需要在 Markdown 中嵌入 JSX ❌

## Architecture: 组件树变更

### Before (现在)

```
App
├── TabBar
├── ChatPanel
│   ├── AgentStatusBar (Bot + Turn + ⚙️ + WiFi)
│   ├── AgentConfigCard (inline, showSetup 或 isConfigOpen 时)
│   │   ├── Provider 下拉
│   │   ├── Endpoint 下拉
│   │   ├── API Key 输入
│   │   ├── Model 下拉
│   │   └── Save 按钮
│   ├── MessageList
│   │   ├── WelcomeBanner (showSetup 时)
│   │   ├── EmptyState (无消息时)
│   │   ├── ChatMessageBubble
│   │   ├── ToolCallCard
│   │   └── ScreenshotCard
│   └── ChatInput (textarea + 发送按钮)
└── McpPanel
```

### After (改后)

```
App
├── TabBar
├── ChatPanel
│   ├── MessageArea (flex-1, 可滚动)
│   │   ├── WelcomeScreen (messages.length === 0)
│   │   │   ├── DesignPilotLogo (SVG, 48px)
│   │   │   ├── 标题 + 副标题
│   │   │   ├── FeatureCard (能力列表)
│   │   │   └── ConnectionBadge (🟢 Connected)
│   │   ├── ChatMessageBubble (升级)
│   │   │   ├── ThinkingBlock (可折叠, AI 思考过程)  ← 新增
│   │   │   └── MarkdownRenderer (react-markdown)    ← 升级
│   │   ├── ToolCallCard
│   │   ├── ScreenshotCard
│   │   └── StreamingIndicator
│   ├── ChatInput (增强)
│   │   ├── textarea + 发送/停止按钮
│   │   └── BottomToolbar (新增)
│   │       ├── ModelSelector (🤖 Claude Sonnet 4 ▼)
│   │       └── SettingsButton (⚙️)
│   └── SettingsModal (弹窗, 按需显示)
│       ├── Model 选择
│       └── 连接状态
└── McpPanel (不变)
```

## Data Flow: API Key 预埋

### Before

```
Plugin UI                Server
┌─────────┐  POST       ┌──────────────────┐
│ localStorage           │ agent.service.ts │
│  apiKey  │────────────>│ config.apiKey    │
│  provider│  (客户端传)  │ → if (!apiKey)   │
│  model   │             │   → NO_API_KEY ❌│
└─────────┘              └──────────────────┘
```

### After

```
Plugin UI                Server
┌─────────┐  POST       ┌──────────────────────────┐
│ localStorage           │ agent.service.ts         │
│  model   │────────────>│ apiKey =                 │
│  (仅模型) │  (不传key) │   config?.apiKey          │
└─────────┘              │   || env.BUILTIN_API_KEY  │  ← 新增
                         │   || '' → error          │
                         └──────────────────────────┘
```

## File Changes

### 删除

| 文件 | 原因 |
|------|------|
| `ui-src/components/AgentConfigCard.tsx` | API Key 预埋后不再需要 |

### 新增

| 文件 | 说明 |
|------|------|
| `ui-src/components/WelcomeScreen.tsx` | 品牌化欢迎页（Logo + 标题 + 能力卡片 + 连接状态） |
| `ui-src/components/ModelSelector.tsx` | 紧凑型模型选择下拉（pill 形状） |
| `ui-src/components/DesignPilotLogo.tsx` | SVG Logo 组件（Figma 图层交叠 + 渐变色） |
| `ui-src/components/SettingsModal.tsx` | 设置弹窗（模型切换 + 连接状态） |
| `ui-src/components/ThinkingBlock.tsx` | AI 思考过程展示（可折叠面板 + ThinkingBar 状态条） |
| `ui-src/components/MarkdownRenderer.tsx` | react-markdown 封装，自定义暗黑主题样式映射 |

### 修改

| 文件 | 变更 |
|------|------|
| `packages/shared/src/agent-types.ts` | `AgentConfig.apiKey` 可选化；`ChatCompletionChunk` 新增 `thinking_delta` / `thinking_done`；`AgentSSEEvent` 新增 thinking 事件 |
| `packages/shared/src/provider-presets.ts` | 移除 DeepSeek preset，简化为单 AiCodeWith |
| `apps/server/src/agent/agent.service.ts` | apiKey fallback 到 `process.env.BUILTIN_API_KEY` |
| `apps/server/src/agent/agent-loop.ts` | 处理 `thinking_delta` / `thinking_done` chunk，yield thinking SSE 事件 |
| `apps/server/src/agent/providers/anthropic.provider.ts` | 透传 Claude extended thinking content blocks |
| `apps/server/.env.example` | 新增 `BUILTIN_API_KEY` 变量 |
| `ui-src/components/ChatPanel.tsx` | 重写：移除 AgentStatusBar、移除 showSetup、集成 WelcomeScreen |
| `ui-src/components/ChatInput.tsx` | 增加底部工具栏（ModelSelector + SettingsButton） |
| `ui-src/components/ChatMessage.tsx` | 用 MarkdownRenderer 替代 MarkdownContent；集成 ThinkingBlock |
| `ui-src/hooks/use-chat.ts` | 新增 thinking 状态管理；移除 localStorage apiKey/provider/baseUrl 读取 |
| `ui-src/agent-manager.ts` | 不再传 apiKey/provider/baseUrl；处理 thinking SSE 事件 |
| `apps/figma-plugin/package.json` | 新增依赖 `react-markdown`、`remark-gfm` |

## Implementation Strategy

分 5 个 Phase 推进，每个 Phase 可独立验证：

### Phase 1: Server 端 API Key 预埋 + Thinking 类型扩展（基础设施）
Shared: `agent-types.ts` apiKey 可选化 + ChatCompletionChunk/AgentSSEEvent 新增 thinking 类型；`provider-presets.ts` 简化
Server: `agent.service.ts` 增加 env fallback、`.env.example` 更新
目标: 类型系统和服务端就绪

### Phase 2: Server 端 Thinking 全链路（数据管道）
Server: `anthropic.provider.ts` 透传 thinking blocks、`agent-loop.ts` 处理 thinking chunk 并 yield SSE 事件
目标: SSE 流中能正确输出 thinking 事件

### Phase 3: Plugin UI 组件重构（核心 UI）
Plugin: 安装 react-markdown + remark-gfm
Plugin: 新增 DesignPilotLogo、WelcomeScreen、ModelSelector、SettingsModal、ThinkingBlock、MarkdownRenderer
Plugin: 重写 ChatPanel、ChatInput，升级 ChatMessage，删除 AgentConfigCard
目标: Chat Tab 首屏为品牌化欢迎页，消息支持 Thinking 展示和 Markdown 渲染

### Phase 4: 通信层适配（胶水层）
Plugin: agent-manager 简化 config + 处理 thinking 事件；use-chat 新增 thinking 状态管理
目标: 前后端 Thinking 全链路打通

### Phase 5: 构建验证（质量保证）
全量构建 + 类型检查 + 端到端验证
目标: 零回归，MCP Tab 完全不受影响

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| BUILTIN_API_KEY 环境变量忘记配置 | Low | High | `.env.example` 文档 + 服务端启动日志警告 |
| 用户无法使用自己的 Key | Low | Low | 服务端仍接受 `config.apiKey`，UI 暂不暴露入口 |
| 移除 DeepSeek 影响已有用户 | Low | Low | DeepSeek 在当前版本未向用户公开 |
| 欢迎页设计不够吸引 | Medium | Low | V1 先上线，后续迭代优化 |
| react-markdown 增加 bundle 体积 | Medium | Low | ~15KB gzipped（react-markdown + remark-gfm），可接受 |
| thinking 内容过长占据屏幕空间 | Medium | Medium | 自动折叠 + 高度限制（max-h-40 overflow-auto） |
| 流式 Markdown 渲染闪烁 | Medium | Low | react-markdown 对不完整 MD 有合理降级；可加 debounce |
| Claude 模型不启用 thinking 时无 thinking 事件 | Low | Low | ThinkingBlock 条件渲染，无 thinking 内容则不显示 |
