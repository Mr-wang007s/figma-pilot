# Proposal: Chat Agent Integration

## Why

当前 Design Pilot 的 AI 能力依赖外部 MCP Client（Cursor、Claude Desktop 等）——用户需要安装 AI 工具、配置 MCP 地址、理解 MCP 概念，才能让 AI 操控 Figma 设计。这对设计师和产品经理门槛过高。

我们的目标是在 Figma Plugin 中**内置一个 AI Design Agent**，用户打开插件直接对话，Agent 自主完成"观察 → 规划 → 执行 → 验证"的完整设计循环——**零配置、所见所得**。

这不是一个简单的 Chat 接口。Agent 能力包括：
- **自主多步执行**：一个用户请求可能触发 Agent 多轮工具调用（读取设计系统 → 创建布局 → 插入组件 → 截图验证 → 修复问题）
- **上下文感知**：每轮自动采集 Figma 编辑器状态、选区信息、页面结构
- **视觉验证**：设计修改后自动截图验证，利用多模态 LLM 判断视觉正确性
- **自我纠错**：发现布局问题（重叠、溢出）后自动修复
- **长期记忆**：记住用户的设计偏好、常用组件、历史操作模式

**同时保留 MCP 模式**，两者完全独立：Chat Agent 是"快车道"（零配置、所见所得），MCP 是"高级通道"（外部 IDE 集成、复杂工程场景）。

## What Changes

### 1. Server 端新增 AgentModule

在 NestJS 服务中新增 `AgentModule`，包含：

- **AgentController**: `POST /api/agent/:token/chat` (SSE 流式响应)、对话管理 API
- **AgentService**: Agent 编排核心，管理对话生命周期
- **AgentLoop**: Agent Turn Loop 实现——LLM 推理 → 工具执行 → 自动验证 → 反馈 → 循环
- **ContextInjector**: 每轮自动通过 BridgeService 采集 Figma 上下文（编辑器状态、选区、截图）
- **AutoVerifier**: 设计操作后自动截图验证 + 布局问题检测
- **ToolAdapter**: 复用已有 ToolDefinition（Zod schema）自动转换为 LLM function calling 格式
- **ConversationStore**: 对话历史 + Agent 状态持久化（SQLite）
- **MemoryStore**: 用户长期记忆存储（设计偏好、常用组件、操作模式）
- **AI Provider 抽象层**: 可插拔的 LLM 提供商（OpenAI GPT-4o、Anthropic Claude、自定义）

### 2. Plugin UI 新增 Agent Chat 面板

将 Plugin UI 重构为 Tab 布局：

- **💬 Chat Tab**: Agent 聊天面板（消息列表、工具调用卡片、截图预览、输入框）
- **⚙️ Settings Tab**: 原有的连接状态、MCP 配置、AI 配置（Key/模型/Provider）、活动日志

### 3. Plugin 通信层新增 agent-manager

独立于已有的 `ws-manager`（WebSocket 命令通道），新增 `agent-manager`（HTTP SSE 聊天通道）：
- HTTP SSE 用于 Chat 流式响应（天然适合 LLM token 流）
- WebSocket 仍专注于命令执行通道
- 两条通道解耦，互不干扰

### 4. packages/mcp-server 扩展 tool-schema-converter

新增 Zod → JSON Schema 转换器，使同一套 ToolDefinition 同时服务 MCP 模式和 Agent 模式的 function calling。

### 5. packages/shared 扩展 Agent 相关类型

新增 ChatMessage、AgentEvent（SSE 事件）、AgentConfig、MemoryEntry 等类型定义。

## Capabilities

### New Capabilities

- `agent-loop`: Agent 自主执行循环（感知 → 规划 → 执行 → 验证），支持最大 20 轮/次对话，护栏控制（最大步数、Token 预算、错误重试）
- `agent-chat-api`: SSE 流式 Chat API，支持 thinking/token/tool_start/tool_result/verify_screenshot/done 等事件类型
- `agent-context-injection`: 每轮自动采集 Figma 上下文（编辑器状态、选区信息、页面结构），注入为 LLM system message 的动态部分
- `agent-auto-verify`: 视觉修改后自动截图 + 布局修改后自动问题检测，将验证结果反馈给 LLM 以决定是否需要继续修复
- `agent-memory`: 短期记忆（当前对话 + 工作状态）、工作记忆（任务计划和进度）、长期记忆（用户设计偏好、常用组件、操作模式），SQLite 持久化
- `agent-tool-adapter`: ToolDefinition Zod schema → LLM function calling JSON Schema 自动转换，同一套工具定义同时服务 MCP 和 Agent
- `ai-provider-abstraction`: 可插拔 AI Provider（OpenAI、Anthropic、自定义），统一的 streaming chat completion 接口
- `agent-config-management`: AI 配置管理（API Key、模型选择、Provider 切换），支持用户自带 Key 和服务端预配置混合模式
- `plugin-chat-ui`: Figma Plugin 内置 Agent Chat 面板，支持消息列表、工具调用状态卡片、验证截图预览、Markdown 渲染
- `plugin-tab-layout`: Plugin UI Tab 布局重构（Chat / Settings 双面板切换）
- `agent-confirmation`: 破坏性操作确认机制——创建/修改自动执行，大量删除需要用户确认
- `multimodal-support`: 多模态支持——截图输入给 LLM 进行视觉分析判断，AI 生图能力（通过 IMG 操作生成图片）

### Modified Capabilities

- `plugin-ui`: 从单面板重构为 Tab 布局，Chat 作为默认 Tab
- `shared-protocol`: 扩展 Agent 相关类型定义（ChatMessage、AgentEvent、AgentConfig 等）
- `mcp-server-tools`: 新增 tool-schema-converter，ToolDefinition 服务于双模式

### Preserved Capabilities

- `mcp-mode`: 完整保留 MCP 外部 Agent 模式，AgentModule 和 McpModule 完全独立
- `ws-relay`: WebSocket 命令通道不变，Agent 和 MCP 共享
- `token-system`: Token 认证机制不变，Agent Chat API 复用同一套 Token
- `plugin-handlers`: 所有 Figma 命令处理器（15 个 handlers）完全复用
- `dsl-parser`: DSL 解析器完全复用
- `bridge-service`: BridgeService 命令桥接完全复用，Agent 通过同一个 CommandSender 接口调用

## Impact

- **新增 npm 依赖**: `openai`（OpenAI SDK）、`@anthropic-ai/sdk`（Anthropic SDK）、`zod-to-json-schema`（Zod → JSON Schema 转换）
- **Server 新增模块**: AgentModule（约 8 个新文件）
- **Plugin UI 新增组件**: 约 6 个新 React 组件 + 2 个 hooks + 1 个通信管理器
- **packages/shared 扩展**: 新增 ~100 行类型定义
- **packages/mcp-server 扩展**: 新增 tool-schema-converter（~50 行）
- **数据库扩展**: SQLite 新增 conversations、messages、memories 三张表
- **Plugin manifest.json**: 无需改动（已有的网络白名单已覆盖 Server 域名）
- **向后兼容**: MCP 模式完全不受影响，所有已有功能保持原样
- **改动比例**: 复用 ~70%（工具定义、命令处理器、通信链路）| 扩展 ~10% | 新增 ~20%
