# Proposal: Chat UI Redesign — 欢迎体验 + Thinking UI + API Key 预埋

## Why

当前 Chat Tab 的首屏体验不符合预期。用户打开插件后看到的是一整页 API Key 配置表单（Provider / Endpoint / Key / Model / Save），缺少产品温度和价值传递。

同时，AiCodeWith 已确认作为唯一 AI 渠道，API Key 应由服务端预埋，用户无需手动配置。这意味着现有的 `AgentConfigCard`（Provider 选择、Key 输入、Endpoint 切换）整套配置流可以完全移除，大幅简化 UI。

此外，当前 AI 回复只有基础正则 Markdown 渲染（bold/code/list），缺少：
- **Thinking/Reasoning 展示** — Claude extended thinking 的思考过程对设计师很有价值（"AI 正在分析你的设计"），但当前完全不可见
- **Markdown 渲染质量** — 无代码块语法高亮、无表格、无标题层级，不达产品级
- **流式打字动画** — 缺少打字光标和 shimmer 效果

参考成熟的 AI 聊天产品设计（如截图所示）及 prompt-kit 组件库，改造目标：

1. **情感化欢迎** — 品牌 Logo + 标题 + 能力简介，传递"我能为你做什么"
2. **零配置即用** — API Key 服务端预埋，打开即可对话
3. **输入框始终可用** — 不再因缺少配置而 disabled
4. **模型选择融入输入框** — 紧凑型选择器嵌入 ChatInput 底部
5. **Thinking 可视化** — 展示 AI 思考过程（可折叠 ThinkingBlock + ThinkingBar 状态指示）
6. **Markdown 渲染升级** — 引入 react-markdown 替代自制正则，支持代码块、表格、标题

## What Changes

### 1. Server 端：API Key 预埋（环境变量 fallback）

在 `agent.service.ts` 中增加 `process.env.BUILTIN_API_KEY` fallback。客户端不再需要传 apiKey，服务端自动使用内置 key。

```
fullConfig.apiKey = config?.apiKey || process.env.BUILTIN_API_KEY || ''
```

### 2. Plugin UI：Welcome Screen 重设计

移除 `AgentConfigCard` 及其整套配置流，替换为：

```
┌────────────────────────────────────────┐
│  💬 Chat         🔌 MCP               │
├────────────────────────────────────────┤
│                                        │
│         ┌───────────┐                  │
│         │ ◇ gradient │                 │  ← SVG Logo (Figma 图层交叠风格)
│         │   logo     │                 │     48px, blue→violet 渐变
│         └───────────┘                  │
│                                        │
│       Design Pilot                     │  ← 产品名
│                                        │
│   描述你的设计意图，我来帮你            │  ← 一句话价值主张
│   在 Figma 中实现                      │
│                                        │
│  ┌────────────────────────────────┐    │
│  │ ✨ 我能做什么                   │    │  ← 能力卡片
│  │  · 自动生成 Figma 设计组件      │    │
│  │  · 根据截图智能调整布局         │    │
│  │  · 设计一致性自动验证           │    │
│  └────────────────────────────────┘    │
│                                        │
│           🟢 Connected                 │
│                                        │
├────────────────────────────────────────┤
│  ┌────────────────────────────────┐    │
│  │  描述你想要的设计...        ✈️  │    │  ← 输入框始终可用
│  ├────────────────────────────────┤    │
│  │  🤖 Claude Sonnet 4 ▼     ⚙️  │    │  ← 模型选择器 + 设置
│  └────────────────────────────────┘    │
│  Enter to send · Shift+Enter          │
└────────────────────────────────────────┘
```

### 3. ChatInput 增强：底部工具栏

模型选择器融入输入框底部，参考主流 AI 聊天产品设计。

### 4. Provider 简化：AiCodeWith 唯一渠道

移除 DeepSeek provider、Anthropic 官方 endpoint 切换、Provider 下拉。只保留 AiCodeWith 下的模型选择（Claude Sonnet 4 / Opus 4 / Haiku 4）。

### 5. Thinking/Reasoning 可视化

全链路打通 Claude extended thinking 展示：

