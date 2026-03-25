import { Injectable } from '@nestjs/common';
import type { AgentConfig, AIProviderType } from '@vibe-design/shared';
import type { AIProvider } from './provider.interface.js';
import { AnthropicProvider } from './anthropic.provider.js';
import { DeepSeekProvider } from './deepseek.provider.js';

/**
 * Factory for creating AI Provider instances.
 *
 * NestJS Injectable — used by AgentService to get the right provider
 * based on user configuration. Caches instances per provider:apiKey:baseUrl
 * to avoid re-creating SDK clients unnecessarily.
 */
@Injectable()
export class AIProviderFactory {
  private readonly cache = new Map<string, AIProvider>();

  /**
   * Get or create an AIProvider based on agent config.
   * Uses a cache key of `provider:apiKey:baseUrl` so the same user reuses their client.
   */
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
        return new AnthropicProvider(apiKey, config.baseUrl);
      case 'deepseek':
        return new DeepSeekProvider(apiKey, config.baseUrl);
      default:
        throw new Error(`Unknown AI provider type: ${config.provider satisfies never}`);
    }
  }
}
