/**
 * Plugin API Tester — thin glue layer.
 *
 * Implements the Transport interface using postMessage (browser iframe env),
 * then delegates to @vibe-design/plugin-tests for all test logic.
 *
 * This file is the only browser-dependent part of the test infrastructure.
 */

import { runAllTests } from '@vibe-design/plugin-tests';
import type { Transport, CommandResponse } from '@vibe-design/plugin-tests';

/* ── Public API (unchanged) ── */

export interface ApiTestContext {
  log: (msg: string, cls?: string) => void;
  /** When true, E2E tests will keep created nodes on canvas for manual inspection. */
  skipCleanup?: boolean;
}

export async function runApiTests(ctx: ApiTestContext): Promise<void> {
  const transport = createPostMessageTransport();
  await runAllTests(transport, { log: ctx.log }, { skipCleanup: ctx.skipCleanup });
}

/* ── Transport implementation (postMessage bridge) ── */

function genId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function createPostMessageTransport(): Transport {
  return {
    sendDirect(
      message: Record<string, unknown>,
      responseType: string,
      timeoutMs = 5000,
    ): Promise<Record<string, unknown>> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          window.removeEventListener('message', handler);
          reject(new Error(`Timeout waiting for "${responseType}" (${timeoutMs}ms)`));
        }, timeoutMs);

        function handler(event: MessageEvent) {
          const msg = event.data?.pluginMessage ?? event.data;
          if (!msg || msg.type !== responseType) return;
          clearTimeout(timer);
          window.removeEventListener('message', handler);
          resolve(msg as Record<string, unknown>);
        }

        window.addEventListener('message', handler);
        parent.postMessage({ pluginMessage: message }, '*');
      });
    },

    sendCommand(
      command: string,
      params: Record<string, unknown> = {},
      timeoutMs = 10000,
    ): Promise<CommandResponse> {
      const requestId = genId();

      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          window.removeEventListener('message', handler);
          reject(new Error(`Timeout waiting for RESPONSE of "${command}" (${timeoutMs}ms)`));
        }, timeoutMs);

        function handler(event: MessageEvent) {
          const msg = event.data?.pluginMessage ?? event.data;
          if (!msg) return;

          if (msg.type === 'ws-send' && msg.data?.requestId === requestId) {
            clearTimeout(timer);
            window.removeEventListener('message', handler);
            resolve({
              success: !!msg.data.success,
              data: msg.data.data,
              error: msg.data.error,
            });
          }
        }

        window.addEventListener('message', handler);
        parent.postMessage(
          {
            pluginMessage: {
              type: 'ws-message',
              data: {
                id: requestId,
                type: 'COMMAND',
                channelId: 'api-test',
                command,
                params,
              },
            },
          },
          '*',
        );
      });
    },

    postMessage(message: Record<string, unknown>): void {
      parent.postMessage({ pluginMessage: message }, '*');
    },
  };
}