```
Server (agent-loop)           SSE Events              Plugin UI
┌───────────────────┐    ┌──────────────────┐    ┌────────────────────┐
│ ChatCompletionChunk│    │ thinking_delta   │    │ ThinkingBlock      │
│ + thinking_delta   │───>│ thinking_done    │───>│  · 可折叠面板       │
│ + thinking_done    │    │                  │    │  · 流式文本         │
└───────────────────┘    └──────────────────┘    │ ThinkingBar        │
                                                  │  · "正在思考..." 状态│
                                                  └────────────────────┘
```

- Server 端：`ChatCompletionChunk` 新增 `thinking_delta`、`thinking_done` 类型
- SSE 事件：新增 `thinking_delta`（流式 thinking token）和 `thinking_done`（thinking 完成）
- 前端状态：`useChat` 新增 `thinkingContent` 状态管理
- UI 组件：`ThinkingBlock`（可折叠面板，显示 AI 思考过程）+ `ThinkingBar`（状态指示条）

### 6. Markdown 渲染升级

引入 `react-markdown` + `remark-gfm` 替代自制正则渲染：

- 支持：标题（h1-h6）、代码块（语法高亮）、表格、引用、水平线
- 暗黑主题适配：自定义组件映射，保持 Figma Plugin 样式一致性
- 流式兼容：确保 streaming 模式下增量渲染不闪烁

## Capabilities

### New Capabilities

- `builtin-api-key`: 服务端环境变量预埋 API Key，用户无需配置
- `welcome-screen`: 品牌化欢迎页，展示产品能力和价值
- `design-pilot-logo`: SVG 品牌 Logo（Figma 图层交叠 + 渐变色）
- `inline-model-selector`: 输入框内嵌模型选择器
- `thinking-ui`: AI 思考过程可视化（ThinkingBlock 可折叠面板 + ThinkingBar 状态指示）
- `markdown-renderer`: 基于 react-markdown 的产品级 Markdown 渲染（代码块、表格、标题、引用）

### Removed Capabilities

- `agent-config-card`: 移除完整配置面板（Provider/Endpoint/Key/Model 表单）
- `multi-provider-ui`: 移除 Provider 切换 UI（AiCodeWith 唯一渠道）
- `api-key-input`: 移除用户端 API Key 输入
- `regex-markdown`: 移除自制正则 Markdown 渲染（被 react-markdown 替代）

### Modified Capabilities

- `chat-input`: 增加底部工具栏（模型选择器 + 设置按钮）
- `chat-panel`: Welcome Screen 重设计，移除 setup 状态和配置内联展示
- `agent-status-bar`: 简化为连接状态小徽标，移除 Agent 状态栏
- `chat-message`: 升级 Markdown 渲染 + 集成 ThinkingBlock
- `sse-events`: 新增 thinking_delta / thinking_done 事件类型
- `chat-completion-chunk`: 新增 thinking_delta / thinking_done chunk 类型

### Preserved Capabilities

- `chat-messaging`: 消息发送/接收流程不变
- `tool-call-display`: ToolCallCard 展示不变
- `screenshot-verify`: ScreenshotCard 验证截图展示不变
- `mcp-panel`: MCP Tab 完全不变
- `agent-loop`: 服务端 Agent Loop 逻辑不变（扩展 thinking 透传）
- `sse-streaming`: SSE 流式通信不变（扩展事件类型）

## Impact

- **Server 端**: `agent.service.ts` 增加 ~3 行 env fallback；`agent-loop.ts` 增加 thinking chunk 处理和 SSE 事件 yield
- **shared 包**: `agent-types.ts` 新增 thinking 相关 SSE 事件和 ChatCompletionChunk 类型；`provider-presets.ts` 简化
- **Plugin UI**: 删除 1 个组件（AgentConfigCard），新增 6 个组件（WelcomeScreen、ModelSelector、DesignPilotLogo、SettingsModal、ThinkingBlock、MarkdownRenderer），重写 2 个组件（ChatPanel、ChatInput），升级 1 个组件（ChatMessage）
- **新增 npm 依赖**: `react-markdown`、`remark-gfm`（Plugin UI）
- **localStorage**: 移除 3 个 key（provider、api-key、base-url），保留 1 个（model）
- **向后兼容**: MCP 模式完全不受影响；thinking 事件为增量新增，不影响已有 token/tool 事件处理
