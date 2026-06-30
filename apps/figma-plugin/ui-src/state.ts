import { ENV_CONFIG } from './config.js';

/* ── Global mutable state ── */
export const state = {
  ws: null as WebSocket | null,
  reconnectTimer: null as ReturnType<typeof setTimeout> | null,
  reconnectAttempt: 0,
  connectedAt: null as number | null,
  uptimeTimer: null as ReturnType<typeof setInterval> | null,
  cmdTotal: 0,
  errTotal: 0,
  logTotal: 0,
  currentToken: null as string | null,
  currentEnv: 'production',
  isDevMode: false,
  initComplete: false,
  fetchingToken: false,
  cloudBaseUrl: ENV_CONFIG.production.baseUrl,
  cmdTimers: {} as Record<string, number>,
};
