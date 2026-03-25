import type { ChatCompletionParams, ChatCompletionChunk, ChatMessage, ChatMessageContent } from '@vibe-design/shared';
import type { AIProvider } from './provider.interface.js';

/**
 * DeepSeek AI provider.
 *
 * Uses the OpenAI-compatible Chat Completions API at https://api.deepseek.com.
 * Implemented with native `fetch` (no openai npm dependency).
 * Converts the OpenAI-format streaming chunks into the unified
 * ChatCompletionChunk format consumed by AgentLoop.
 */
export class DeepSeekProvider implements AIProvider {
  readonly name = 'deepseek';
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, baseUrl?: string) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl ?? 'https://api.deepseek.com';
  }

  async *chatCompletion(params: ChatCompletionParams): AsyncGenerator<ChatCompletionChunk> {
    const messages = params.messages.map(toOpenAIMessage);

    const tools = params.tools?.map((fn) => ({
      type: 'function' as const,
      function: {
        name: fn.name,
        description: fn.description,
        parameters: fn.parameters,
      },
    }));

    const body: Record<string, unknown> = {
      model: params.model,
      messages,
      stream: true,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
    };

    if (tools?.length) {
      body.tools = tools;
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`DeepSeek API error: ${response.status} ${errorText}`);
    }

    if (!response.body) {
      throw new Error('DeepSeek API returned no response body');
    }

    for await (const chunk of parseSSEStream(response)) {
      // Text content delta
      const delta = chunk.choices?.[0]?.delta;
      if (!delta) continue;

      if (delta.content) {
        yield { type: 'text_delta', content: delta.content };
      }

      // Tool call deltas
      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          if (tc.function?.name) {
            yield {
              type: 'tool_call',
              id: tc.id ?? `call_${Date.now()}`,
              name: tc.function.name,
              arguments: tc.function.arguments ?? '',
            };
          } else if (tc.function?.arguments) {
            yield {
              type: 'tool_call_delta',
              id: tc.id ?? '',
              arguments: tc.function.arguments,
            };
          }
        }
      }

      // Finish reason
      const finishReason = chunk.choices?.[0]?.finish_reason;
      if (finishReason) {
        yield { type: 'finish', reason: mapFinishReason(finishReason) };
      }
    }
  }
}

// ── Message Conversion ─────────────────────────────

interface OpenAIMessage {
  role: string;
  content: string | Array<{ type: string; text?: string; image_url?: { url: string; detail?: string } }>;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

/**
 * Convert unified ChatMessage to OpenAI-compatible message format.
 */
function toOpenAIMessage(msg: ChatMessage): OpenAIMessage {
  if (msg.role === 'system') {
    return {
      role: 'system',
      content: contentToText(msg.content),
    };
  }

  if (msg.role === 'tool') {
    return {
      role: 'tool',
      tool_call_id: msg.tool_call_id ?? '',
      content: contentToText(msg.content),
    };
  }

  if (msg.role === 'assistant') {
    const result: OpenAIMessage = {
      role: 'assistant',
      content: contentToText(msg.content),
    };
    if (msg.tool_calls?.length) {
      result.tool_calls = msg.tool_calls.map((tc) => ({
        id: tc.id,
        type: 'function' as const,
        function: {
          name: tc.function.name,
          arguments: tc.function.arguments,
        },
      }));
    }
    return result;
  }

  // User message — supports multimodal content
  if (typeof msg.content === 'string') {
    return { role: 'user', content: msg.content };
  }

  return {
    role: 'user',
    content: msg.content.map((part) => {
      if (part.type === 'text') {
        return { type: 'text' as const, text: part.text };
      }
      return {
        type: 'image_url' as const,
        image_url: {
          url: part.image_url.url,
          detail: part.image_url.detail ?? 'auto',
        },
      };
    }),
  };
}

/**
 * Flatten ChatMessageContent to plain text.
 */
function contentToText(content: ChatMessageContent): string {
  if (typeof content === 'string') return content;
  return content
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('\n');
}

// ── SSE Stream Parser ──────────────────────────────

interface SSEChunk {
  choices?: Array<{
    delta: {
      content?: string;
      tool_calls?: Array<{
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    finish_reason?: string;
  }>;
}

/**
 * Parse SSE stream from a fetch Response into JSON chunks.
 */
async function* parseSSEStream(response: Response): AsyncGenerator<SSEChunk> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (trimmed === 'data: [DONE]') return;

        if (trimmed.startsWith('data: ')) {
          const jsonStr = trimmed.slice(6);
          try {
            yield JSON.parse(jsonStr) as SSEChunk;
          } catch {
            // Skip malformed JSON
          }
        }
      }
    }

    // Process remaining buffer
    if (buffer.trim() && buffer.trim() !== 'data: [DONE]') {
      const trimmed = buffer.trim();
      if (trimmed.startsWith('data: ')) {
        try {
          yield JSON.parse(trimmed.slice(6)) as SSEChunk;
        } catch {
          // Skip malformed JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Map OpenAI-compatible finish reasons to unified type.
 */
function mapFinishReason(reason: string): 'stop' | 'tool_calls' | 'length' {
  if (reason === 'tool_calls') return 'tool_calls';
  if (reason === 'length') return 'length';
  return 'stop';
}
