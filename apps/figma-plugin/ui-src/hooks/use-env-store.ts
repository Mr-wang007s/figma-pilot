import { useReducer, useCallback, useRef, useEffect } from 'react';
import { ENV_CONFIG } from '../config';

/* ── Types ── */

export interface EnvState {
  currentEnv: string;
  cloudBaseUrl: string;
  isDevMode: boolean;
}

type EnvAction =
  | { type: 'SET_ENV'; payload: string }
  | { type: 'SET_CLOUD_URL'; payload: string };

const initialState: EnvState = {
  currentEnv: 'production',
  cloudBaseUrl: ENV_CONFIG.production.baseUrl,
  isDevMode: __DEV_MODE__,
};

function reducer(state: EnvState, action: EnvAction): EnvState {
  switch (action.type) {
    case 'SET_ENV':
      return { ...state, currentEnv: action.payload };
    case 'SET_CLOUD_URL':
      return { ...state, cloudBaseUrl: action.payload };
    default:
      return state;
  }
}

/* ── Hook ── */

export interface UseEnvStoreReturn {
  envState: EnvState;
  switchEnv: (env: string) => void;
  setCustomUrl: (url: string) => void;
}

export function useEnvStore(): UseEnvStoreReturn {
  const [envState, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(envState);
  stateRef.current = envState;
  const initCompleteRef = useRef(false);

  /* ── Switch to a known preset env ── */
  const switchEnv = useCallback((env: string) => {
    if (!ENV_CONFIG[env] || env === stateRef.current.currentEnv) return;

    const envCfg = ENV_CONFIG[env];
    dispatch({ type: 'SET_ENV', payload: env });
    dispatch({ type: 'SET_CLOUD_URL', payload: envCfg.baseUrl });

    try { localStorage.setItem('vibe-design-env', env); } catch { /* ignore */ }
    try { localStorage.removeItem('vibe-design-custom-url'); } catch { /* ignore */ }
  }, []);

  /* ── Set a custom URL (dev mode) ── */
  const setCustomUrl = useCallback((url: string) => {
    // Validate URL format
    if (!/^https?:\/\//i.test(url)) return;

    // Normalise: strip trailing slash
    const normalised = url.replace(/\/+$/, '');

    // Check if this matches a known preset
    const matchedEnv = Object.entries(ENV_CONFIG).find(
      ([, cfg]) => cfg.baseUrl === normalised,
    );

    if (matchedEnv) {
      switchEnv(matchedEnv[0]);
      return;
    }

    // Custom URL flow
    dispatch({ type: 'SET_ENV', payload: 'custom' });
    dispatch({ type: 'SET_CLOUD_URL', payload: normalised });

    try {
      localStorage.setItem('vibe-design-custom-url', normalised);
      localStorage.setItem('vibe-design-env', 'custom');
    } catch { /* ignore */ }
  }, [switchEnv]);

  /* ── Init: restore saved env from localStorage ── */
  useEffect(() => {
    if (initCompleteRef.current) return;
    initCompleteRef.current = true;

    if (!__DEV_MODE__) return;

    try {
      const savedEnv = localStorage.getItem('vibe-design-env');
      if (savedEnv === 'custom') {
        const customUrl = localStorage.getItem('vibe-design-custom-url');
        if (customUrl) {
          dispatch({ type: 'SET_ENV', payload: 'custom' });
          dispatch({ type: 'SET_CLOUD_URL', payload: customUrl });
        }
      } else if (savedEnv && ENV_CONFIG[savedEnv] && savedEnv !== stateRef.current.currentEnv) {
        const envCfg = ENV_CONFIG[savedEnv];
        dispatch({ type: 'SET_ENV', payload: savedEnv });
        dispatch({ type: 'SET_CLOUD_URL', payload: envCfg.baseUrl });
      }
    } catch { /* ignore */ }
  }, []);

  return { envState, switchEnv, setCustomUrl };
}
