import { Injectable } from '@nestjs/common';
import type { AgentConfig, AIProviderType } from '@vibe-design/shared';
import type { AIProvider } from './provider.interface.js';
import { AnthropicProvider } from './anthropic.provider.js';
import { OpenAICompatProvider } from './openai-compat.provider.js';

/**
 * Factory for creating AI Provider instances.
 *
 * All models go through aicodewith relay (https://api.aicodewith.com).
 * aicodewith uses "原生透传" — no format conversion:
 *   - Claude models → Anthropic native API format (via @anthropic-ai/sdk)
 *   - DeepSeek models → OpenAI-compatible format (via fetch)
 *   - Future OpenAI/Gemini models → OpenAI-compatible format
 *
 * Caches instances per provider:apiKey:baseUrl to avoid re-creating clients.
 */
@Injectable()
export class AIProviderFactory {
  private readonly cache = new Map<string, AIProvider>();

  create(config: AgentConfig): AIProvider {
    const cacheKey = `${config.provider}:${config.apiKey}:${config.baseUrl ?? ''}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const provider = this.buildProvider(config);
    this.cache.set(cacheKey, provider);
    return provider;
  }

  private buildProvider(config: AgentConfig): AIProvider {
    const apiKey = config.apiKey ?? '';
    switch (config.provider) {
      case 'anthropic':
        // Claude models: Anthropic native Messages API
        return new AnthropicProvider(apiKey, config.baseUrl);
      case 'deepseek':
        // DeepSeek models: OpenAI-compatible Chat Completions API
        return new OpenAICompatProvider('deepseek', apiKey, config.baseUrl);
      default:
        throw new Error(`Unknown AI provider type: ${config.provider satisfies never}`);
    }
  }
}
