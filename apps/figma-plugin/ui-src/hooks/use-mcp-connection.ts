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

interface McpState {
  status: ConnectionStatus;
  cmdTotal: number;
  errTotal: number;
  logEntries: LogEntry[];
  editorInfo: EditorInfo | null;
  connectedAt: number | null;
  uptime: string;
  isCopied: boolean;
}

type McpAction =
  | { type: 'SET_STATUS'; payload: ConnectionStatus }
  | { type: 'ADD_LOG'; payload: LogEntry }
  | { type: 'CLEAR_LOG' }
  | { type: 'SET_EDITOR_INFO'; payload: EditorInfo }
  | { type: 'SET_CONNECTED_AT'; payload: number | null }
  | { type: 'SET_UPTIME'; payload: string }
  | { type: 'INC_CMD' }
  | { type: 'INC_ERR' }
  | { type: 'SET_COPIED'; payload: boolean };

const initialState: McpState = {
  status: 'disconnected',
  cmdTotal: 0,
  errTotal: 0,
  logEntries: [],
  editorInfo: null,
  connectedAt: null,
  uptime: '–',
  isCopied: false,
};

let logIdCounter = 0;

function reducer(state: McpState, action: McpAction): McpState {
  switch (action.type) {
    case 'SET_STATUS':
      return { ...state, status: action.payload };
    case 'ADD_LOG': {
      const entries = [...state.logEntries, action.payload];
      if (entries.length > MAX_LOG) return { ...state, logEntries: entries.slice(-MAX_LOG) };
      return { ...state, logEntries: entries };
    }
    case 'CLEAR_LOG':
      return { ...state, logEntries: [] };
    case 'SET_EDITOR_INFO':
      return { ...state, editorInfo: action.payload };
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

/* ── Helpers ── */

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

interface UseMcpConnectionOptions {
  token: string | null;
  baseUrl: string;
  currentEnv: string;
}

export interface UseMcpConnectionReturn {
  mcpState: McpState;
  log: (msg: string, cls?: string) => void;
  clearLog: () => void;
  connect: () => void;
  disconnect: () => void;
  toggleConnection: () => void;
  copyConfig: () => Promise<void>;
  mcpUrl: string;
  dispatch: React.Dispatch<McpAction>;
}

export function useMcpConnection({
  token,
  baseUrl,
  currentEnv,
}: UseMcpConnectionOptions): UseMcpConnectionReturn {
  const [mcpState, dispatch] = useReducer(reducer, initialState);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const uptimeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cmdTimersRef = useRef<Record<string, number>>({});
  const userDisconnectedRef = useRef(false);

  // Refs for latest values inside callbacks
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const currentEnvRef = useRef(currentEnv);
  currentEnvRef.current = currentEnv;
  const mcpStateRef = useRef(mcpState);
  mcpStateRef.current = mcpState;

  // Mutable function refs to break circular dependencies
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

  /* ── WS Connect ── */
  const connect = useCallback(() => {
    // Close any existing connection first
    if (wsRef.current) {
      const existing = wsRef.current;
      wsRef.current = null;
      existing.onopen = null;
      existing.onmessage = null;
      existing.onclose = null;
      existing.onerror = null;
      if (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING) {
        existing.close();
      }
    }

    const currentToken = tokenRef.current;
    const envCfg = ENV_CONFIG[currentEnvRef.current];

    if (!currentToken) {
      log('No token available — click Connect after token is ready', 'error');
      return;
    }

    userDisconnectedRef.current = false;

    // Build WS URL
    const wsBase = baseUrlRef.current.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
    const url = envCfg?.wsUrl || `${wsBase}/ws/${currentToken}`;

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
      try { msg = JSON.parse(event.data as string); } catch {
        log(`Parse error: ${String(event.data).slice(0, 80)}`, 'error');
        return;
      }

      if (msg.type === 'COMMAND') {
        dispatch({ type: 'INC_CMD' });
        const cmdId = String(msg.id || '').slice(0, 8);
        log(`━━━ COMMAND #${mcpStateRef.current.cmdTotal + 1} ━━━`, 'separator');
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
      if (wsRef.current !== newWs && wsRef.current !== null) return;
      log('Disconnected');
      dispatch({ type: 'SET_STATUS', payload: 'disconnected' });
      wsRef.current = null;
      stopUptime();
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
    reconnectAttemptRef.current = 0;
    connectRef.current();
  }, [disconnect]);

  /* ── Reconnect ── */
  const scheduleReconnect = useCallback(() => {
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

  scheduleReconnectRef.current = scheduleReconnect;

  /* ── Message bridge (Figma/MasterGo sandbox ↔ WebSocket) ── */
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      // Compatible with both Figma (pluginMessage wrapper) and MasterGo (direct data)
      const msg = event.data?.pluginMessage ?? event.data;
      if (!msg || !msg.type) return;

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

  /* ── Auto-connect when token + baseUrl are ready, reconnect on baseUrl change ── */
  const prevBaseUrlRef = useRef(baseUrl);
  const initialConnectDoneRef = useRef(false);

  useEffect(() => {
    if (!token) return;

    const baseUrlChanged = prevBaseUrlRef.current !== baseUrl;
    prevBaseUrlRef.current = baseUrl;

    if (baseUrlChanged) {
      // baseUrl changed → disconnect and reconnect
      if (wsRef.current) {
        const ws = wsRef.current;
        wsRef.current = null;
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
        stopUptime();
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      reconnectAttemptRef.current = 0;
      userDisconnectedRef.current = false;
      log(`Base URL changed, reconnecting…`, 'info');
      connectRef.current();
      return;
    }

    // Initial auto-connect (only once when token first becomes available)
    if (!initialConnectDoneRef.current) {
      initialConnectDoneRef.current = true;
      userDisconnectedRef.current = false;
      connectRef.current();
    }
  }, [token, baseUrl, log, stopUptime]);

  /* ── Copy config ── */
  const copyConfig = useCallback(async () => {
    const currentToken = tokenRef.current;

    const mcpEndpoint = currentToken
      ? `${baseUrlRef.current}/mcp/${currentToken}`
      : `${baseUrlRef.current}/mcp/<token>`;
    const configObj = {
      mcpServers: { 'design-pilot': { url: mcpEndpoint } },
    };
    const text = JSON.stringify(configObj, null, 2)
      .replace(/^\{[\n\r]*/, '')
      .replace(/[\n\r]*\}$/, '')
      .replace(/^  /gm, '');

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
    } catch {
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

  /* ── Computed ── */
  const mcpUrl = token
    ? `${baseUrl}/mcp/${token}`
    : `${baseUrl}/mcp/<token>`;

  return {
    mcpState,
    log,
    clearLog,
    connect,
    disconnect,
    toggleConnection,
    copyConfig,
    mcpUrl,
    dispatch,
  };
}
