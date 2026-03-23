import { state } from './state.js';
import { log, renderMcpConfig, updateStats } from './ui-renderer.js';

const PLATFORM = 'figma';

/* ── Get userId from Figma sandbox ── */
let cachedUserId: string | null = null;

/** Single attempt to request userId from Figma sandbox with timeout. */
function requestUserId(timeoutMs: number): Promise<string | null> {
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
        cachedUserId = msg.data.userId ?? null;
        resolve(cachedUserId);
      }
    };
    window.addEventListener('message', handler);
    parent.postMessage({ pluginMessage: { type: 'get-user-id' } }, '*');
  });
}

/** Get userId with automatic retry (up to 3 attempts). */
async function getUserId(): Promise<string | null> {
  if (cachedUserId) return cachedUserId;

  const attempts = [2000, 3000, 5000]; // timeout per attempt
  for (const timeout of attempts) {
    const userId = await requestUserId(timeout);
    if (userId) return userId;
  }
  return null;
}

/* ── Token management ── */
export async function fetchToken(): Promise<void> {
  if (state.fetchingToken) return;
  state.fetchingToken = true;

  try {
    const tokenKey = 'vibe-design-token-' + state.currentEnv;
    const userId = await getUserId();

    let savedToken: string | null = null;
    try { savedToken = localStorage.getItem(tokenKey); } catch (_e) { /* ignore */ }

    // Discard legacy tokens with old prefix (fp_) — they are no longer valid
    if (savedToken && !savedToken.startsWith('figma_')) {
      log('Discarding legacy token (old format)');
      try { localStorage.removeItem(tokenKey); } catch (_e) { /* ignore */ }
      savedToken = null;
    }

    // Step 1: Try to restore from localStorage — validate with server
    if (savedToken) {
      try {
        const resp = await fetch(state.cloudBaseUrl + '/api/token/' + savedToken);
        if (resp.ok) {
          state.currentToken = savedToken;
          renderMcpConfig();
          log('Token restored: ' + state.currentToken.substring(0, 14) + '…', 'success');
          return;
        }
      } catch (_e) { /* fallthrough */ }

      // Step 1b: localStorage token exists but server lost it — re-register
      try {
        const resp = await fetch(state.cloudBaseUrl + '/api/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: savedToken }),
        });
        if (resp.ok) {
          const data = await resp.json();
          state.currentToken = data.token;
          renderMcpConfig();
          log('Token re-registered: ' + state.currentToken!.substring(0, 14) + '…', 'success');
          return;
        }
      } catch (_e) { /* fallthrough */ }
    }

    // Step 2: localStorage cleared — look up by userId on server
    if (userId) {
      try {
        const resp = await fetch(
          state.cloudBaseUrl + '/api/token/lookup?platform=' + PLATFORM + '&userId=' + userId,
        );
        if (resp.ok) {
          const data = await resp.json();
          state.currentToken = data.token;
          try { localStorage.setItem(tokenKey, state.currentToken!); } catch (_e) { /* ignore */ }
          renderMcpConfig();
          log('Token recovered by userId: ' + state.currentToken!.substring(0, 14) + '…', 'success');
          return;
        }
      } catch (_e) { /* fallthrough */ }
    }

    // Step 3: No token anywhere — generate a brand-new one
    if (userId) {
      const resp = await fetch(state.cloudBaseUrl + '/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: PLATFORM, userId }),
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      state.currentToken = data.token;
      try { localStorage.setItem(tokenKey, state.currentToken!); } catch (_e) { /* ignore */ }
      renderMcpConfig();
      log('Token generated: ' + state.currentToken!.substring(0, 14) + '…', 'success');
    } else {
      throw new Error('Cannot get userId from Figma');
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    log('Failed to fetch token: ' + errMsg, 'error');
    state.errTotal++;
    updateStats();
    renderMcpConfig();
  } finally {
    state.fetchingToken = false;
  }
}
