import Anthropic from '@anthropic-ai/sdk';
import type { ChatCompletionParams, ChatCompletionChunk, ChatMessage, ChatMessageContent } from '@vibe-design/shared';
import { DEFAULT_BASE_URL } from '@vibe-design/shared';
import type { AIProvider } from './provider.interface.js';

/**
 * Anthropic AI provider (Claude models).
 *
 * Uses the official @anthropic-ai/sdk with configurable baseURL,
 * defaulting to AiCodeWith relay (https://api.aicodewith.com).
 * Converts the Anthropic Messages API streaming format into
 * the unified ChatCompletionChunk format consumed by AgentLoop.
 */
export class AnthropicProvider implements AIProvider {
  readonly name = 'anthropic';
  private readonly client: Anthropic;

  constructor(apiKey: string, baseURL?: string) {
    this.client = new Anthropic({
      apiKey,
      baseURL: baseURL ?? DEFAULT_BASE_URL,
    });
  }

  async *chatCompletion(params: ChatCompletionParams): AsyncGenerator<ChatCompletionChunk> {
    // Extract system message(s) — Anthropic uses a top-level `system` param
    const systemParts: string[] = [];
    const nonSystemMessages: ChatMessage[] = [];

    for (const msg of params.messages) {
      if (msg.role === 'system') {
        systemParts.push(contentToText(msg.content));
      } else {
        nonSystemMessages.push(msg);
      }
    }

    const system = systemParts.length > 0 ? systemParts.join('\n\n') : undefined;
    const messages = toAnthropicMessages(nonSystemMessages);

    const tools = params.tools?.map((fn) => ({
      name: fn.name,
      description: fn.description,
      input_schema: fn.parameters as Anthropic.Tool['input_schema'],
    }));

    // Track current tool_use block ID for input_json_delta
    let currentToolId = '';
    // Track whether current content block is a thinking block
    let isThinkingBlock = false;

    // Enable extended thinking for supported models
    const supportsThinking = /claude-(sonnet|opus)-[4-9]/.test(params.model);
    const maxTokens = params.maxTokens ?? 16000;

    // Build request params — thinking requires temperature=1 (or omitted)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const requestParams: any = {
      model: params.model,
      max_tokens: maxTokens,
      system,
      messages,
      tools: tools?.length ? tools : undefined,
    };

    if (supportsThinking) {
      // Use budget_tokens mode: allocate ~60% of max_tokens for thinking
      const budgetTokens = Math.max(1024, Math.floor(maxTokens * 0.6));
      requestParams.thinking = {
        type: 'enabled',
        budget_tokens: budgetTokens,
      };
      // Extended thinking requires temperature=1 or unset
      requestParams.temperature = 1;
      console.log(`[AnthropicProvider] Extended thinking enabled: budget_tokens=${budgetTokens}, max_tokens=${maxTokens}`);
    } else {
      requestParams.temperature = params.temperature;
    }

    const stream = this.client.messages.stream(requestParams);

    for await (const event of stream) {
      switch (event.type) {
        case 'content_block_start': {
          console.log('[AnthropicProvider] content_block_start:', event.content_block.type);
          if (event.content_block.type === 'tool_use') {
            currentToolId = event.content_block.id;
            isThinkingBlock = false;
            yield {
              type: 'tool_call',
              id: event.content_block.id,
              name: event.content_block.name,
              arguments: '',
            };
          } else if (event.content_block.type === 'thinking') {
            isThinkingBlock = true;
          } else {
            isThinkingBlock = false;
          }
          break;
        }

        case 'content_block_delta': {
          console.log('[AnthropicProvider] content_block_delta type:', event.delta.type);
          if (event.delta.type === 'text_delta') {
            yield { type: 'text_delta', content: event.delta.text };
          } else if (event.delta.type === 'input_json_delta') {
            yield {
              type: 'tool_call_delta',
              id: currentToolId,
              arguments: event.delta.partial_json,
            };
          } else if (event.delta.type === 'thinking_delta') {
            console.log('[AnthropicProvider] thinking_delta, length:', event.delta.thinking?.length ?? 0);
            yield { type: 'thinking_delta', content: event.delta.thinking };
          }
          break;
        }

        case 'content_block_stop': {
          console.log('[AnthropicProvider] content_block_stop, isThinkingBlock:', isThinkingBlock);
          if (isThinkingBlock) {
            yield { type: 'thinking_done' };
            isThinkingBlock = false;
          }
          break;
        }

        case 'message_delta': {
          const reason = mapStopReason(event.delta.stop_reason);
          yield { type: 'finish', reason };
          break;
        }

        default:
          break;
      }
    }
  }
}

