# AiCodeWith Provider Integration — Design

## Context

Design Pilot 的 Chat Agent 当前只有 OpenAI Provider 实现。本次变更将移除 OpenAI，新增 Anthropic（通过 AiCodeWith 中转）和 DeepSeek 作为内置 Provider。

已有架构：
- `AIProvider` 接口：统一的 `chatCompletion()` → `AsyncGenerator<ChatCompletionChunk>`
- `AIProviderFactory`：NestJS Injectable，按 `provider:apiKey` 缓存实例
- `AgentLoop`：完全不关心底层 Provider，只消费统一的 chunk 流
- `AgentConfigCard`：前端配置 UI（Provider/Key/Model 选择）

## Goals / Non-Goals

**Goals:**
- 移除 OpenAI Provider 和 `openai` 依赖，降低包体积
- 实现 Anthropic Provider，支持 Messages API streaming + tool_use
- AiCodeWith 作为 Anthropic 的默认 baseURL（国内用户零网络配置）
- 实现 DeepSeek Provider，OpenAI-compatible 格式
- Provider 支持自定义 baseURL
- 前端配置 UI 适配新 Provider 列表

**Non-Goals:**
- 实现 Google Gemini Provider（后续单独处理）
- 支持用户自定义添加任意 Provider（V1 只内置 AiCodeWith + DeepSeek）
- 实现 Provider 运行时热切换（需要开始新对话）

## Decisions

### Decision 1: Anthropic Provider 消息格式转换

**Choice**: 在 AnthropicProvider 内部将统一的 `ChatMessage` 转换为 Anthropic Messages API 格式，将 Anthropic 的流式响应转换回统一的 `ChatCompletionChunk`。

```
ChatMessage (统一)          Anthropic Messages API
─────────────────────       ─────────────────────────
role: 'system'          →   system parameter (顶层)
role: 'user'            →   role: 'user', content: [...]
role: 'assistant'       →   role: 'assistant', content: [text/tool_use blocks]
role: 'tool'            →   role: 'user', content: [tool_result block]
```

```
Anthropic Stream Events     ChatCompletionChunk (统一)
─────────────────────────   ─────────────────────────
content_block_start(text)   (准备接收文本)
content_block_delta(text)   → { type: 'text_delta', content }
content_block_start(tool_use) → { type: 'tool_call', id, name, arguments: '' }
content_block_delta(input_json) → { type: 'tool_call_delta', id, arguments }
message_delta(stop_reason)  → { type: 'finish', reason }
```

**Rationale**:
- AgentLoop 已经基于 ChatCompletionChunk 工作，无需改动
- 格式转换集中在 Provider 内部，关注点分离
- Anthropic 的 `tool_use` content block 可直接映射到统一的 tool_call chunk

### Decision 2: DeepSeek Provider 复用 OpenAI 格式

**Choice**: DeepSeek 使用 OpenAI-compatible API，但不依赖 `openai` npm 包。改用原生 `fetch` + SSE 解析实现。

```typescript
// DeepSeek 请求格式与 OpenAI 完全一致
POST https://api.deepseek.com/chat/completions
{
  model: "deepseek-chat",
  messages: [...],
  tools: [...],
  stream: true
}
```

**Rationale**:
- 移除 `openai` 依赖后不应再为一个 Provider 重新引入
- DeepSeek 的 Chat Completions API 足够简单，原生 fetch 即可
- SSE 解析逻辑可以复用或提取为公共工具

**Alternative considered**:
- 保留 `openai` 包只给 DeepSeek 用：包体积浪费，over-engineering

### Decision 3: AiCodeWith 作为 Anthropic 的 baseURL 预设

**Choice**: 不将 AiCodeWith 做成独立 Provider。在 Anthropic Provider 构造时支持自定义 `baseURL`，AiCodeWith 只是一个预设的 baseURL 值。

```
┌──────────────────────────────────────────────────┐
│  Provider: Anthropic                              │
│                                                   │
│  Endpoint 预设:                                    │
│    ● AiCodeWith (默认)  → api.aicodewith.com      │
│    ○ Anthropic 官方     → api.anthropic.com       │
│                                                   │
│  API Key: [sk-acw-...]                            │
│  Model:   [claude-sonnet-4-20250514 ▼]            │
└──────────────────────────────────────────────────┘
```

**Rationale**:
- AiCodeWith 完美透传 Anthropic API，不需要任何协议适配
- 保持架构简洁——Provider 数量不膨胀
- 用户可以随时切换到 Anthropic 官方端点

### Decision 4: Provider 预设数据结构

**Choice**: 在 `packages/shared` 中定义 Provider 预设配置，前端和后端共享。

