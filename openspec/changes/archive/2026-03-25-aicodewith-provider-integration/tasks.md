# AiCodeWith Provider Integration — Tasks

## Phase 1: 类型定义和共享配置更新

### 1. packages/shared 类型更新

- [x] 1.1 修改 `packages/shared/src/agent-types.ts`：将 `AIProviderType` 从 `'openai' | 'anthropic'` 改为 `'anthropic' | 'deepseek'`；在 `AgentConfig` 接口中新增 `baseUrl?: string` 字段
- [x] 1.2 新增 `packages/shared/src/provider-presets.ts`：定义 `ProviderPreset` / `ModelPreset` / `EndpointPreset` 接口；导出 `PROVIDER_PRESETS` 常量数组，包含两个 Provider 预设：
  - **AiCodeWith (Anthropic)**: id=`'anthropic'`，name=`'AiCodeWith'`，defaultBaseUrl=`'https://api.aicodewith.com'`，apiKeyPlaceholder=`'sk-acw-...'`，models: `claude-sonnet-4-20250514`(默认) / `claude-opus-4-20250514` / `claude-haiku-4-20250514`；endpoints: AiCodeWith(默认) / Anthropic 官方
  - **DeepSeek**: id=`'deepseek'`，name=`'DeepSeek'`，defaultBaseUrl=`'https://api.deepseek.com'`，apiKeyPlaceholder=`'sk-...'`，models: `deepseek-chat`(默认，显示名 DeepSeek-V3) / `deepseek-reasoner`(显示名 DeepSeek-R1)
- [x] 1.3 修改 `packages/shared/src/agent-constants.ts`：将 `DEFAULT_MODEL` 改为 `'claude-sonnet-4-20250514'`；将 `DEFAULT_PROVIDER` 改为 `'anthropic' as const`；新增 `DEFAULT_BASE_URL = 'https://api.aicodewith.com'`
- [x] 1.4 在 `packages/shared/src/index.ts` 中导出新增的 `provider-presets` 模块
- [x] 1.5 `turbo build --filter=@vibe-design/shared` 验证构建通过

## Phase 2: Server 端 Provider 实现

### 2. 移除 OpenAI Provider

- [x] 2.1 删除 `apps/server/src/agent/providers/openai.provider.ts`
- [x] 2.2 从 `apps/server/package.json` 中移除 `openai` 依赖
- [x] 2.3 清理 `provider.factory.ts` 中对 `OpenAIProvider` 的 import 和 `'openai'` case 分支

### 3. 新增 Anthropic Provider

- [x] 3.1 安装依赖：`npm install @anthropic-ai/sdk --workspace=apps/server`
- [x] 3.2 新增 `apps/server/src/agent/providers/anthropic.provider.ts`：
  - 实现 `AIProvider` 接口
  - 构造函数接收 `apiKey: string` 和 `baseURL?: string`（默认 `https://api.aicodewith.com`）
  - 使用 `@anthropic-ai/sdk` 的 `Anthropic` client，传入 apiKey 和 baseURL
  - `chatCompletion(params)` 方法实现：
    - 从 `params.messages` 中提取 `role: 'system'` 消息作为 Anthropic API 的顶层 `system` 参数
    - 将其余 `ChatMessage` 转换为 Anthropic 消息格式（user/assistant/tool_result，参见 design.md 格式映射）
    - 将 `params.tools` 的 `FunctionDefinition` 转换为 Anthropic tool 格式（`name`、`description`、`input_schema`）
    - 调用 `client.messages.stream()` 开启流式请求
    - 监听流事件，转换为统一的 `ChatCompletionChunk`：
      - `content_block_start(type: 'text')` → 准备文本接收
      - `content_block_delta(type: 'text_delta')` → yield `{ type: 'text_delta', content }`
      - `content_block_start(type: 'tool_use')` → yield `{ type: 'tool_call', id, name, arguments: '' }`
      - `content_block_delta(type: 'input_json_delta')` → yield `{ type: 'tool_call_delta', id, arguments }`
      - `message_delta(stop_reason: 'end_turn')` → yield `{ type: 'finish', reason: 'stop' }`
      - `message_delta(stop_reason: 'tool_use')` → yield `{ type: 'finish', reason: 'tool_calls' }`
      - `message_delta(stop_reason: 'max_tokens')` → yield `{ type: 'finish', reason: 'length' }`
  - 辅助函数：`toAnthropicMessages(messages: ChatMessage[])` —— 处理 multimodal content（base64 图片转换为 Anthropic 的 `image` source 格式）、tool_calls/tool_result 的格式映射

### 4. 新增 DeepSeek Provider