// ── Helpers ─────────────────────────────────────────

type AnthropicMessageParam = Anthropic.MessageParam;
type AnthropicContentBlock = Anthropic.ContentBlockParam;

/**
 * Convert unified ChatMessage[] to Anthropic message format.
 *
 * Key differences from OpenAI format:
 * - No 'system' role in messages (extracted separately)
 * - tool results → role: 'user' with content block type: 'tool_result'
 * - assistant tool_calls → content blocks with type: 'tool_use'
 * - images use { type: 'image', source: { type: 'base64', ... } }
 */
function toAnthropicMessages(messages: ChatMessage[]): AnthropicMessageParam[] {
  const result: AnthropicMessageParam[] = [];

  for (const msg of messages) {
    if (msg.role === 'user') {
      result.push({
        role: 'user',
        content: toAnthropicContent(msg.content),
      });
    } else if (msg.role === 'assistant') {
      const content: AnthropicContentBlock[] = [];

      // Text content
      const textContent = contentToText(msg.content);
      if (textContent) {
        content.push({ type: 'text', text: textContent });
      }

      // Tool calls → tool_use blocks
      if (msg.tool_calls?.length) {
        for (const tc of msg.tool_calls) {
          let input: Record<string, unknown> = {};
          try {
            input = JSON.parse(tc.function.arguments) as Record<string, unknown>;
          } catch {
            // If arguments can't be parsed, use empty object
          }
          content.push({
            type: 'tool_use',
            id: tc.id,
            name: tc.function.name,
            input,
          });
        }
      }

      if (content.length > 0) {
        result.push({ role: 'assistant', content });
      }
    } else if (msg.role === 'tool') {
      // Tool result → user message with tool_result content block
      result.push({
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: msg.tool_call_id ?? '',
            content: contentToText(msg.content),
          },
        ],
      });
    }
  }

  // Anthropic requires messages to alternate user/assistant.
  // Merge consecutive same-role messages if needed.
  return mergeConsecutiveRoles(result);
}

/**
 * Convert ChatMessageContent to Anthropic content blocks.
 */
function toAnthropicContent(content: ChatMessageContent): string | AnthropicContentBlock[] {
  if (typeof content === 'string') return content;

  const blocks: AnthropicContentBlock[] = [];
  for (const part of content) {
    if (part.type === 'text') {
      blocks.push({ type: 'text', text: part.text });
    } else if (part.type === 'image_url') {
      const url = part.image_url.url;
      // Handle base64 data URIs
      const match = url.match(/^data:(image\/\w+);base64,(.+)$/);
      if (match) {
        blocks.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: match[1] as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp',
            data: match[2],
          },
        });
      } else {
        // URL-based image — Anthropic supports url source
        blocks.push({
          type: 'image',
          source: {
            type: 'url',
            url,
          },
        });
      }
    }
  }
  return blocks;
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

/**
 * Merge consecutive messages with the same role.
 * Anthropic requires strict user/assistant alternation.
 */
function mergeConsecutiveRoles(messages: AnthropicMessageParam[]): AnthropicMessageParam[] {
  if (messages.length === 0) return messages;

  const merged: AnthropicMessageParam[] = [messages[0]];

  for (let i = 1; i < messages.length; i++) {
    const current = messages[i];
    const last = merged[merged.length - 1];

    if (current.role === last.role) {
      // Merge content blocks
      const lastContent = Array.isArray(last.content) ? last.content : [{ type: 'text' as const, text: last.content }];
      const currentContent = Array.isArray(current.content)
        ? current.content
        : [{ type: 'text' as const, text: current.content }];
      merged[merged.length - 1] = {
        role: last.role,
        content: [...lastContent, ...currentContent],
      };
    } else {
      merged.push(current);
    }
  }

  return merged;
}

/**
 * Map Anthropic stop reasons to unified type.
 */
function mapStopReason(reason: string | null | undefined): 'stop' | 'tool_calls' | 'length' {
  if (reason === 'tool_use') return 'tool_calls';
  if (reason === 'max_tokens') return 'length';
  return 'stop';
}
