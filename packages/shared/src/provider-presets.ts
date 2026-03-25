import type { AIProviderType } from './agent-types.js';

// ── Preset Interfaces ──────────────────────────────

export interface ModelPreset {
  id: string;
  displayName: string;
  isDefault?: boolean;
}

export interface EndpointPreset {
  id: string;
  label: string;
  baseUrl: string;
  isDefault?: boolean;
}

export interface ProviderPreset {
  id: AIProviderType;
  name: string;
  defaultBaseUrl: string;
  apiKeyPlaceholder: string;
  models: ModelPreset[];
  endpoints?: EndpointPreset[];
}

// ── Provider Presets ───────────────────────────────

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'anthropic',
    name: 'AiCodeWith',
    defaultBaseUrl: 'https://api.aicodewith.com',
    apiKeyPlaceholder: 'sk-acw-...',
    models: [
      { id: 'claude-sonnet-4-20250514', displayName: 'Claude Sonnet 4', isDefault: true },
      { id: 'claude-opus-4-20250514', displayName: 'Claude Opus 4' },
      { id: 'claude-haiku-4-20250514', displayName: 'Claude Haiku 4' },
    ],
  },
];

/**
 * Get a provider preset by its ID.
 */
export function getProviderPreset(id: AIProviderType): ProviderPreset | undefined {
  return PROVIDER_PRESETS.find((p) => p.id === id);
}

/**
 * Get the default model ID for a provider.
 */
export function getDefaultModel(providerId: AIProviderType): string {
  const preset = getProviderPreset(providerId);
  if (!preset) return '';
  const defaultModel = preset.models.find((m) => m.isDefault);
  return defaultModel?.id ?? preset.models[0]?.id ?? '';
}

/**
 * Get the default base URL for a provider.
 */
export function getDefaultBaseUrl(providerId: AIProviderType): string {
  const preset = getProviderPreset(providerId);
  return preset?.defaultBaseUrl ?? '';
}
