import { MAX_LOG } from './config.js';
import { state } from './state.js';

/* ── Helpers ── */
function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

/* ── Logging ── */
export function log(msg: string, cls?: string): void {
  const el = $('log');
  const empty = document.getElementById('logEmpty');
  if (empty) empty.remove();

  const entry = document.createElement('div');
  entry.className = 'log-entry' + (cls ? ' ' + cls : '');

  const ts = new Date().toLocaleTimeString('en', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  entry.innerHTML = '<span class="ts">' + ts + '</span>' + escapeHtml(msg);

  el.appendChild(entry);
  state.logTotal++;
  $('logCount').textContent = String(state.logTotal);

  while (el.children.length > MAX_LOG) el.removeChild(el.firstChild!);
  el.scrollTop = el.scrollHeight;
}

export function clearLog(): void {
  const el = $('log');
  el.innerHTML = '<div class="log-empty" id="logEmpty"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/></svg><span>No activity yet</span></div>';
  state.logTotal = 0;
  $('logCount').textContent = '0';
}

/* ── Status ── */
export function setStatus(status: 'connected' | 'disconnected' | 'reconnecting'): void {
  const chip = $('badge');
  const text = $('badgeText');
  const btn = $('connectBtn') as HTMLButtonElement;
  const glow = document.getElementById('ambientGlow');

  chip.className = 'status-chip ' + status;

  const labelMap: Record<string, string> = {
    connected: 'Online',
    disconnected: 'Offline',
    reconnecting: 'Reconnecting',
  };
  text.textContent = labelMap[status] || status;

  // Update ambient glow
  if (glow) {
    glow.className = 'ambient-glow ' + status;
  }

  // Update connect button
  const connectIcon = $('connectIcon');
  const connectLabel = $('connectLabel');

  if (status === 'connected') {
    connectLabel.textContent = 'Disconnect';
    btn.className = 'btn-connect disconnect';
    connectIcon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>';
  } else {
    connectLabel.textContent = 'Connect';
    btn.className = 'btn-connect connect';
    connectIcon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
  }
  btn.disabled = (status === 'reconnecting');
}

/* ── Uptime ── */
export function startUptime(): void {
  state.connectedAt = Date.now();
  state.uptimeTimer = setInterval(updateUptime, 1000);
  updateUptime();
}

export function stopUptime(): void {
  if (state.uptimeTimer) clearInterval(state.uptimeTimer);
  state.uptimeTimer = null;
  $('uptime').textContent = '–';
}

function updateUptime(): void {
  if (!state.connectedAt) return;
  const sec = Math.floor((Date.now() - state.connectedAt) / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  $('uptime').textContent = m > 0 ? m + 'm ' + s + 's' : s + 's';
}

export function updateStats(): void {
  $('cmdCount').textContent = String(state.cmdTotal);
  $('errCount').textContent = String(state.errTotal);
}

/* ── MCP Config display ── */
export function renderMcpConfig(): void {
  const codeEl = $('mcpCode');
  const { cloudBaseUrl, currentToken } = state;

  const mcpUrl = currentToken
    ? cloudBaseUrl + '/mcp/' + currentToken
    : cloudBaseUrl + '/mcp/<token>';

  let html = '<span class="json-key">"mcpServers"</span>: <span class="json-bracket">{</span>\n';
  html += '  <span class="json-key">"design-pilot"</span>: <span class="json-bracket">{</span>\n';
  html += '    <span class="json-key">"url"</span>: <span class="json-url">"' + escapeHtml(mcpUrl) + '"</span>\n';
  html += '  <span class="json-bracket">}</span>\n';
  html += '<span class="json-bracket">}</span>';
  codeEl.innerHTML = html;
}

function getConfigText(): string {
  const { cloudBaseUrl, currentToken } = state;
  const mcpUrl = currentToken
    ? cloudBaseUrl + '/mcp/' + currentToken
    : cloudBaseUrl + '/mcp/<token>';

  const configObj = {
    mcpServers: {
      'design-pilot': { url: mcpUrl },
    },
  };
  return JSON.stringify(configObj, null, 2)
    .replace(/^\{[\n\r]*/, '')
    .replace(/[\n\r]*\}$/, '')
    .replace(/^  /gm, '');
}

export async function copyConfig(): Promise<void> {
  const code = getConfigText();
  const btn = $('copyBtn');
  const iconEl = $('copyIcon');
  const labelEl = $('copyLabel');
  try {
    await navigator.clipboard.writeText(code);
    iconEl.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>';
    labelEl.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(() => {
      iconEl.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>';
      labelEl.textContent = 'Copy';
      btn.classList.remove('copied');
    }, 2000);
  } catch (_e) {
    const range = document.createRange();
    range.selectNodeContents($('mcpCode'));
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }
}

/* ── Environment tabs ── */
export function updateEnvTabUI(env: string): void {
  const tabs = document.querySelectorAll('.env-tab');
  tabs.forEach((tab) => {
    tab.classList.remove('active', 'dev-active');
    if (tab.getAttribute('data-env') === env) {
      tab.classList.add('active');
      if (env === 'development') tab.classList.add('dev-active');
    }
  });
}
