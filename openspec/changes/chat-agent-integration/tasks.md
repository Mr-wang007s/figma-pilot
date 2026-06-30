# Chat Agent Integration — Tasks

## Phase 1: MVP Agent Loop + Chat UI

### 1. packages/shared 扩展 Agent 类型

- [x] 1.1 新增 `src/agent-types.ts`：定义 `ChatMessage`、`AgentSSEEvent`（token/context_loading/tool_start/tool_result/verify_screenshot/done/error 等事件类型）、`AgentConfig`、`ConversationInfo`、`MemoryEntry` 接口
- [x] 1.2 新增 `src/agent-constants.ts`：定义 Agent 相关常量——`MAX_AGENT_TURNS = 20`、`MAX_TOOL_CALLS_PER_TURN = 10`、`MAX_CONSECUTIVE_FAILURES = 3`、`DELETE_CONFIRM_THRESHOLD = 3`、`DEFAULT_MODEL = 'gpt-4o'`
- [x] 1.3 在 `src/index.ts` 中导出新增模块
- [x] 1.4 `turbo build --filter=@vibe-design/shared` 验证构建通过

### 2. packages/mcp-server 新增 ToolAdapter

- [x] 2.1 新增 `src/tool-schema-converter.ts`：实现 `zodToFunctionSchema(toolDef: ToolDefinition) → FunctionDefinition`，将 Zod schema 转换为 OpenAI function calling 的 JSON Schema 格式（使用 `zod-to-json-schema` 库）
- [x] 2.2 新增 `toFunctionDefinitions(tools: ToolDefinition[]) → FunctionDefinition[]`：批量转换所有工具定义
- [x] 2.3 在 `src/index.ts` 中导出新增模块
- [x] 2.4 安装依赖 `zod-to-json-schema` 到 packages/mcp-server
- [x] 2.5 `turbo build --filter=@vibe-design/mcp-server` 验证构建通过

### 3. Server 端 AI Provider 抽象层

- [x] 3.1 新增 `apps/server/src/agent/providers/provider.interface.ts`：定义 `AIProvider` 接口——`chatCompletion(params) → AsyncGenerator<ChatCompletionChunk>`，以及 `ChatCompletionParams`（messages/tools/model/temperature/maxTokens）和 `ChatCompletionChunk`（text_delta/tool_call/tool_call_delta/finish）类型
- [x] 3.2 新增 `apps/server/src/agent/providers/openai.provider.ts`：实现 OpenAI Provider，使用 `openai` SDK 的 streaming chat completions，将 OpenAI 流式 chunk 转换为统一的 `ChatCompletionChunk` 格式，支持多模态（image_url 类型 message）
- [x] 3.3 新增 `apps/server/src/agent/providers/provider.factory.ts`：`AIProviderFactory`——根据配置创建 Provider 实例，NestJS Injectable
- [x] 3.4 安装依赖 `openai` 到 apps/server

### 4. Server 端 AgentLoop 核心

- [x] 4.1 新增 `apps/server/src/agent/tool-adapter.ts`：导入 `toFunctionDefinitions()` 将 ToolDefinition 转为 LLM functions；实现 `executeToolCall(sender, toolCall, tools)`——根据 tool name 找到对应 ToolDefinition，通过 CommandSender 发送命令，transformResult 转换结果
- [x] 4.2 新增 `apps/server/src/agent/agent-instructions.ts`：定义 `AGENT_INSTRUCTIONS` system prompt——角色定义（Figma 设计自动化 Agent）、工作方法论（观察→规划→执行→验证）、工具使用指南、验证策略、设计能力说明、交互风格
- [x] 4.3 新增 `apps/server/src/agent/agent-loop.ts`：实现 `AgentLoop` 类——`async *run(context: AgentContext): AsyncGenerator<AgentEvent>`；内部循环：构建 messages → 调用 AIProvider.chatCompletion → 处理 text_delta（yield token 事件）→ 处理 tool_calls（yield tool_start，执行工具，yield tool_result）→ 将 tool results 反馈给 LLM → 判断是否结束（finish reason = stop 或达到 max_turns）；护栏：max_turns、max_tool_calls_per_turn、连续失败次数
- [x] 4.4 新增 `apps/server/src/agent/agent.service.ts`：`AgentService`（NestJS Injectable）——`async *executeTurn(token, conversationId, userMessage, config) → AsyncGenerator<AgentEvent>`；职责：加载对话历史、创建 CommandSender（复用 BridgeService.createSenderForToken）、构建 AgentContext、调用 AgentLoop.run()、保存消息到历史

### 5. Server 端 AgentController

