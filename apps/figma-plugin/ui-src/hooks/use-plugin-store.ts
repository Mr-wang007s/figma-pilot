import { useEffect, useRef } from 'react';
import { useEnvStore } from './use-env-store';
import { useTokenManager, resolveTokenFetchUrl } from './use-token-manager';
import { useMcpConnection } from './use-mcp-connection';
import { ENV_CONFIG } from '../config';

// Re-export types from sub-modules for backward compatibility
export type { ConnectionStatus, LogEntry, EditorInfo } from './use-mcp-connection';
export type { EnvState } from './use-env-store';

/* ── Composed Plugin State (backward-compatible shape) ── */

export function usePluginStore() {
  const { envState, switchEnv: rawSwitchEnv, setCustomUrl: rawSetCustomUrl } = useEnvStore();
  const { token, fetchToken } = useTokenManager(log);

  // Use a temporary log before mcpConnection is ready
  const logRef = useRef<(msg: string, cls?: string) => void>(() => {});

  function log(msg: string, cls?: string) {
    logRef.current(msg, cls);
  }

  const {
    mcpState,
    log: mcpLog,
    clearLog,
    toggleConnection,
    copyConfig,
    mcpUrl,
  } = useMcpConnection({
    token,
    baseUrl: envState.cloudBaseUrl,
    currentEnv: envState.currentEnv,
  });

  // Wire up the log ref so token-manager logs go through mcp's log
  logRef.current = mcpLog;

  /* ── Initial token fetch ── */
  const initCompleteRef = useRef(false);

  useEffect(() => {
    if (initCompleteRef.current) return;
    initCompleteRef.current = true;

    const tokenFetchUrl = resolveTokenFetchUrl(envState.currentEnv, envState.cloudBaseUrl);
    fetchToken(tokenFetchUrl, envState.currentEnv);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Re-fetch token when env changes ── */
  const prevEnvRef = useRef(envState.currentEnv);

  useEffect(() => {
    if (prevEnvRef.current === envState.currentEnv) return;
    prevEnvRef.current = envState.currentEnv;

    const envCfg = ENV_CONFIG[envState.currentEnv];

    if (envCfg && envCfg.mode === 'local') {
      // Local mode: keep current token (Figma CSP blocks localhost fetch)
      if (token) {
        mcpLog(`Switched to ${envCfg.label} environment (keeping token)`, 'success');
      } else {
        mcpLog('No token — connect to Production first, then switch to Local', 'error');
      }
    } else {
      mcpLog(`Switched to ${envCfg?.label || envState.currentEnv} environment`, 'success');
      const tokenFetchUrl = resolveTokenFetchUrl(envState.currentEnv, envState.cloudBaseUrl);
      fetchToken(tokenFetchUrl, envState.currentEnv);
    }
  }, [envState.currentEnv, envState.cloudBaseUrl, token, fetchToken, mcpLog]);

  /* ── Wrap switchEnv / setCustomUrl with logging ── */
  const switchEnv = (env: string) => {
    rawSwitchEnv(env);
  };

  const setCustomUrl = (url: string) => {
    if (!/^https?:\/\//i.test(url)) {
      mcpLog('Invalid URL — must start with http:// or https://', 'error');
      return;
    }
    rawSetCustomUrl(url);
  };

  /* ── Backward-compatible state shape ── */
  const state = {
    status: mcpState.status,
    currentEnv: envState.currentEnv,
    isDevMode: envState.isDevMode,
    cmdTotal: mcpState.cmdTotal,
    errTotal: mcpState.errTotal,
    logEntries: mcpState.logEntries,
    editorInfo: mcpState.editorInfo,
    currentToken: token,
    cloudBaseUrl: envState.cloudBaseUrl,
    connectedAt: mcpState.connectedAt,
    uptime: mcpState.uptime,
    isCopied: mcpState.isCopied,
  };

  const envCfg = ENV_CONFIG[envState.currentEnv];
  const isLocalMode = envCfg ? envCfg.mode === 'local' : false;

  return {
    state,
    mcpUrl,
    isLocalMode,
    log: mcpLog,
    clearLog,
    toggleConnection,
    copyConfig,
    switchEnv,
    setCustomUrl,
  };
}
