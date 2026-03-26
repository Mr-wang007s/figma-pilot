import type { ChatCompletionParams, ChatCompletionChunk, ChatMessage, ChatMessageContent } from '@vibe-design/shared';
import { DEFAULT_BASE_URL } from '@vibe-design/shared';
import type { AIProvider } from './provider.interface.js';

/**
 * OpenAI-compatible AI provider.
 *
 * Supports any model provider that implements the OpenAI Chat Completions API:
 * - DeepSeek (via aicodewith relay or direct)
 * - OpenAI GPT models
 * - Other OpenAI-compatible providers
 *
 * All requests go through aicodewith relay (https://api.aicodewith.com) by default.
 * aicodewith uses "原生透传" (native passthrough) — no format conversion,
 * preserving the exact OpenAI-compatible API format.
 *
 * Endpoint: POST {baseUrl}/v1/chat/completions
 * Auth: Bearer token via Authorization header
 */
export class OpenAICompatProvider implements AIProvider {
  readonly name: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(name: string, apiKey: string, baseUrl?: string) {
    this.name = name;
    this.apiKey = apiKey;
    this.baseUrl = (baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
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

    const url = `${this.baseUrl}/v1/chat/completions`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      });
    } catch (fetchError) {
      const msg = fetchError instanceof Error ? fetchError.message : String(fetchError);
      throw new Error(`${this.name} network error calling ${url}: ${msg}`);
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`${this.name} API error: ${response.status} ${errorText}`);
    }

    if (!response.body) {
      throw new Error(`${this.name} API returned no response body`);
    }

    // Track tool call IDs by index — OpenAI streaming sends `id` only in the
    // first chunk; subsequent delta chunks use `index` for correlation and may
    // send `id` as empty string (DeepSeek) or omit it entirely.
    const indexToId = new Map<number, string>();

    for await (const chunk of parseSSEStream(response)) {
      const delta = chunk.choices?.[0]?.delta;
      if (!delta) continue;

      if (delta.content) {
        yield { type: 'text_delta', content: delta.content };
      }

      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          const idx = tc.index ?? 0;

          if (tc.function?.name) {
            // First chunk for this tool call — has id and name
            const id = tc.id || `call_${Date.now()}_${idx}`;
            indexToId.set(idx, id);
            console.log(`[${this.name}] tool_call[${idx}] START: id=${id} name=${tc.function.name}`);
            yield {
              type: 'tool_call',
              id,
              name: tc.function.name,
              arguments: tc.function.arguments ?? '',
            };
          } else if (tc.function?.arguments) {
            // Delta chunk — resolve id via index
            const resolvedId = indexToId.get(idx) ?? tc.id ?? '';
            if (!resolvedId) {
              console.warn(`[${this.name}] tool_call_delta[${idx}] cannot resolve id, dropping: ${tc.function.arguments}`);
              continue;
            }
            yield {
              type: 'tool_call_delta',
              id: resolvedId,
              arguments: tc.function.arguments,
            };
          }
        }
      }

      const finishReason = chunk.choices?.[0]?.finish_reason;
      if (finishReason) {
        console.log(`[${this.name}] finish_reason=${finishReason}`);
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

function toOpenAIMessage(msg: ChatMessage): OpenAIMessage {
  if (msg.role === 'system') {
    return { role: 'system', content: contentToText(msg.content) };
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
        function: { name: tc.function.name, arguments: tc.function.arguments },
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
        image_url: { url: part.image_url.url, detail: part.image_url.detail ?? 'auto' },
      };
    }),
  };
}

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
        index?: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    finish_reason?: string;
  }>;
}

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
          try {
            yield JSON.parse(trimmed.slice(6)) as SSEChunk;
          } catch {
            // Skip malformed JSON
          }
        }
      }
    }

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

function mapFinishReason(reason: string): 'stop' | 'tool_calls' | 'length' {
  if (reason === 'tool_calls') return 'tool_calls';
  if (reason === 'length') return 'length';
  return 'stop';
}
