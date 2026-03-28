import { state } from './state.js';
import { log, updateStats } from './ui-renderer.js';

/**
 * Bridge between code.ts (Figma/MasterGo sandbox) and WebSocket.
 * Handles messages from code.ts → WS relay and relay → code.ts.
 * 
 * Compatibility note:
 * - Figma: postMessage wraps data in { pluginMessage: ... }
 * - MasterGo: postMessage sends data directly
 */
export function setupMessageBridge(): void {
  window.onmessage = (event: MessageEvent) => {
    // Compatible with both Figma (pluginMessage wrapper) and MasterGo (direct data)
    const msg = event.data?.pluginMessage ?? event.data;
    if (!msg) return;

    if (msg.type === 'ws-send' && state.ws && state.ws.readyState === WebSocket.OPEN) {
      const respData = msg.data;
      const ok = respData.success;
      const reqId = (respData.requestId || '').slice(0, 8);

      let elapsed = '';
      if (state.cmdTimers[respData.requestId]) {
        const ms = Date.now() - state.cmdTimers[respData.requestId];
        elapsed = ' (' + ms + 'ms)';
        delete state.cmdTimers[respData.requestId];
      }

      if (!ok) { state.errTotal++; updateStats(); }

      if (ok && respData.data) {
        const data = respData.data;
        let summary = '';
        if (data.results && Array.isArray(data.results)) {
          summary = data.results.length + ' result(s)';
        } else if (data.fileName || data.editorType) {
          summary = 'editor=' + (data.editorType || '?') + ' file="' + (data.fileName || '?') + '"';
        } else {
          const keys = Object.keys(data);
          summary = keys.slice(0, 4).join(', ') + (keys.length > 4 ? '… +' + (keys.length - 4) : '');
        }
        if (summary) log('result: ' + summary, 'detail');
      } else if (!ok && respData.error) {
        log('error: [' + (respData.error.code || '?') + '] ' + (respData.error.message || ''), 'error');
      }

      state.ws.send(JSON.stringify(respData));
      log('→ RESP [' + reqId + '] ' + (ok ? '✓' : '✗') + elapsed, ok ? 'success' : 'error');
      return;
    }

    if (msg.type === 'ws-send' && (!state.ws || state.ws.readyState !== WebSocket.OPEN)) {
      state.errTotal++;
      updateStats();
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
      const d = msg.data;
      const infoEl = document.getElementById('editorInfo');
      if (infoEl) {
        infoEl.innerHTML = '🖊 <span>' + d.editorType + '</span> · ' + d.fileName + ' · ' + d.currentPage;
      }
      return;
    }
  };
}