```typescript
interface ProviderPreset {
  id: AIProviderType;
  name: string;
  defaultBaseUrl: string;
  apiKeyPlaceholder: string;
  apiKeyRequired: boolean;
  models: ModelPreset[];
  endpoints?: EndpointPreset[];  // 可选的多端点预设
}

interface ModelPreset {
  id: string;
  displayName: string;
  isDefault?: boolean;
}

interface EndpointPreset {
  name: string;
  baseUrl: string;
  isDefault?: boolean;
}
```

**Rationale**:
- 前端 UI 从预设数据驱动渲染，不硬编码
- 后端 Factory 从预设获取默认 baseURL
- 新增 Provider 只需添加预设数据 + Provider 实现类

## Architecture

```
Provider 层变更前:
─────────────────────────
AIProvider (interface)
    └── OpenAIProvider ← 唯一实现

Provider 层变更后:
─────────────────────────
AIProvider (interface)
    ├── AnthropicProvider  ← 新增（默认，AiCodeWith 中转）
    └── DeepSeekProvider   ← 新增（国内直连）

AIProviderFactory
    ├── 'anthropic' → new AnthropicProvider(apiKey, baseUrl)
    └── 'deepseek'  → new DeepSeekProvider(apiKey)
```

```
数据流:

用户选择 Provider + 输入 Key
        │
        ▼
AgentConfigCard (前端)
  ├── provider: 'anthropic'
  ├── apiKey: 'sk-acw-xxx'
  ├── model: 'claude-sonnet-4-20250514'
  └── baseUrl: 'https://api.aicodewith.com' (或空=默认)
        │
        ▼  POST /api/agent/:token/chat { config }
AgentService
  │  fullConfig = merge(defaults, userConfig)
  ▼
AIProviderFactory.create(fullConfig)
  │  switch(provider):
  │    'anthropic' → new AnthropicProvider(apiKey, baseUrl)
  │    'deepseek'  → new DeepSeekProvider(apiKey)
  ▼
provider.chatCompletion(params) → AsyncGenerator<ChatCompletionChunk>
  ▼
AgentLoop (不变，只消费统一 chunk 流)
```

## Anthropic Message Format Mapping

```
统一 ChatMessage                    Anthropic API
────────────────────────────────    ────────────────────────────────

System message:                     顶层 system 参数:
{ role: 'system',               →   system: "You are..."
  content: 'You are...' }

User message (text):                User message:
{ role: 'user',                 →   { role: 'user',
  content: 'Hello' }                 content: [{ type: 'text', text: 'Hello' }] }

User message (multimodal):         User message with image:
{ role: 'user',                 →   { role: 'user',
  content: [                         content: [
    { type: 'text', text: '..'},       { type: 'text', text: '..' },
    { type: 'image_url',               { type: 'image',
      image_url: { url: 'data:...',       source: { type: 'base64',
        detail: 'auto' }}                   media_type: 'image/png',
  ]}                                        data: '<base64>' }}
                                     ]}

Assistant message (text):           Assistant message:
{ role: 'assistant',            →   { role: 'assistant',
  content: 'I will...' }             content: [{ type: 'text', text: 'I will...' }] }

Assistant message (tool call):      Assistant message with tool_use:
{ role: 'assistant',            →   { role: 'assistant',
  content: '',                        content: [
  tool_calls: [{                        { type: 'tool_use',
    id: 'toolu_xxx',                      id: 'toolu_xxx',
    type: 'function',                     name: 'get_weather',
    function: {                           input: { city: 'Tokyo' } }
      name: 'get_weather',            ] }
      arguments: '{"city":"Tokyo"}'
    }
  }]}

Tool result:                        User message with tool_result:
{ role: 'tool',                 →   { role: 'user',
  content: '{"temp": 25}',           content: [{
  tool_call_id: 'toolu_xxx' }          type: 'tool_result',
                                        tool_use_id: 'toolu_xxx',
                                        content: '{"temp": 25}' }] }
```

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| AiCodeWith 中转服务不稳定 | Low | High | 用户可切换到 Anthropic 官方端点；DeepSeek 作为备选 |
| AiCodeWith 停止服务 | Low | High | baseURL 可配置，随时切换；Anthropic Provider 本身不依赖 AiCodeWith |
| DeepSeek Tool Calling 不如 Claude 准确 | Medium | Medium | UI 上标注推荐模型；Agent 指令针对不同模型微调 |
| 移除 OpenAI 后部分用户无法使用现有 Key | Medium | Low | 用户只需注册 AiCodeWith（支付宝充值）或 DeepSeek 获取新 Key |
| Anthropic SDK 包体积大 | Low | Low | `@anthropic-ai/sdk` 约 1.5MB，可接受 |
