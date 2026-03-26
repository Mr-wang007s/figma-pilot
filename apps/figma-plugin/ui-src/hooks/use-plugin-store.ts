import { useReducer, useCallback, useRef, useEffect } from 'react';
import { ENV_CONFIG, MAX_LOG, MAX_RECONNECT, RECONNECT_DELAYS } from '../config';


/* ── Types ── */
export type ConnectionStatus = 'connected' | 'disconnected' | 'reconnecting';

export interface LogEntry {
  id: number;
  message: string;
  cls: string;
  timestamp: string;
}

export interface EditorInfo {
  editorType: string;
  fileName: string;
  currentPage: string;
}

interface PluginState {
  status: ConnectionStatus;
  currentEnv: string;
  isDevMode: boolean;
  cmdTotal: number;
  errTotal: number;
  logEntries: LogEntry[];
  editorInfo: EditorInfo | null;
  currentToken: string | null;
  cloudBaseUrl: string;
  connectedAt: number | null;
  uptime: string;
  isCopied: boolean;
}

type Action =
  | { type: 'SET_STATUS'; payload: ConnectionStatus }
  | { type: 'SET_ENV'; payload: string }
  | { type: 'ADD_LOG'; payload: LogEntry }
  | { type: 'CLEAR_LOG' }
  | { type: 'SET_EDITOR_INFO'; payload: EditorInfo }
  | { type: 'SET_TOKEN'; payload: string | null }
  | { type: 'SET_CLOUD_URL'; payload: string }
  | { type: 'SET_CONNECTED_AT'; payload: number | null }
  | { type: 'SET_UPTIME'; payload: string }
  | { type: 'INC_CMD' }
  | { type: 'INC_ERR' }
  | { type: 'SET_COPIED'; payload: boolean };

const initialState: PluginState = {
  status: 'disconnected',
  currentEnv: 'production',
  isDevMode: __DEV_MODE__,
  cmdTotal: 0,
  errTotal: 0,
  logEntries: [],
  editorInfo: null,
  currentToken: null,
  cloudBaseUrl: ENV_CONFIG.production.baseUrl,
  connectedAt: null,
  uptime: '–',
  isCopied: false,
};

let logIdCounter = 0;

function reducer(state: PluginState, action: Action): PluginState {
  switch (action.type) {
    case 'SET_STATUS':
      return { ...state, status: action.payload };
    case 'SET_ENV':
      return { ...state, currentEnv: action.payload };
    case 'ADD_LOG': {
      const entries = [...state.logEntries, action.payload];
      if (entries.length > MAX_LOG) return { ...state, logEntries: entries.slice(-MAX_LOG) };
      return { ...state, logEntries: entries };
    }
    case 'CLEAR_LOG':
      return { ...state, logEntries: [] };
    case 'SET_EDITOR_INFO':
      return { ...state, editorInfo: action.payload };
    case 'SET_TOKEN':
      return { ...state, currentToken: action.payload };
    case 'SET_CLOUD_URL':
      return { ...state, cloudBaseUrl: action.payload };
    case 'SET_CONNECTED_AT':
      return { ...state, connectedAt: action.payload };
    case 'SET_UPTIME':
      return { ...state, uptime: action.payload };
    case 'INC_CMD':
      return { ...state, cmdTotal: state.cmdTotal + 1 };
    case 'INC_ERR':
      return { ...state, errTotal: state.errTotal + 1 };
    case 'SET_COPIED':
      return { ...state, isCopied: action.payload };
    default:
      return state;
  }
}

