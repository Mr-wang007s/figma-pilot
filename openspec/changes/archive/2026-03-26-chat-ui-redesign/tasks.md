# Chat UI Redesign — Tasks

## Phase 1: Server 端基础设施 + 类型扩展

### 1. 环境变量 fallback

- [x] 1.1 修改 `apps/server/src/agent/agent.service.ts`：`fullConfig.apiKey` 增加 `process.env.BUILTIN_API_KEY` fallback
  ```typescript
  apiKey: config?.apiKey || process.env.BUILTIN_API_KEY || '',
  ```
- [x] 1.2 修改 `apps/server/.env.example`：新增 `BUILTIN_API_KEY=sk-acw-your-key-here`
- [x] 1.3 服务端启动时检测 `BUILTIN_API_KEY` 是否配置，未配置则打印 warning 日志

### 2. shared 包类型扩展

- [x] 2.1 修改 `packages/shared/src/agent-types.ts`：`AgentConfig.apiKey` 改为可选字段 `apiKey?: string`
- [x] 2.2 修改 `packages/shared/src/agent-types.ts`：`ChatCompletionChunk` 新增两个类型
  ```typescript
  | { type: 'thinking_delta'; content: string }
  | { type: 'thinking_done' }
  ```
- [x] 2.3 修改 `packages/shared/src/agent-types.ts`：新增 `AgentSSEEventThinking` 接口和类型
  ```typescript
  export interface AgentSSEEventThinking {
    event: 'thinking';
    data: { content: string; done: boolean };
  }
  ```
  并将 `'thinking'` 加入 `AgentSSEEventType`，`AgentSSEEventThinking` 加入 `AgentSSEEvent` 联合类型
- [x] 2.4 修改 `packages/shared/src/provider-presets.ts`：移除 DeepSeek preset，仅保留 AiCodeWith；移除 Anthropic 官方 endpoint，仅保留 AiCodeWith 默认 endpoint
- [x] 2.5 `turbo build --filter=@vibe-design/shared` 验证构建通过

---

## Phase 2: Server 端 Thinking 全链路

### 3. Anthropic Provider 透传 Thinking

- [x] 3.1 修改 `apps/server/src/agent/providers/anthropic.provider.ts`：识别 Claude streaming 中的 `content_block` type `"thinking"`，将其转换为 `thinking_delta` chunk
- [x] 3.2 thinking block 结束时 yield `thinking_done` chunk
- [x] 3.3 确保 `chatCompletion` 请求参数中启用 extended thinking（如果模型支持）

### 4. Agent Loop Thinking 事件

- [x] 4.1 修改 `apps/server/src/agent/agent-loop.ts`：在处理 `ChatCompletionChunk` 的 switch 中增加 `thinking_delta` 和 `thinking_done` 分支
  - `thinking_delta` → yield `{ event: 'thinking', data: { content, done: false } }`
  - `thinking_done` → yield `{ event: 'thinking', data: { content: '', done: true } }`
- [x] 4.2 `turbo build --filter=@vibe-design/server` 验证构建通过

---

## Phase 3: Plugin UI 组件重构

### 5. 安装 Markdown 依赖

- [x] 5.1 在 `apps/figma-plugin/` 安装 `react-markdown` 和 `remark-gfm` 依赖

### 6. 新增 MarkdownRenderer 组件

- [x] 6.1 新增 `ui-src/components/MarkdownRenderer.tsx`：react-markdown 封装组件

### 7. 新增 ThinkingBlock 组件

- [x] 7.1 新增 `ui-src/components/ThinkingBlock.tsx`：AI 思考过程展示组件

### 8. 新增 DesignPilotLogo 组件

- [x] 8.1 新增 `ui-src/components/DesignPilotLogo.tsx`：SVG Logo 组件

### 9. 新增 WelcomeScreen 组件

- [x] 9.1 新增 `ui-src/components/WelcomeScreen.tsx`：欢迎页组件

### 10. 新增 ModelSelector 组件

- [x] 10.1 新增 `ui-src/components/ModelSelector.tsx`：紧凑型模型选择器

### 11. 新增 SettingsModal 组件

- [x] 11.1 新增 `ui-src/components/SettingsModal.tsx`：设置弹窗

### 12. 升级 ChatMessage 组件

- [x] 12.1 修改 `ui-src/components/ChatMessage.tsx`：
  - 替换 `MarkdownContent` 正则渲染为 `MarkdownRenderer` 组件
  - 在 assistant 消息气泡中，如果有 thinking 内容，在消息正文之前渲染 `ThinkingBlock`
  - 删除内置的 `MarkdownContent` 和 `renderInline` 函数
  - Props 扩展：`thinking?: string`, `isThinking?: boolean`, `thinkingDuration?: number`

### 13. 重写 ChatInput 组件

- [x] 13.1 修改 `ui-src/components/ChatInput.tsx`：增加底部工具栏

### 14. 重写 ChatPanel 组件

- [x] 14.1 修改 `ui-src/components/ChatPanel.tsx`：

### 15. 删除 AgentConfigCard 组件

- [x] 15.1 删除 `ui-src/components/AgentConfigCard.tsx`
- [x] 15.2 清理所有引用：ChatPanel.tsx 中的 import 和使用

---

## Phase 4: 通信层适配

### 16. 修改 use-chat Hook

- [x] 16.1 修改 `ui-src/hooks/use-chat.ts`：
  - 新增 `ChatState` 字段：`thinkingContent: string`、`isThinking: boolean`、`thinkingStartTime: number | null`
  - 新增 `ChatMessageItem` 字段：`thinking?: string`、`thinkingDuration?: number`
  - 新增 `ChatAction`：`START_THINKING`、`APPEND_THINKING`、`STOP_THINKING`
  - `handleEvent` 中处理 `thinking` 事件：
    - `done: false` → dispatch `APPEND_THINKING`（追加 thinking 内容）
    - `done: true` → dispatch `STOP_THINKING`（计算时长，将 thinking 内容关联到当前 assistant 消息）
  - `sendMessage` 中移除从 localStorage 读取 `apiKey`、`provider`、`baseUrl` 的逻辑
  - 仅从 localStorage 读取 `model`
  - config 简化为 `{ model }` 或 `undefined`

### 17. 修改 agent-manager

- [x] 17.1 修改 `ui-src/agent-manager.ts`：`SendChatMessageOptions.config` 中移除 `apiKey`、`provider`、`baseUrl`，仅保留 `model`（可选）
- [x] 17.2 SSE 解析中增加对 `thinking` 事件的识别和分发

---

## Phase 5: 构建验证

### 18. 构建和类型检查

- [x] 18.1 `turbo build` 全量构建通过
- [x] 18.2 `turbo typecheck` 零类型错误
- [x] 18.3 本地端到端验证：打开 Plugin → Chat Tab → 看到 Welcome Screen → 输入消息 → Agent 正常响应（使用内置 API Key）
- [x] 18.4 验证 Thinking 展示：发送需要推理的请求 → ThinkingBlock 流式显示思考过程 → 完成后自动折叠
- [x] 18.5 验证 Markdown 渲染：Agent 回复包含代码块/表格/标题 → 正确渲染暗黑主题样式
- [x] 18.6 验证模型切换：切换到 Claude Opus 4 → 发送消息 → 服务端使用正确模型
- [x] 18.7 验证 MCP Tab 完全不受影响
