// ── Agent Loop Guardrails ───────────────────────────

/** Maximum turns (LLM reasoning cycles) — safety circuit breaker, not expected limit */
export const MAX_AGENT_TURNS = 30;

/** Maximum tool calls allowed per single LLM turn */
export const MAX_TOOL_CALLS_PER_TURN = 15;

/** Stop after this many consecutive tool call failures */
export const MAX_CONSECUTIVE_FAILURES = 3;

/** Number of delete operations that triggers user confirmation */
export const DELETE_CONFIRM_THRESHOLD = 3;

// ── Default AI Configuration ────────────────────────

/** Default AI model */
export const DEFAULT_MODEL = 'deepseek-v3.2';

/** Default AI provider */
export const DEFAULT_PROVIDER = 'deepseek' as const;

/** Default base URL (AiCodeWith relay) */
export const DEFAULT_BASE_URL = 'https://api.aicodewith.com';

/** Default temperature for LLM calls */
export const DEFAULT_TEMPERATURE = 0.7;

/** Default max tokens for LLM response */
export const DEFAULT_MAX_TOKENS = 4096;

// ── Memory Configuration ────────────────────────────

/** Maximum number of long-term memories to inject per conversation */
export const MAX_MEMORY_INJECTION = 10;

/** Memory relevance decay factor per day of inactivity */
export const MEMORY_RELEVANCE_DECAY = 0.95;

// ── SSE Configuration ───────────────────────────────

/** SSE keep-alive interval in milliseconds */
export const SSE_KEEPALIVE_INTERVAL = 15_000;

/** SSE connection timeout in milliseconds */
export const SSE_CONNECTION_TIMEOUT = 300_000; // 5 minutes