/* ── Helper ── */
function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function formatTime(): string {
  return new Date().toLocaleTimeString('en', {
    hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

/* ── Hook ── */
export function usePluginStore() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const uptimeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cmdTimersRef = useRef<Record<string, number>>({});
  const fetchingTokenRef = useRef(false);
  const initCompleteRef = useRef(false);
  // Track whether user explicitly disconnected to prevent auto-reconnect
  const userDisconnectedRef = useRef(false);

  // Use ref to always access latest state inside callbacks
  const stateRef = useRef(state);
  stateRef.current = state;

  // Mutable function refs to break circular useCallback dependencies
  const connectRef = useRef<() => void>(() => {});
  const scheduleReconnectRef = useRef<() => void>(() => {});

  /* ── Log ── */
  const log = useCallback((msg: string, cls = '') => {
    dispatch({
      type: 'ADD_LOG',
      payload: { id: ++logIdCounter, message: msg, cls, timestamp: formatTime() },
    });
  }, []);

  const clearLog = useCallback(() => {
    dispatch({ type: 'CLEAR_LOG' });
  }, []);

  /* ── Uptime ── */
  const startUptime = useCallback(() => {
    const now = Date.now();
    dispatch({ type: 'SET_CONNECTED_AT', payload: now });
    if (uptimeTimerRef.current) clearInterval(uptimeTimerRef.current);
    uptimeTimerRef.current = setInterval(() => {
      const sec = Math.floor((Date.now() - now) / 1000);
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      dispatch({ type: 'SET_UPTIME', payload: m > 0 ? `${m}m ${s}s` : `${s}s` });
    }, 1000);
  }, []);

  const stopUptime = useCallback(() => {
    if (uptimeTimerRef.current) clearInterval(uptimeTimerRef.current);
    uptimeTimerRef.current = null;
    dispatch({ type: 'SET_CONNECTED_AT', payload: null });
    dispatch({ type: 'SET_UPTIME', payload: '–' });
  }, []);

  /* ── Get userId from Figma sandbox ── */
  const userIdRef = useRef<string | null>(null);

  /** Single attempt to request userId from Figma sandbox with timeout. */
  const requestUserId = useCallback((timeoutMs: number): Promise<string | null> => {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        window.removeEventListener('message', handler);
        resolve(null);
      }, timeoutMs);
      const handler = (event: MessageEvent) => {
        const msg = event.data?.pluginMessage;
        if (msg?.type === 'user-id' && msg.data) {
          clearTimeout(timeout);
          window.removeEventListener('message', handler);
          resolve(msg.data.userId ?? null);
        }
      };
      window.addEventListener('message', handler);
      parent.postMessage({ pluginMessage: { type: 'get-user-id' } }, '*');
    });
  }, []);

  /** Get userId with automatic retry (up to 3 attempts). */
  const getUserId = useCallback(async (): Promise<string | null> => {
    if (userIdRef.current) return userIdRef.current;

    const attempts = [2000, 3000, 5000]; // timeout per attempt
    for (const timeout of attempts) {
      const userId = await requestUserId(timeout);
      if (userId) {
        userIdRef.current = userId;
        return userId;
      }
    }
    return null;
  }, [requestUserId]);

  /* ── Token ── */
  const PLATFORM = 'figma';

  const fetchToken = useCallback(async () => {
    if (fetchingTokenRef.current) return;
    fetchingTokenRef.current = true;

    const s = stateRef.current;
    const tokenKey = `vibe-design-token-${s.currentEnv}`;
    const userId = await getUserId();

    let savedToken: string | null = null;
    try { savedToken = localStorage.getItem(tokenKey); } catch (_e) { /* ignore */ }

    // Discard legacy tokens with old prefix (fp_) — they are no longer valid
    if (savedToken && !savedToken.startsWith('figma_')) {
      log('Discarding legacy token (old format)', 'info');
      try { localStorage.removeItem(tokenKey); } catch (_e) { /* ignore */ }
      savedToken = null;
    }

    // Step 1: Try to restore from localStorage — validate with server
    if (savedToken) {
      try {
        const resp = await fetch(`${s.cloudBaseUrl}/api/token/${savedToken}`);
        if (resp.ok) {
          dispatch({ type: 'SET_TOKEN', payload: savedToken });
          log(`Token restored: ${savedToken.substring(0, 14)}…`, 'success');
          fetchingTokenRef.current = false;
          return;
        }
      } catch (_e) { /* fallthrough */ }

      // Step 1b: localStorage token exists but server lost it — re-register
      try {
        const resp = await fetch(`${s.cloudBaseUrl}/api/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: savedToken }),
        });
        if (resp.ok) {
          const data = await resp.json();
          dispatch({ type: 'SET_TOKEN', payload: data.token });
          log(`Token re-registered: ${data.token.substring(0, 14)}…`, 'success');
          fetchingTokenRef.current = false;
          return;
        }
      } catch (_e) { /* fallthrough */ }
    }

    // Step 2: localStorage cleared — look up by userId on server
    if (userId) {
      try {
        const resp = await fetch(
          `${s.cloudBaseUrl}/api/token/lookup?platform=${PLATFORM}&userId=${userId}`,
        );
        if (resp.ok) {
          const data = await resp.json();
          dispatch({ type: 'SET_TOKEN', payload: data.token });
          try { localStorage.setItem(tokenKey, data.token); } catch (_e) { /* ignore */ }
          log(`Token recovered by userId: ${data.token.substring(0, 14)}…`, 'success');
          fetchingTokenRef.current = false;
          return;
        }
      } catch (_e) { /* fallthrough */ }
    }

    // Step 3: No token anywhere — generate a brand-new one
    if (userId) {
      try {
        const resp = await fetch(`${s.cloudBaseUrl}/api/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ platform: PLATFORM, userId }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        dispatch({ type: 'SET_TOKEN', payload: data.token });
        try { localStorage.setItem(tokenKey, data.token); } catch (_e) { /* ignore */ }
        log(`Token generated: ${data.token.substring(0, 14)}…`, 'success');
        fetchingTokenRef.current = false;
        return;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        log(`Failed to generate token: ${errMsg}`, 'error');
        dispatch({ type: 'INC_ERR' });
      }
    } else {
      log('Cannot get userId from Figma — token generation skipped', 'error');
      dispatch({ type: 'INC_ERR' });
    }

    fetchingTokenRef.current = false;
  }, [log, getUserId]);

  /* ── WS Connect ── */
  const connect = useCallback(() => {
    // Close any existing connection first to prevent duplicates
    if (wsRef.current) {
      const existing = wsRef.current;
      wsRef.current = null;
      // Remove handlers to prevent onclose from triggering reconnect
      existing.onopen = null;
      existing.onmessage = null;
      existing.onclose = null;
      existing.onerror = null;
      if (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING) {
        existing.close();
      }
    }

    const s = stateRef.current;
    const envCfg = ENV_CONFIG[s.currentEnv];

    // Both local and cloud modes require a token
    if (!s.currentToken) {
      log('No token available — click Connect after token is ready', 'error');
      return;
    }

    userDisconnectedRef.current = false;

    // Build WS URL: derive from baseUrl + /ws/:token (unified for all modes)
    const wsBase = s.cloudBaseUrl.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
    const url = envCfg?.wsUrl || `${wsBase}/ws/${s.currentToken}`;

    log(`Connecting to ${url.replace(/figma_\w+/, 'figma_***')}…`);
    dispatch({ type: 'SET_STATUS', payload: 'reconnecting' });

    let newWs: WebSocket;
    try { newWs = new WebSocket(url); } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      log(`WebSocket creation failed: ${errMsg}`, 'error');
      dispatch({ type: 'SET_STATUS', payload: 'disconnected' });
      return;
    }

    wsRef.current = newWs;

    newWs.onopen = () => {
      // Guard: if this socket was already replaced, ignore
      if (wsRef.current !== newWs) return;
      log('Connected', 'success');
      dispatch({ type: 'SET_STATUS', payload: 'connected' });
      reconnectAttemptRef.current = 0;
      startUptime();

      parent.postMessage({ pluginMessage: { type: 'get-editor-info' } }, '*');
    };

    newWs.onmessage = (event) => {
      if (wsRef.current !== newWs) return;

      let msg: Record<string, unknown>;
      try { msg = JSON.parse(event.data as string); } catch (_e) {
        log(`Parse error: ${String(event.data).slice(0, 80)}`, 'error');
        return;
      }

      if (msg.type === 'COMMAND') {
        dispatch({ type: 'INC_CMD' });
        const cmdId = String(msg.id || '').slice(0, 8);
        log(`━━━ COMMAND #${stateRef.current.cmdTotal + 1} ━━━`, 'separator');
        log(`← ${msg.command}  [${cmdId}]`, 'cmd');

        const params = msg.params as Record<string, unknown> | undefined;
        if (params) {
          const summary = Object.keys(params).map((k) => {
            const v = params[k];
            const vs = typeof v === 'string'
              ? (v.length > 60 ? `${v.slice(0, 60)}…` : v)
              : JSON.stringify(v);
            return `${k}=${vs}`;
          }).join(', ');
          if (summary) log(`params: ${summary}`, 'detail');
        }

        cmdTimersRef.current[String(msg.id)] = Date.now();
        log('→ Forwarding to handler…', 'forward');
        parent.postMessage({ pluginMessage: { type: 'ws-message', data: msg } }, '*');
      } else if (msg.type === 'CHANNEL') {
        const data = msg.data as Record<string, unknown> | undefined;
        const success = data?.success;
        log(
          `Channel ${msg.action || ''}${success ? ' ✓' : success === false ? ' ✗' : ''}`,
          success === false ? 'error' : 'relay',
        );
      } else if (msg.type === 'HEARTBEAT') {
        newWs.send(JSON.stringify({
          id: uuid(), type: 'HEARTBEAT',
          channelId: msg.channelId || '', timestamp: Date.now(),
        }));
      }
    };

    newWs.onclose = () => {
      // Guard: only handle if this is still the active socket
      if (wsRef.current !== newWs && wsRef.current !== null) return;
      log('Disconnected');
      dispatch({ type: 'SET_STATUS', payload: 'disconnected' });
      wsRef.current = null;
      stopUptime();
      // Only auto-reconnect if user did not explicitly disconnect
      if (!userDisconnectedRef.current) {
        scheduleReconnectRef.current();
      }
    };

    newWs.onerror = () => {
      if (wsRef.current !== newWs) return;
      dispatch({ type: 'INC_ERR' });
      log('Connection error', 'error');
    };
  }, [log, startUptime, stopUptime]);

  // Keep connectRef in sync
  connectRef.current = connect;

  /* ── Disconnect ── */
  const disconnect = useCallback(() => {
    userDisconnectedRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    reconnectAttemptRef.current = 0;
    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      // Remove handlers to prevent onclose from triggering reconnect
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.close();
    }
    dispatch({ type: 'SET_STATUS', payload: 'disconnected' });
    stopUptime();
    log('Disconnected by user');
  }, [log, stopUptime]);

  /* ── Toggle ── */
  const toggleConnection = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      disconnect();
      return;
    }

    // Both local and cloud modes need a token before connecting
    if (!stateRef.current.currentToken) {
      fetchToken().then(() => {
        if (stateRef.current.currentToken) {
          reconnectAttemptRef.current = 0;
          connectRef.current();
        }
      });
    } else {
      reconnectAttemptRef.current = 0;
      connectRef.current();
    }
  }, [disconnect, fetchToken]);

  /* ── Reconnect ── */
  const scheduleReconnect = useCallback(() => {
    // Don't reconnect if user explicitly disconnected
    if (userDisconnectedRef.current) return;
    if (reconnectAttemptRef.current >= MAX_RECONNECT) {
      log(`Max reconnect attempts (${MAX_RECONNECT}) reached. Click Connect to retry.`, 'error');
      dispatch({ type: 'SET_STATUS', payload: 'disconnected' });
      reconnectAttemptRef.current = 0;
      return;
    }
    const delay = RECONNECT_DELAYS[Math.min(reconnectAttemptRef.current, RECONNECT_DELAYS.length - 1)];
    reconnectAttemptRef.current++;
    log(`Reconnecting in ${delay / 1000}s (attempt ${reconnectAttemptRef.current}/${MAX_RECONNECT})`);
    dispatch({ type: 'SET_STATUS', payload: 'reconnecting' });
    reconnectTimerRef.current = setTimeout(() => connectRef.current(), delay);
  }, [log]);

  // Keep scheduleReconnectRef in sync
  scheduleReconnectRef.current = scheduleReconnect;

  /* ── Copy config ── */
  const copyConfig = useCallback(async () => {
    const s = stateRef.current;

    const mcpEndpoint = s.currentToken
      ? `${s.cloudBaseUrl}/mcp/${s.currentToken}`
      : `${s.cloudBaseUrl}/mcp/<token>`;
    const configObj = {
      mcpServers: { 'design-pilot': { url: mcpEndpoint } },
    };
    const text = JSON.stringify(configObj, null, 2)
      .replace(/^\{[\n\r]*/, '')
      .replace(/[\n\r]*\}$/, '')
      .replace(/^  /gm, '');

    // Use a temporary textarea + execCommand('copy') which works
    // reliably inside Figma's sandboxed iframe (navigator.clipboard
    // is blocked by the iframe security policy).
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();

    try {
      document.execCommand('copy');
      dispatch({ type: 'SET_COPIED', payload: true });
      setTimeout(() => dispatch({ type: 'SET_COPIED', payload: false }), 2000);
    } catch (_e) {
      // Last resort: select the visible code block text
      const codeEl = document.getElementById('mcpCode');
      if (codeEl) {
        const range = document.createRange();
        range.selectNodeContents(codeEl);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    } finally {
      document.body.removeChild(textarea);
    }
  }, []);

  /* ── Env switch ── */
  const switchEnv = useCallback((env: string, silent?: boolean) => {
    if (!ENV_CONFIG[env] || env === stateRef.current.currentEnv) return;
    const wasConnected = wsRef.current && wsRef.current.readyState === WebSocket.OPEN;
    if (wasConnected) disconnect();

    const envCfg = ENV_CONFIG[env];
    const prevToken = stateRef.current.currentToken;

    dispatch({ type: 'SET_ENV', payload: env });
    dispatch({ type: 'SET_CLOUD_URL', payload: envCfg.baseUrl });
    stateRef.current = {
      ...stateRef.current,
      currentEnv: env,
      cloudBaseUrl: envCfg.baseUrl,
    };

    try { localStorage.setItem('vibe-design-env', env); } catch (_e) { /* ignore */ }
    if (!silent) log(`Switched to ${envCfg.label} environment`, 'success');

    if (envCfg.mode === 'local') {
      // Local mode: Figma iframe blocks fetch() to localhost (CSP),
      // so keep the current token and connect directly. The server's
      // WebSocket handler will auto-register valid HMAC tokens.
      if (prevToken) {
        dispatch({ type: 'SET_TOKEN', payload: prevToken });
        stateRef.current = { ...stateRef.current, currentToken: prevToken };
        connectRef.current();
      } else {
        log('No token — connect to Production first, then switch to Local', 'error');
      }
    } else {
      // Cloud mode: clear token, restore from localStorage, fetchToken + connect
      dispatch({ type: 'SET_TOKEN', payload: null });
      stateRef.current = { ...stateRef.current, currentToken: null };
      try {
        const savedToken = localStorage.getItem(`vibe-design-token-${env}`);
        if (savedToken && savedToken.startsWith('figma_')) {
          dispatch({ type: 'SET_TOKEN', payload: savedToken });
          stateRef.current = { ...stateRef.current, currentToken: savedToken };
        } else if (savedToken) {
          localStorage.removeItem(`vibe-design-token-${env}`);
        }
      } catch (_e) { /* ignore */ }
      fetchToken().then(() => {
        if (stateRef.current.currentToken) connectRef.current();
      });
    }
  }, [disconnect, fetchToken, log]);

  /* ── Custom URL (dev mode) ── */
  const setCustomUrl = useCallback((url: string) => {
    // Validate URL format
    if (!/^https?:\/\//i.test(url)) {
      log('Invalid URL — must start with http:// or https://', 'error');
      return;
    }

    // Normalise: strip trailing slash
    const normalised = url.replace(/\/+$/, '');

    // Check if this matches a known preset
    const matchedEnv = Object.entries(ENV_CONFIG).find(
      ([, cfg]) => cfg.baseUrl === normalised,
    );

    if (matchedEnv) {
      // Delegate to switchEnv for preset URLs
      switchEnv(matchedEnv[0]);
      try { localStorage.removeItem('vibe-design-custom-url'); } catch (_e) { /* ignore */ }
      return;
    }

    // Custom URL flow
    const wasConnected = wsRef.current && wsRef.current.readyState === WebSocket.OPEN;
    if (wasConnected) disconnect();

    dispatch({ type: 'SET_ENV', payload: 'custom' });
    dispatch({ type: 'SET_CLOUD_URL', payload: normalised });
    dispatch({ type: 'SET_TOKEN', payload: null });

    stateRef.current = {
      ...stateRef.current,
      currentEnv: 'custom',
      cloudBaseUrl: normalised,
      currentToken: null,
    };

    // Persist custom URL for recovery
    try {
      localStorage.setItem('vibe-design-custom-url', normalised);
      localStorage.setItem('vibe-design-env', 'custom');
    } catch (_e) { /* ignore */ }

    log(`Switched to custom URL: ${normalised}`, 'success');

    fetchToken().then(() => {
      if (stateRef.current.currentToken) connectRef.current();
    });
  }, [disconnect, fetchToken, log, switchEnv]);

  /* ── Message bridge ── */
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data?.pluginMessage;
      if (!msg) return;

      if (msg.type === 'ws-send' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        const respData = msg.data;
        const ok = respData.success;
        const reqId = (respData.requestId || '').slice(0, 8);

        let elapsed = '';
        if (cmdTimersRef.current[respData.requestId]) {
          const ms = Date.now() - cmdTimersRef.current[respData.requestId];
          elapsed = ` (${ms}ms)`;
          delete cmdTimersRef.current[respData.requestId];
        }

        if (!ok) dispatch({ type: 'INC_ERR' });

        if (ok && respData.data) {
          const data = respData.data;
          let summary = '';
          if (data.results && Array.isArray(data.results)) {
            summary = `${data.results.length} result(s)`;
          } else if (data.fileName || data.editorType) {
            summary = `editor=${data.editorType || '?'} file="${data.fileName || '?'}"`;
          } else {
            const keys = Object.keys(data);
            summary = keys.slice(0, 4).join(', ') + (keys.length > 4 ? `… +${keys.length - 4}` : '');
          }
          if (summary) log(`result: ${summary}`, 'detail');
        } else if (!ok && respData.error) {
          log(`error: [${respData.error.code || '?'}] ${respData.error.message || ''}`, 'error');
        }

        wsRef.current.send(JSON.stringify(respData));
        log(`→ RESP [${reqId}] ${ok ? '✓' : '✗'}${elapsed}`, ok ? 'success' : 'error');
        return;
      }

      if (msg.type === 'ws-send' && (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN)) {
        dispatch({ type: 'INC_ERR' });
        log('Cannot send: WebSocket not connected!', 'error');
        return;
      }

      if (msg.type === 'heartbeat-pong') return;

      if (msg.type === 'log') {
        const levelClass = msg.level === 'error' ? 'error' : msg.level === 'success' ? 'success' : 'forward';
        log(msg.message, levelClass);
        return;
      }

      if (msg.type === 'editor-info' && msg.data) {
        dispatch({
          type: 'SET_EDITOR_INFO',
          payload: {
            editorType: msg.data.editorType,
            fileName: msg.data.fileName,
            currentPage: msg.data.currentPage,
          },
        });
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [log]);

  /* ── Init ── */
  useEffect(() => {
    // Prevent double-init (React StrictMode or HMR)
    if (initCompleteRef.current) return;
    initCompleteRef.current = true;

    let cancelled = false;

    // Restore saved environment preference (dev mode only — production build always uses production env)
    if (__DEV_MODE__) {
      try {
        const savedEnv = localStorage.getItem('vibe-design-env');
        if (savedEnv === 'custom') {
          // Restore custom URL
          const customUrl = localStorage.getItem('vibe-design-custom-url');
          if (customUrl) {
            dispatch({ type: 'SET_ENV', payload: 'custom' });
            dispatch({ type: 'SET_CLOUD_URL', payload: customUrl });
            stateRef.current = {
              ...stateRef.current,
              currentEnv: 'custom',
              cloudBaseUrl: customUrl,
            };
          }
        } else if (savedEnv && ENV_CONFIG[savedEnv] && savedEnv !== stateRef.current.currentEnv) {
          const envCfg = ENV_CONFIG[savedEnv];
          dispatch({ type: 'SET_ENV', payload: savedEnv });
          dispatch({ type: 'SET_CLOUD_URL', payload: envCfg.baseUrl });
          stateRef.current = {
            ...stateRef.current,
            currentEnv: savedEnv,
            cloudBaseUrl: envCfg.baseUrl,
          };
        }
      } catch (_e) { /* ignore */ }
    }

    const initEnvCfg = ENV_CONFIG[stateRef.current.currentEnv];

    if (initEnvCfg && initEnvCfg.mode === 'local') {
      // Local init: fetch token from production first, then connect to local
      const savedLocalEnv = stateRef.current.currentEnv;
      const prodCfg = ENV_CONFIG.production;
      stateRef.current = { ...stateRef.current, currentEnv: 'production', cloudBaseUrl: prodCfg.baseUrl };
      fetchToken().then(() => {
        if (cancelled || !stateRef.current.currentToken) return;
        // Restore local env with the production token
        const localCfg = ENV_CONFIG[savedLocalEnv];
        dispatch({ type: 'SET_ENV', payload: savedLocalEnv });
        dispatch({ type: 'SET_CLOUD_URL', payload: localCfg.baseUrl });
        stateRef.current = { ...stateRef.current, currentEnv: savedLocalEnv, cloudBaseUrl: localCfg.baseUrl };
        connectRef.current();
      });
    } else {
      // Cloud / custom: normal flow
      fetchToken().then(() => {
        if (!cancelled && stateRef.current.currentToken) connectRef.current();
      });
    }

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Computed: MCP config ── */
  const envCfg = ENV_CONFIG[state.currentEnv];
  const isLocalMode = envCfg ? envCfg.mode === 'local' : false;
  const mcpUrl = state.currentToken
    ? `${state.cloudBaseUrl}/mcp/${state.currentToken}`
    : `${state.cloudBaseUrl}/mcp/<token>`;

  return {
    state,
    mcpUrl,
    isLocalMode,
    log,
    clearLog,
    toggleConnection,
    copyConfig,
    switchEnv,
    setCustomUrl,
    dispatch,
  };
}
