import type { LayoutProblem } from './types.js';

// ── Chat Message Types ──────────────────────────────

export type ChatMessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface ChatMessageContentText {
  type: 'text';
  text: string;
}

export interface ChatMessageContentImage {
  type: 'image_url';
  image_url: {
    url: string; // base64 data URI or URL
    detail?: 'low' | 'high' | 'auto';
  };
}

export type ChatMessageContent = string | (ChatMessageContentText | ChatMessageContentImage)[];

export interface ChatMessage {
  role: ChatMessageRole;
  content: ChatMessageContent;
  name?: string;
  tool_calls?: ToolCallInfo[];
  tool_call_id?: string;
}

export interface ToolCallInfo {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

// ── AI Provider Types ───────────────────────────────

export interface FunctionDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema
}

export interface ChatCompletionParams {
  model: string;
  messages: ChatMessage[];
  tools?: FunctionDefinition[];
  temperature?: number;
  maxTokens?: number;
}

export type ChatCompletionChunk =
  | { type: 'text_delta'; content: string }
  | { type: 'tool_call'; id: string; name: string; arguments: string }
  | { type: 'tool_call_delta'; id: string; arguments: string }
  | { type: 'thinking_delta'; content: string }
  | { type: 'thinking_done' }
  | { type: 'finish'; reason: 'stop' | 'tool_calls' | 'length' };

// ── Agent SSE Event Types ───────────────────────────

export type AgentSSEEventType =
  | 'token'
  | 'thinking'
  | 'context_loading'
  | 'context_update'
  | 'tool_start'
  | 'tool_result'
  | 'verify_screenshot'
  | 'verify_layout'
  | 'turn_count'
  | 'needs_confirm'
  | 'done'
  | 'error';

export interface AgentSSEEventToken {
  event: 'token';
  data: { content: string };
}

export interface AgentSSEEventContextLoading {
  event: 'context_loading';
  data: { message: string };
}

export interface AgentSSEEventContextUpdate {
  event: 'context_update';
  data: { editorState: unknown; selection?: unknown[] };
}

export interface AgentSSEEventToolStart {
  event: 'tool_start';
  data: { id: string; name: string; arguments: unknown };
}

export interface AgentSSEEventToolResult {
  event: 'tool_result';
  data: { id: string; success: boolean; summary: string; duration?: number; screenshotBase64?: string };
}

export interface AgentSSEEventVerifyScreenshot {
  event: 'verify_screenshot';
  data: { base64: string; nodeId: string; analysis?: string };
}

export interface AgentSSEEventVerifyLayout {
  event: 'verify_layout';
  data: { problems: LayoutProblem[]; analysis?: string };
}

export interface AgentSSEEventTurnCount {
  event: 'turn_count';
  data: { current: number; max: number };
}

export interface AgentSSEEventNeedsConfirm {
  event: 'needs_confirm';
  data: { action: string; reason: string; details?: unknown };
}

export interface AgentSSEEventDone {
  event: 'done';
  data: { conversationId: string; turns: number; toolCalls: number };
}

export interface AgentSSEEventError {
  event: 'error';
  data: { code: string; message: string };
}

export interface AgentSSEEventThinking {
  event: 'thinking';
  data: { content: string; done: boolean };
}

export type AgentSSEEvent =
  | AgentSSEEventToken
  | AgentSSEEventThinking
  | AgentSSEEventContextLoading
  | AgentSSEEventContextUpdate
  | AgentSSEEventToolStart
  | AgentSSEEventToolResult
  | AgentSSEEventVerifyScreenshot
  | AgentSSEEventVerifyLayout
  | AgentSSEEventTurnCount
  | AgentSSEEventNeedsConfirm
  | AgentSSEEventDone
  | AgentSSEEventError;

// ── Agent Config ────────────────────────────────────

export type AIProviderType = 'anthropic' | 'deepseek';

export interface AgentConfig {
  provider: AIProviderType;
  apiKey?: string;
  model: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

// ── Agent Context ───────────────────────────────────

export interface AgentContext {
  token: string;
  conversationId: string;
  messages: ChatMessage[];
  config: AgentConfig;
  editorState?: unknown;
  memories?: MemoryEntry[];
  /** Activated Skill for this conversation turn (from /command or activate_skill tool) */
  activatedSkill?: {
    skill: { id: string; name: string; description: string; instructions: string };
    designContext?: { components?: unknown; variables?: unknown; styles?: unknown };
  };
}

// ── Conversation Types ──────────────────────────────

export type ConversationStatus = 'active' | 'archived';

export interface ConversationInfo {
  id: string;
  token: string;
  title: string | null;
  createdAt: number;
  updatedAt: number;
  status: ConversationStatus;
}

// ── Memory Types ────────────────────────────────────

export type MemoryCategory = 'preference' | 'component' | 'pattern';

export interface MemoryEntry {
  id: string;
  token: string;
  category: MemoryCategory;
  content: string;
  relevance: number;
  createdAt: number;
  lastUsedAt: number;
}

// ── Agent Chat Request/Response ─────────────────────

export interface AgentChatRequest {
  message: string;
  conversationId?: string;
  config?: AgentConfig;
}

export interface AgentConfirmRequest {
  approved: boolean;
}

// ── Tool Execution Types ────────────────────────────

export type ToolCallStatus = 'pending' | 'running' | 'success' | 'error';

export interface ToolCallState {
  id: string;
  name: string;
  arguments: unknown;
  status: ToolCallStatus;
  result?: string;
  duration?: number;
  error?: string;
}