- [x] 4.1 新增 `apps/server/src/agent/providers/deepseek.provider.ts`：
  - 实现 `AIProvider` 接口
  - 构造函数接收 `apiKey: string`
  - 使用原生 `fetch` 调用 `https://api.deepseek.com/chat/completions`（不依赖 openai 包）
  - `chatCompletion(params)` 方法实现：
    - 将 `ChatMessage` 转换为 OpenAI 格式消息（与之前 `openai.provider.ts` 中的 `toOpenAIMessage` 逻辑相同）
    - 将 `FunctionDefinition` 转换为 OpenAI tools 格式
    - 发起 `POST` 请求，body 包含 `model`、`messages`、`tools`、`stream: true`、`temperature`、`max_tokens`
    - 请求头：`Authorization: Bearer ${apiKey}`、`Content-Type: application/json`
    - 解析 SSE 响应流：逐行读取 `data: ` 行，JSON.parse 每个 chunk
    - 将 OpenAI 格式 chunk 转换为统一 `ChatCompletionChunk`（逻辑与之前 `openai.provider.ts` 中的流处理相同）
  - 辅助函数：`parseSSEStream(response: Response)` —— ReadableStream SSE 解析器，yield 每个 JSON chunk
  - 注意：DeepSeek 的 `finish_reason` 可能返回 `'stop'` 而非 `'tool_calls'`，需要检查 delta.tool_calls 是否存在来判断

### 5. 更新 Provider Factory

- [x] 5.1 修改 `apps/server/src/agent/providers/provider.factory.ts`：
  - 移除 `OpenAIProvider` import
  - 新增 `AnthropicProvider` 和 `DeepSeekProvider` import
  - `buildProvider` 方法更新 switch：
    - `'anthropic'` → `new AnthropicProvider(apiKey, config.baseUrl)`
    - `'deepseek'` → `new DeepSeekProvider(apiKey)`
    - 移除 `'openai'` case
  - 缓存 key 更新为 `${config.provider}:${config.apiKey}:${config.baseUrl ?? ''}`（因为同 provider 不同 baseUrl 需要不同实例）
  - `create(config)` 方法签名更新：接收完整 `AgentConfig` 而不是只取 provider 和 apiKey

### 6. 更新 AgentService

- [x] 6.1 修改 `apps/server/src/agent/agent.service.ts`：
  - `fullConfig` 构建逻辑新增 `baseUrl` 字段：`baseUrl: config?.baseUrl ?? DEFAULT_BASE_URL`
  - 确保 `this.providerFactory.create(fullConfig)` 传递完整 config（含 baseUrl）

### 7. Server 构建验证

- [x] 7.1 `turbo build --filter=@vibe-design/server` 验证构建通过
- [x] 7.2 `turbo typecheck` 零类型错误

## Phase 3: 前端 UI 适配

### 8. AgentConfigCard 重构

- [x] 8.1 重构 `apps/figma-plugin/ui-src/components/AgentConfigCard.tsx`：
  - 从 `@vibe-design/shared` 导入 `PROVIDER_PRESETS`
  - Provider 选择器：渲染 `PROVIDER_PRESETS` 列表（AiCodeWith / DeepSeek），全部可用（无 disabled 状态）
  - Endpoint 选择器（仅 Anthropic Provider 显示）：当选择 AiCodeWith 时，显示 endpoint 选项（AiCodeWith 默认 / Anthropic 官方）
  - Model 下拉：根据选中 Provider 的 `models` 数组动态渲染
  - API Key 输入：placeholder 从选中 Provider 的 `apiKeyPlaceholder` 获取
  - localStorage 存储 key 更新：新增 `STORAGE_KEY_BASE_URL = 'vibe-design-agent-base-url'`
  - Save 时同时保存 baseUrl 到 localStorage
  - 读取 config 时同时读取 baseUrl

### 9. agent-manager 适配

- [x] 9.1 `apps/figma-plugin/ui-src/agent-manager.ts`：AgentConfig 接口已包含 `baseUrl` 字段，`sendChatMessage` 自动将完整 config（含 baseUrl）发送给 Server，无需额外修改

### 10. use-chat Hook 适配

- [x] 10.1 修改 `apps/figma-plugin/ui-src/hooks/use-chat.ts`：从 localStorage 读取 `baseUrl`，传递给 `sendChatMessage` 的 config 参数

### 11. 前端构建验证

- [x] 11.1 `turbo build --filter=@vibe-design/figma-plugin` 验证构建通过

## Phase 4: 集成验证

### 12. 全量构建和类型检查

- [x] 12.1 `turbo build` 全量构建通过
- [x] 12.2 `turbo typecheck` 零类型错误（除已有的 auto-verifier.js 模块错误外）
- [x] 12.3 确认 `openai` 包已从依赖树中移除（`npm ls openai` 无结果）

### 13. 端到端验证

- [ ] 13.1 AiCodeWith + Claude Sonnet 4 验证：启动 Server → 打开 Plugin → 配置 AiCodeWith API Key → 选择 claude-sonnet-4-20250514 → 发送消息 → 验证流式响应 + Tool Calling 正常工作
- [ ] 13.2 DeepSeek 验证：切换到 DeepSeek Provider → 配置 DeepSeek API Key → 选择 deepseek-chat → 发送消息 → 验证流式响应 + Tool Calling 正常工作
- [ ] 13.3 Anthropic 官方端点验证（可选）：切换 Anthropic endpoint 到官方 → 使用 Anthropic API Key → 验证正常工作
