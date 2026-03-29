import { useCallback, useEffect, useRef, useState } from 'react';
import { ENV_CONFIG } from '../config';

/* ── Types ── */

export interface UseTokenManagerReturn {
  token: string | null;
  fetchingToken: boolean;
  fetchToken: (baseUrl: string, currentEnv: string) => Promise<string | null>;
}

/* ── Helper ── */

const PLATFORM = 'figma';

/* ── Hook ── */

/**
 * Token management Hook.
 *
 * Encapsulates the three-step fetchToken strategy:
 *   1. Validate localStorage token with server
 *   2. Lookup by userId if localStorage cleared
 *   3. Generate brand-new token for new users
 *
 * Also handles userId retrieval from Figma/MasterGo sandbox with retry.
 */
export function useTokenManager(
  log: (msg: string, cls?: string) => void,
): UseTokenManagerReturn {
  const [token, setToken] = useState<string | null>(null);
  const [fetchingToken, setFetchingToken] = useState(false);
  const fetchingRef = useRef(false);
  const userIdRef = useRef<string | null>(null);
  const userIdResolversRef = useRef<Array<(id: string) => void>>([]);

  /* ── Listen for proactive user-id push from sandbox (MasterGo) ── */
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      // Compatible with both Figma (pluginMessage wrapper) and MasterGo (direct data)
      const msg = event.data?.pluginMessage ?? event.data;
      if (msg?.type === 'user-id' && msg.data?.userId) {
        const userId = String(msg.data.userId);
        userIdRef.current = userId;
        // Resolve any pending requestUserId promises
        for (const resolve of userIdResolversRef.current) {
          resolve(userId);
        }
        userIdResolversRef.current = [];
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  /* ── Get userId from plugin sandbox ── */

  const requestUserId = useCallback((timeoutMs: number): Promise<string | null> => {
    // If already available (e.g. from proactive push), return immediately
    if (userIdRef.current) return Promise.resolve(userIdRef.current);

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        // Remove from pending resolvers
        userIdResolversRef.current = userIdResolversRef.current.filter((r) => r !== wrappedResolve);
        window.removeEventListener('message', handler);
        resolve(null);
      }, timeoutMs);

      const wrappedResolve = (id: string) => {
        clearTimeout(timeout);
        window.removeEventListener('message', handler);
        resolve(id);
      };

      // Register for proactive push resolution
      userIdResolversRef.current.push(wrappedResolve);

      const handler = (event: MessageEvent) => {
        // Compatible with both Figma (pluginMessage wrapper) and MasterGo (direct data)
        const msg = event.data?.pluginMessage ?? event.data;
        if (msg?.type === 'user-id' && msg.data?.userId) {
          clearTimeout(timeout);
          window.removeEventListener('message', handler);
          userIdResolversRef.current = userIdResolversRef.current.filter((r) => r !== wrappedResolve);
          const userId = String(msg.data.userId);
          userIdRef.current = userId;
          resolve(userId);
        }
      };
      window.addEventListener('message', handler);
      parent.postMessage({ pluginMessage: { type: 'get-user-id' } }, '*');
    });
  }, []);

  const getUserId = useCallback(async (): Promise<string | null> => {
    if (userIdRef.current) return userIdRef.current;
    const attempts = [2000, 3000, 5000];
    for (const timeout of attempts) {
      const userId = await requestUserId(timeout);
      if (userId) {
        userIdRef.current = userId;
        return userId;
      }
    }
    return null;
  }, [requestUserId]);

  /* ── Fetch Token (three-step strategy) ── */

  const fetchToken = useCallback(async (baseUrl: string, currentEnv: string): Promise<string | null> => {
    if (fetchingRef.current) return null;
    fetchingRef.current = true;
    setFetchingToken(true);

    const tokenKey = `vibe-design-token-${currentEnv}`;
    const userId = await getUserId();

    let savedToken: string | null = null;
    try { savedToken = localStorage.getItem(tokenKey); } catch { /* ignore */ }

    // Discard legacy tokens with old prefix (fp_) — they are no longer valid
    if (savedToken && !savedToken.startsWith('figma_')) {
      log('Discarding legacy token (old format)', 'info');
      try { localStorage.removeItem(tokenKey); } catch { /* ignore */ }
      savedToken = null;
    }

    // Step 1: Try to restore from localStorage — validate with server
    if (savedToken) {
      try {
        const resp = await fetch(`${baseUrl}/api/token/${savedToken}`);
        if (resp.ok) {
          setToken(savedToken);
          log(`Token restored: ${savedToken.substring(0, 14)}…`, 'success');
          fetchingRef.current = false;
          setFetchingToken(false);
          return savedToken;
        }
      } catch { /* fallthrough */ }

      // Step 1b: localStorage token exists but server lost it — re-register
      try {
        const resp = await fetch(`${baseUrl}/api/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: savedToken }),
        });
        if (resp.ok) {
          const data = await resp.json();
          setToken(data.token);
          log(`Token re-registered: ${data.token.substring(0, 14)}…`, 'success');
          fetchingRef.current = false;
          setFetchingToken(false);
          return data.token;
        }
      } catch { /* fallthrough */ }
    }

    // Step 2: localStorage cleared — look up by userId on server
    if (userId) {
      try {
        const resp = await fetch(
          `${baseUrl}/api/token/lookup?platform=${PLATFORM}&userId=${userId}`,
        );
        if (resp.ok) {
          const data = await resp.json();
          setToken(data.token);
          try { localStorage.setItem(tokenKey, data.token); } catch { /* ignore */ }
          log(`Token recovered by userId: ${data.token.substring(0, 14)}…`, 'success');
          fetchingRef.current = false;
          setFetchingToken(false);
          return data.token;
        }
      } catch { /* fallthrough */ }
    }

    // Step 3: No token anywhere — generate a brand-new one
    if (userId) {
      try {
        const resp = await fetch(`${baseUrl}/api/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ platform: PLATFORM, userId }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        setToken(data.token);
        try { localStorage.setItem(tokenKey, data.token); } catch { /* ignore */ }
        log(`Token generated: ${data.token.substring(0, 14)}…`, 'success');
        fetchingRef.current = false;
        setFetchingToken(false);
        return data.token;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        log(`Failed to generate token: ${errMsg}`, 'error');
      }
    } else {
      log('Cannot get userId from plugin sandbox — token generation skipped', 'error');
    }

    fetchingRef.current = false;
    setFetchingToken(false);
    return null;
  }, [getUserId, log]);

  return { token, fetchingToken, fetchToken };
}

/**
 * Resolve the baseUrl to use for token fetching.
 *
 * For local mode, Figma iframe blocks fetch() to localhost (CSP),
 * so we use the production server to fetch the token.
 */
export function resolveTokenFetchUrl(currentEnv: string, cloudBaseUrl: string): string {
  const envCfg = ENV_CONFIG[currentEnv];
  if (envCfg && envCfg.mode === 'local') {
    return ENV_CONFIG.production.baseUrl;
  }
  return cloudBaseUrl;
}
