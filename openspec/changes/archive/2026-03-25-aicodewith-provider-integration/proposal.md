# Proposal: AiCodeWith Provider Integration

## Why

当前 AI Provider 层只支持 OpenAI（Anthropic 预留但未实现），用户必须有 OpenAI API Key 才能使用 Chat Agent。这导致两个问题：

1. **国内用户无法使用**：OpenAI API 在国内无法直连，需要代理。这对设计师群体门槛过高。
2. **模型选择受限**：Claude 在设计场景的视觉理解、Tool Calling 准确性和审美能力上优于 GPT-4o，但用户目前无法使用。

**AiCodeWith** 是一个 AI API 聚合平台，提供国内直连、支付宝/微信充值、按量计费的 API 中转服务。经过实测验证：
- Anthropic 端点 (`https://api.aicodewith.com`) **完美透传** Anthropic Messages API
- Streaming + Tool Calling 组合测试通过
- `stop_reason: "tool_use"`、`input_json_delta` 流式参数全部正确

本次变更的目标是：
- **移除 OpenAI Provider**（移除 `openai` npm 依赖）
- **新增 Anthropic Provider**（通过 AiCodeWith 中转）作为**默认内置** Provider
- **新增 DeepSeek Provider**（OpenAI-compatible）作为国内直连的经济选择
- 用户只需填入 AiCodeWith 或 DeepSeek 的 API Key 即可使用，零网络配置

## What Changes

### 1. 移除 OpenAI Provider

- 删除 `apps/server/src/agent/providers/openai.provider.ts`
- 移除 `openai` npm 依赖
- 清理所有对 OpenAI 的引用

### 2. 新增 Anthropic Provider（AiCodeWith 默认内置）

- 新增 `anthropic.provider.ts`：使用 `@anthropic-ai/sdk` 实现 `AIProvider` 接口
- 将 Anthropic Messages API 的流式响应（`content_block_delta`、`tool_use`、`input_json_delta`）转换为统一的 `ChatCompletionChunk` 格式
- 默认 `baseURL` 设为 AiCodeWith 端点 `https://api.aicodewith.com`
- 支持自定义 `baseURL`（用户可切换为 Anthropic 官方 `https://api.anthropic.com`）

### 3. 新增 DeepSeek Provider

- 新增 `deepseek.provider.ts`：基于 OpenAI-compatible API 实现
- `baseURL`: `https://api.deepseek.com`
- 使用 `openai` SDK 或原生 fetch 实现（DeepSeek 兼容 OpenAI Chat Completions 格式）
- 支持 `deepseek-chat`（V3）和 `deepseek-reasoner`（R1）模型

### 4. 更新类型定义和默认配置

- `AIProviderType` 更新为 `'anthropic' | 'deepseek'`
- `AgentConfig` 新增 `baseUrl?: string` 字段
- 默认 Provider 改为 `anthropic`，默认模型改为 `claude-sonnet-4-20250514`

### 5. 重构前端 AI 配置 UI

- `AgentConfigCard` 重构：Provider 预设列表（AiCodeWith / DeepSeek）、对应的模型下拉、API Key 输入
- 移除 OpenAI 相关选项

### 6. 更新 Provider Factory

- `AIProviderFactory` switch 分支更新：移除 `openai`，新增 `anthropic` 和 `deepseek`
- 支持 `baseUrl` 传递给 Provider 构造函数

## Capabilities

### New Capabilities

- `anthropic-provider`: Anthropic Claude Provider，支持 Messages API streaming + tool_use，默认通过 AiCodeWith 国内中转
- `deepseek-provider`: DeepSeek Provider，OpenAI-compatible API，国内直连，经济实惠的备选
- `custom-base-url`: Provider 支持自定义 baseURL，允许用户切换官方/中转端点

### Modified Capabilities

- `ai-provider-abstraction`: Provider 类型从 `openai | anthropic` 变更为 `anthropic | deepseek`
- `agent-config-management`: 默认 Provider/Model 变更，新增 baseUrl 配置项
- `plugin-chat-ui`: AgentConfigCard 重构适配新 Provider 列表

### Removed Capabilities

- `openai-provider`: 移除 OpenAI GPT 系列直连支持（用户如需 GPT 可通过 AiCodeWith 或 OpenRouter 自行配置）

### Preserved Capabilities

- `agent-loop`: AgentLoop 核心逻辑不变，只消费统一的 `ChatCompletionChunk` 流
- `agent-chat-api`: SSE 流式 Chat API 不变
- `agent-context-injection`: 上下文注入不变
- `agent-auto-verify`: 自动验证不变
- `mcp-mode`: MCP 模式完全不受影响

## Impact

- **移除 npm 依赖**: `openai`
- **新增 npm 依赖**: `@anthropic-ai/sdk`
- **删除文件**: `openai.provider.ts`
- **新增文件**: `anthropic.provider.ts`、`deepseek.provider.ts`
- **修改文件**: `provider.factory.ts`、`agent-types.ts`、`agent-constants.ts`、`AgentConfigCard.tsx`、`agent-manager.ts`
- **向后兼容**: Agent Loop、MCP 模式、Chat UI 核心逻辑不变。用户需要重新配置 API Key（从 OpenAI 切换到 AiCodeWith/DeepSeek）
