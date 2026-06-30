import type { ChatCompletionParams, ChatCompletionChunk } from '@vibe-design/shared';

/**
 * Unified AI Provider interface.
 *
 * Each provider (OpenAI, Anthropic, etc.) implements this interface,
 * converting its native streaming format to a common ChatCompletionChunk stream.
 * The AgentLoop consumes this stream without knowing which provider is running.
 */
export interface AIProvider {
  readonly name: string;

  /**
   * Stream a chat completion from the LLM.
   * Yields ChatCompletionChunk events: text_delta, tool_call, tool_call_delta, finish.
   */
  chatCompletion(params: ChatCompletionParams): AsyncGenerator<ChatCompletionChunk>;
}
