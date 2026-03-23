import { ENV_CONFIG, DEFAULT_CHANNEL_ID, RECONNECT_DELAYS, MAX_RECONNECT } from './config.js';
import { state } from './state.js';
import { setStatus, startUptime, stopUptime, updateStats, log } from './ui-renderer.js';
import { fetchToken } from './token-manager.js';

/* ── Helpers ── */
function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try { return crypto.randomUUID(); } catch (_e) { /* fallback below */ }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

/* ── WS URL ── */
function getWsUrl(): string | null {
  const envCfg = ENV_CONFIG[state.currentEnv];
  if (envCfg.mode === 'local') return envCfg.wsUrl;
  const wsBase = state.cloudBaseUrl.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
  return wsBase + '/ws/' + (state.currentToken || '');
}

/* ── Connect ── */
export function connect(): void {
  const envCfg = ENV_CONFIG[state.currentEnv];
  const isLocal = envCfg.mode === 'local';

  // Cloud mode requires a token; local mode does not
  if (!isLocal && !state.currentToken) {
    log('No token available — click Connect after token is ready', 'error');
    return;
  }

  const url = getWsUrl();
  if (!url) { log('Relay URL is empty', 'error'); return; }

  log('Connecting to ' + url.replace(/figma_\w+/, 'figma_***') + '…');
  setStatus('reconnecting');

  let newWs: WebSocket;
  try { newWs = new WebSocket(url); } catch (e) {
    const errMsg = e instanceof Error ? e.message : String(e);
    log('WebSocket creation failed: ' + errMsg, 'error');
    setStatus('disconnected');
    return;
  }

  state.ws = newWs;

  newWs.onopen = () => {
    log('Connected', 'success');
    setStatus('connected');
    state.reconnectAttempt = 0;
    startUptime();

    // Local mode: join channel after connecting
    if (isLocal) {
      try {
        newWs.send(JSON.stringify({
          id: uuid(), type: 'CHANNEL', channelId: DEFAULT_CHANNEL_ID,
          timestamp: Date.now(), action: 'join', role: 'plugin',
        }));
        log('Joined channel: ' + DEFAULT_CHANNEL_ID, 'success');
      } catch (joinErr) {
        const errMsg = joinErr instanceof Error ? joinErr.message : String(joinErr);
        log('Failed to join channel: ' + errMsg, 'error');
        state.errTotal++; updateStats();
      }
    }

    parent.postMessage({ pluginMessage: { type: 'get-editor-info' } }, '*');
  };

  newWs.onmessage = (event) => {
    let msg: Record<string, unknown>;
    try { msg = JSON.parse(event.data as string); } catch (_e) {
      log('Parse error: ' + String(event.data).slice(0, 80), 'error');
      return;
    }

    if (msg.type === 'COMMAND') {
      state.cmdTotal++;
      updateStats();
      const cmdId = (String(msg.id || '')).slice(0, 8);
      log('━━━ COMMAND #' + state.cmdTotal + ' ━━━', 'separator');
      log('← ' + msg.command + '  [' + cmdId + ']', 'cmd');

      const params = msg.params as Record<string, unknown> | undefined;
      if (params) {
        const paramKeys = Object.keys(params);
        const paramSummary = paramKeys.map((k) => {
          const v = params[k];
          const vs = typeof v === 'string' ? (v.length > 60 ? v.slice(0, 60) + '…' : v) : JSON.stringify(v);
          return k + '=' + vs;
        }).join(', ');
        if (paramSummary) log('params: ' + paramSummary, 'detail');
      }

      state.cmdTimers[String(msg.id)] = Date.now();

      log('→ Forwarding to handler…', 'forward');
      parent.postMessage({ pluginMessage: { type: 'ws-message', data: msg } }, '*');
    } else if (msg.type === 'CHANNEL') {
      const data = msg.data as Record<string, unknown> | undefined;
      const success = data?.success;
      log('Channel ' + (msg.action || '') + (success ? ' ✓' : success === false ? ' ✗' : ''), success === false ? 'error' : 'relay');
    } else if (msg.type === 'HEARTBEAT') {
      newWs.send(JSON.stringify({
        id: uuid(), type: 'HEARTBEAT',
        channelId: msg.channelId || '', timestamp: Date.now(),
      }));
    }
  };

  newWs.onclose = () => {
    log('Disconnected');
    setStatus('disconnected');
    state.ws = null;
    stopUptime();
    scheduleReconnect();
  };

  newWs.onerror = () => {
    state.errTotal++;
    updateStats();
    log('Connection error', 'error');
  };
}

/* ── Disconnect ── */
export function disconnect(): void {
  if (state.reconnectTimer) { clearTimeout(state.reconnectTimer); state.reconnectTimer = null; }
  state.reconnectAttempt = 0;
  if (state.ws) { state.ws.close(); state.ws = null; }
  setStatus('disconnected');
  stopUptime();
  log('Disconnected by user');
}

/* ── Toggle ── */
export function toggleConnection(): void {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    disconnect();
    return;
  }

  const envCfg = ENV_CONFIG[state.currentEnv];
  const isLocal = envCfg.mode === 'local';

  if (isLocal) {
    state.reconnectAttempt = 0;
    connect();
  } else if (!state.currentToken) {
    fetchToken().then(() => {
      if (state.currentToken) connect();
    });
  } else {
    state.reconnectAttempt = 0;
    connect();
  }
}

/* ── Reconnect ── */
function scheduleReconnect(): void {
  if (state.reconnectAttempt >= MAX_RECONNECT) {
    log('Max reconnect attempts (' + MAX_RECONNECT + ') reached. Click Connect to retry.', 'error');
    setStatus('disconnected');
    state.reconnectAttempt = 0;
    return;
  }
  const delay = RECONNECT_DELAYS[Math.min(state.reconnectAttempt, RECONNECT_DELAYS.length - 1)];
  state.reconnectAttempt++;
  log('Reconnecting in ' + (delay / 1000) + 's (attempt ' + state.reconnectAttempt + '/' + MAX_RECONNECT + ')');
  setStatus('reconnecting');
  state.reconnectTimer = setTimeout(connect, delay);
}