- [x] 5.1 新增 `apps/server/src/agent/agent.controller.ts`：`POST /api/agent/:token/chat`——接收 `{ message, conversationId?, config? }`，Token 验证（复用 TokenService），返回 SSE 流（`Content-Type: text/event-stream`），遍历 AgentService.executeTurn() 的 AsyncGenerator，每个 AgentEvent 转为 SSE 格式 `event: <type>\ndata: <json>\n\n` 输出
- [x] 5.2 新增 `GET /api/agent/:token/conversations`：列出该 token 的所有对话
- [x] 5.3 新增 `DELETE /api/agent/:token/conversations/:id`：删除指定对话
- [x] 5.4 新增 `apps/server/src/agent/agent.module.ts`：声明 AgentController、providers（AgentService、AIProviderFactory）、imports（TokenModule、BridgeModule）
- [x] 5.5 在 `apps/server/src/app.module.ts` 中导入 AgentModule
- [x] 5.6 `turbo build --filter=@vibe-design/server` 验证构建通过

### 6. Plugin UI Tab 布局重构

- [x] 6.1 新增 `ui-src/components/TabBar.tsx`：Tab 切换组件——Chat（💬）和 MCP（🔌），支持 active 状态样式，紧凑设计适配 350px 宽度
- [x] 6.2 重构 `ui-src/App.tsx`：引入 TabBar，根据 activeTab 渲染 ChatPanel 或 McpPanel；Chat 和 MCP 两个功能完全独立
- [x] 6.3 新增 `ui-src/components/McpPanel.tsx`：包含原有的 DevToolbar、ConnectionCard、McpConfigCard、ActivityLog，作为独立的 MCP 功能面板

### 7. Plugin Chat UI 组件

- [x] 7.1 新增 `ui-src/components/ChatPanel.tsx`：Chat 面板主容器——顶部 Agent 状态栏（连接状态/Turn 计数）、中间消息列表（自动滚动到底部）、底部输入区域
- [x] 7.2 新增 `ui-src/components/ChatMessage.tsx`：消息气泡组件——区分 user/assistant 角色样式，assistant 消息支持基本 Markdown 渲染（加粗/代码/列表），暗黑主题适配
- [x] 7.3 新增 `ui-src/components/ChatInput.tsx`：输入组件——textarea（自动高度调整）、发送按钮、Enter 发送/Shift+Enter 换行、发送中禁用状态、连接断开时禁用
- [x] 7.4 新增 `ui-src/components/ToolCallCard.tsx`：工具调用状态卡片——显示工具名称、参数摘要、执行状态（pending/running/success/error）、耗时，折叠/展开详情
- [x] 7.5 新增 `ui-src/hooks/use-chat.ts`：Chat 状态管理 Hook——管理 messages 数组、isStreaming 状态、activeConversationId、sendMessage() 方法（调用 agent-manager）、处理 SSE 事件更新消息列表

### 8. Plugin agent-manager 通信层

- [x] 8.1 新增 `ui-src/agent-manager.ts`：实现 `sendChatMessage(token, message, conversationId, config)` → 发起 `POST /api/agent/:token/chat` 请求，解析 SSE 流，为每个事件触发回调（onToken、onToolStart、onToolResult、onDone、onError）；使用 `fetch()` + `ReadableStream` 读取 SSE 响应；根据环境配置（local/cloud）构建 API URL
- [x] 8.2 实现 SSE 流解析：逐行读取 `event:` 和 `data:` 字段，JSON.parse data，按 event type 分发到对应回调
- [x] 8.3 支持取消请求（AbortController），用户点击"停止生成"时中断 SSE 流

### 9. Phase 1 集成验证

- [x] 9.1 `turbo build` 全量构建通过
- [x] 9.2 `turbo typecheck` 零类型错误
- [ ] 9.3 本地端到端验证：启动 Server → 打开 Plugin → 连接 WS → 切换到 Chat Tab → 输入消息 → Agent 调用工具 → 设计变化 → 流式回复显示

---

## Phase 2: 上下文增强 + 自动验证

### 10. Server 端 ContextInjector

- [x] 10.1 新增 `apps/server/src/agent/context-injector.ts`：`ContextInjector`（Injectable）——`async buildContext(token) → AgentContext`；通过 BridgeService.createSenderForToken(token) 发送 `GET_EDITOR_STATE` 命令获取编辑器状态（文件名、当前页面、选区信息）；如果有选区，发送 `SNAPSHOT_LAYOUT` 获取选区节点的布局信息
- [x] 10.2 实现上下文注入到 system message：将编辑器状态格式化为 `[Current Context]` 部分，插入 AGENT_INSTRUCTIONS 之后
- [x] 10.3 在 AgentLoop 中集成：每轮开始前调用 ContextInjector.buildContext()，更新 system message 的动态部分

### 11. Server 端 AutoVerifier

- [x] 11.1 新增 `apps/server/src/agent/auto-verifier.ts`：`AutoVerifier`（Injectable）——`async verify(token, toolResults) → VerifyResult`；判断工具调用是否涉及视觉修改（batch_design、set_variables 等）；如果涉及，自动调用 `GET_SCREENSHOT` 获取截图，调用 `SNAPSHOT_LAYOUT` 检测布局问题
- [x] 11.2 将验证结果（截图 base64 + 布局问题列表）作为额外的 tool result 反馈给 LLM，让 LLM 判断是否需要继续修复
- [x] 11.3 在 AgentLoop 中集成：工具执行完成后，调用 AutoVerifier.verify()，yield verify_screenshot / verify_layout 事件

### 12. Plugin 验证截图展示

