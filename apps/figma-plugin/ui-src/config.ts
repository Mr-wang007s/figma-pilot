import { RECONNECT_DELAYS } from '@vibe-design/shared';

/* ── Environment Config ── */
type EnvMode = 'local' | 'cloud';

export interface EnvConfigItem {
  baseUrl: string;
  wsUrl: string | null; // null = derived from baseUrl + /ws/:token
  mode: EnvMode;
  label: string;
}

export const ENV_CONFIG: Record<string, EnvConfigItem> = {
  local: {
    baseUrl: 'http://localhost:3000',
    wsUrl: null, // derived from baseUrl, same as cloud mode
    mode: 'local',
    label: 'Local',
  },
  production: {
    baseUrl: 'https://vibe-design.up.railway.app',
    wsUrl: null,
    mode: 'cloud',
    label: 'Production',
  },
};

export const DEFAULT_CHANNEL_ID = 'default';
export const MAX_LOG = 300;
export const MAX_RECONNECT = 5;
export { RECONNECT_DELAYS };

/* ── Feature Flags ── */
export const FEATURE_FLAGS = {
  /** Enable the Chat tab (agent chat integration). Set to true when ready for release. */
  enableChat: false,
} as const;
