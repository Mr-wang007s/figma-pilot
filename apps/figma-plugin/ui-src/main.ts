import './styles/index.css';
import { ENV_CONFIG } from './config.js';
import { state } from './state.js';
import { log, clearLog, renderMcpConfig, copyConfig, updateEnvTabUI } from './ui-renderer.js';
import { fetchToken } from './token-manager.js';
import { connect, disconnect, toggleConnection } from './ws-manager.js';
import { setupMessageBridge } from './message-bridge.js';

/* ── Environment management ── */
function detectDevMode(): void {
  try {
    fetch('http://localhost:3000/health', { method: 'HEAD', mode: 'no-cors' }).then(() => {
      enableDevMode();
    }).catch(() => {
      enableDevMode();
    });
  } catch (_e) {
    // Synchronous throw = Figma blocked the request entirely → production mode
  }

  // @ts-expect-error Figma plugin __html__ variable
  if (typeof __html__ !== 'undefined') {
    enableDevMode();
  }
}

function enableDevMode(): void {
  if (state.isDevMode) return;
  state.isDevMode = true;
  const selector = document.getElementById('envSelector');
  if (selector) selector.style.display = 'flex';

  try {
    const savedEnv = localStorage.getItem('vibe-design-env');
    if (savedEnv && ENV_CONFIG[savedEnv]) {
      applyEnvConfig(savedEnv);
    }
  } catch (_e) { /* ignore */ }

  log('Dev mode enabled — environment selector active', 'success');

  if (state.initComplete) {
    const config = ENV_CONFIG[state.currentEnv];
    if (config.mode === 'cloud') {
      fetchToken().then(() => {
        if (state.currentToken) connect();
      });
    } else {
      connect();
    }
  }
}

function applyEnvConfig(env: string): void {
  if (!ENV_CONFIG[env]) return;

  state.currentEnv = env;
  const config = ENV_CONFIG[env];
  state.cloudBaseUrl = config.baseUrl;

  // Only restore token for cloud mode
  state.currentToken = null;
  if (config.mode === 'cloud') {
    try {
      const savedToken = localStorage.getItem('vibe-design-token-' + env);
      if (savedToken) state.currentToken = savedToken;
    } catch (_e) { /* ignore */ }
  }

  updateEnvTabUI(env);

  try { localStorage.setItem('vibe-design-env', env); } catch (_e) { /* ignore */ }

  renderMcpConfig();
}

function switchEnv(env: string, silent?: boolean): void {
  if (!ENV_CONFIG[env] || env === state.currentEnv) return;
  const wasConnected = state.ws && state.ws.readyState === WebSocket.OPEN;

  if (wasConnected) disconnect();

  applyEnvConfig(env);

  if (!silent) {
    log('Switched to ' + ENV_CONFIG[env].label + ' environment', 'success');
  }

  const config = ENV_CONFIG[env];
  if (config.mode === 'cloud') {
    fetchToken().then(() => {
      if (state.currentToken) connect();
    });
  } else {
    connect();
  }
}

/* ── Bind DOM events ── */
function bindEvents(): void {
  document.getElementById('connectBtn')?.addEventListener('click', toggleConnection);
  document.getElementById('copyBtn')?.addEventListener('click', copyConfig);
  document.getElementById('clearBtn')?.addEventListener('click', clearLog);

  document.querySelectorAll('.env-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const env = tab.getAttribute('data-env');
      if (env) switchEnv(env);
    });
  });
}

/* ── Init ── */
async function init(): Promise<void> {
  bindEvents();
  setupMessageBridge();
  detectDevMode();
  renderMcpConfig();

  const config = ENV_CONFIG[state.currentEnv];
  if (config.mode === 'cloud') {
    await fetchToken();
    if (state.currentToken) connect();
  } else {
    connect();
  }

  state.initComplete = true;
}

init();