- [x] 12.1 新增 `ui-src/components/ScreenshotCard.tsx`：验证截图展示组件——缩略图 + 点击放大、布局问题列表、Agent 分析文本
- [x] 12.2 在 ChatMessage 中集成：当收到 verify_screenshot 事件时，在 Agent 消息中插入 ScreenshotCard
- [x] 12.3 在 use-chat.ts 中处理 context_update、verify_screenshot、verify_layout 事件

---

## Phase 3: 记忆系统 + 多 Provider

### 13. Server 端 ConversationStore

- [ ] 13.1 新增 `apps/server/src/agent/conversation.store.ts`：使用 better-sqlite3 创建 conversations 和 messages 表；实现 CRUD 操作——createConversation、addMessage、getMessages、listConversations、deleteConversation
- [ ] 13.2 在 AgentService 中集成：executeTurn 开始前加载对话历史，结束后保存用户消息和 Agent 回复
- [ ] 13.3 AgentController 的 GET/DELETE conversations 端点连接到 ConversationStore

### 14. Server 端 MemoryStore (长期记忆)

- [ ] 14.1 新增 `apps/server/src/agent/memory.store.ts`：SQLite memories 表；实现 addMemory、getMemories(token, limit)、updateRelevance、pruneOldMemories
- [ ] 14.2 在 AgentLoop 中集成记忆注入：每次对话开始时，从 MemoryStore 读取该 token 的记忆（按 relevance 排序，取 top 10），格式化为 `[User Preferences]` 插入 system prompt
- [ ] 14.3 在 AgentLoop 结束后，分析对话内容提取可记忆的偏好/模式，通过 LLM 摘要后存入 MemoryStore（使用单独的 LLM 调用，不阻塞主流程）

### 15. Anthropic Provider

- [ ] 15.1 新增 `apps/server/src/agent/providers/anthropic.provider.ts`：使用 `@anthropic-ai/sdk` 实现 AIProvider 接口，处理 Anthropic 消息格式差异（content blocks vs string）、tool_use/tool_result 格式转换
- [ ] 15.2 安装依赖 `@anthropic-ai/sdk` 到 apps/server
- [ ] 15.3 在 AIProviderFactory 中注册 Anthropic Provider

### 16. Plugin AI 配置界面

- [x] 16.1 新增 `ui-src/components/AgentConfigCard.tsx`：AI 配置卡片——Provider 选择（OpenAI/Anthropic）、API Key 输入（密码样式+显示/隐藏切换）、模型选择（下拉列表）、保存按钮；Key 存储在 Plugin localStorage；支持 compact 模式
- [x] 16.2 在 ChatPanel 中集成 AgentConfigCard：无 API Key 时空白页内嵌配置引导，状态栏设置图标可随时展开/折叠配置面板
- [x] 16.3 agent-manager 在发送请求时携带 config（apiKey、model、provider），Server 端接收后用于创建 Provider 实例

---

## Phase 4: 体验打磨

### 17. 操作确认机制

- [ ] 17.1 在 AgentLoop 中实现确认逻辑：解析 batch_design operations，统计 Delete 操作数量；如果 > DELETE_CONFIRM_THRESHOLD，yield needs_confirm 事件，暂停 Agent Loop 等待用户确认
- [ ] 17.2 在 Plugin agent-manager 中处理 needs_confirm 事件：显示确认对话框，用户选择后发送确认请求
- [ ] 17.3 AgentController 新增 `POST /api/agent/:token/confirm` 端点，接收确认结果，恢复 Agent Loop

### 18. Chat 体验优化

- [ ] 18.1 ChatMessage 组件增强 Markdown 渲染：支持代码块（语法高亮）、表格、标题、引用
- [ ] 18.2 ChatInput 支持快捷指令：输入 `/` 显示命令列表（/clear 清除对话、/new 新建对话、/undo 撤销上一步）
- [ ] 18.3 ToolCallCard 增加重试按钮：工具调用失败时允许用户手动重试
- [ ] 18.4 消息列表支持对话切换：下拉选择历史对话

### 19. 错误恢复策略

- [ ] 19.1 AgentLoop 实现降级策略：工具调用超时后自动重试一次；连续失败时尝试简化操作（将大批量拆分为小批量）
- [ ] 19.2 网络断开恢复：agent-manager 检测到 SSE 连接断开后，通知用户并提供重试按钮
- [ ] 19.3 Agent 异常退出时保存上下文，用户下次对话可以继续

### 20. 最终验证

- [ ] 20.1 `turbo build` + `turbo typecheck` 全量通过
- [ ] 20.2 端到端测试：完整的 Agent 对话流程（多轮工具调用 + 自动验证 + 截图展示）
- [ ] 20.3 多 Provider 测试：OpenAI 和 Anthropic 分别验证
- [ ] 20.4 记忆测试：跨对话验证长期记忆生效
- [ ] 20.5 确认机制测试：大量删除触发确认，用户确认/拒绝后 Agent 正确响应
- [ ] 20.6 性能测试：20 轮 Agent Loop 完整执行，无超时/无内存泄漏
