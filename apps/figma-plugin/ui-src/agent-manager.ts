import type { AgentSSEEvent } from '@vibe-design/shared';

// ── Module state ───────────────────────────────────

let currentAbortController: AbortController | null = null;

// ── Public API ─────────────────────────────────────

interface SendChatMessageOptions {
  baseUrl: string;
  token: string;
  message: string;
  conversationId?: string;
  config?: { model?: string; provider?: 'anthropic' | 'deepseek' };
  onEvent: (event: AgentSSEEvent) => void;
}

/**
 * Send a chat message to the Agent endpoint and parse the SSE stream.
 *
 * Uses fetch() + ReadableStream to read the SSE response line by line.
 * Each SSE event is parsed and dispatched to the onEvent callback.
 */
export async function sendChatMessage({
  baseUrl,
  token,
  message,
  conversationId,
  config,
  onEvent,
}: SendChatMessageOptions): Promise<void> {
  // Cancel any in-flight request
  if (currentAbortController) {
    currentAbortController.abort();
  }

  const controller = new AbortController();
  currentAbortController = controller;

  const url = `${baseUrl}/api/agent/${token}/chat`;
  const body = JSON.stringify({
    message,
    conversationId,
    config,
  });

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: controller.signal,
    });
  } catch (error) {
    currentAbortController = null;
    throw error;
  }

  if (!response.ok) {
    currentAbortController = null;
    const text = await response.text().catch(() => '');
    throw new Error(`Agent request failed: ${response.status} ${text}`);
  }

  if (!response.body) {
    currentAbortController = null;
    throw new Error('No response body — SSE streaming not supported');
  }

  // Parse SSE stream
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Process complete SSE messages (separated by double newlines)
      const parts = buffer.split('\n\n');
      // Keep the last (potentially incomplete) part in the buffer
      buffer = parts.pop() ?? '';

      for (const part of parts) {
        const event = parseSSEMessage(part);
        if (event) {
          onEvent(event);
        }
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      const event = parseSSEMessage(buffer);
      if (event) {
        onEvent(event);
      }
    }
  } finally {
    currentAbortController = null;
    reader.releaseLock();
  }
}

/**
 * Cancel the current in-flight chat request.
 */
export function cancelChatRequest(): void {
  if (currentAbortController) {
    currentAbortController.abort();
    currentAbortController = null;
  }
}

// ── Health Check ───────────────────────────────────

/**
 * Check if the Agent service is reachable by sending a lightweight request.
 * Returns true if the service responds, false otherwise.
 * Supports cancellation via AbortSignal.
 */
export async function checkAgentHealth(
  baseUrl: string,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const resp = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      signal,
    });
    return resp.ok;
  } catch {
    return false;
  }
}

// ── SSE Parser ─────────────────────────────────────

/**
 * Parse a single SSE message block into an AgentSSEEvent.
 *
 * SSE format:
 * ```
 * event: <type>
 * data: <json>
 * ```
 */
function parseSSEMessage(raw: string): AgentSSEEvent | null {
  const lines = raw.split('\n');
  let eventType = '';
  let dataStr = '';

  for (const line of lines) {
    if (line.startsWith('event: ')) {
      eventType = line.slice(7).trim();
    } else if (line.startsWith('data: ')) {
      dataStr = line.slice(6);
    } else if (line.startsWith(':')) {
      // Comment line (e.g., keepalive) — skip
      continue;
    }
  }

  if (!eventType || !dataStr) return null;

  try {
    const data = JSON.parse(dataStr);
    if (eventType === 'thinking') {
      console.log('[AgentManager] SSE thinking event:', JSON.stringify(data));
    }
    return { event: eventType, data } as AgentSSEEvent;
  } catch {
    console.warn('[AgentManager] Failed to parse SSE data:', dataStr);
    return null;
  }
}
