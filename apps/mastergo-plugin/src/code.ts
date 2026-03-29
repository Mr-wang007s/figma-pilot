// MasterGo Plugin main thread (sandbox - no DOM, no network)
// Communication: postMessage <-> ui.html <-> WebSocket <-> Relay <-> MCP Server
//
// The plugin shows a persistent UI panel that bridges WebSocket ↔ MasterGo API.

import { handleCommand } from './handlers/index.js';

/** UUID v4 generator — crypto.randomUUID() is NOT available in plugin sandbox */
function uuid(): string {
  const hex = '0123456789abcdef';
  let id = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      id += '-';
    } else if (i === 14) {
      id += '4'; // version 4
    } else if (i === 19) {
      id += hex[(Math.random() * 4 | 8)]; // variant bits
    } else {
      id += hex[(Math.random() * 16 | 0)];
    }
  }
  return id;
}

/** Initialise the plugin */
function init() {
  console.log('[VibeDesign] Loaded in MasterGo editor');

  // Show UI – the panel stays open so the WebSocket bridge keeps running
  mg.showUI(__html__, {
    visible: true,
    width: 320,
    height: 520,
  });

  // ── Proactively push editor info & userId to UI ──────────────
  // MasterGo's message bridge may not relay UI→Sandbox requests
  // reliably during early init, so we push data from sandbox side.
  setTimeout(() => {
    mg.ui.postMessage({
      type: 'editor-info',
      data: {
        editorType: 'mastergo',
        fileName: mg.document?.name ?? '(unknown)',
        currentPage: mg.document?.currentPage?.name ?? '(unknown)',
      },
    });
    mg.ui.postMessage({
      type: 'user-id',
      data: {
        userId: mg.currentUser?.id != null ? String(mg.currentUser.id) : null,
      },
    });
    console.log('[VibeDesign] Proactively pushed editor-info & user-id to UI');
  }, 500);

  // ── Message handler from ui.html ──────────────────────────────

  mg.ui.onmessage = async (raw: unknown) => {
    // MasterGo passes the full { pluginMessage: ... } wrapper (unlike Figma which unwraps it).
    // Compatibility: accept both wrapped and unwrapped formats.
    const rawObj = raw as Record<string, unknown>;
    const msg = (rawObj?.pluginMessage ?? rawObj) as { type: string; data?: unknown };

    console.log(`[VibeDesign] onmessage type="${msg?.type}"`);

    // WebSocket command forwarded from ui.html
    if (msg.type === 'ws-message' && msg.data) {
      const command = msg.data as {
        id: string;
        type: string;
        channelId: string;
        command: string;
        params: Record<string, unknown>;
      };

      console.log(`[VibeDesign] CMD ← ${command.command} (${command.id})`);
      console.log(`[VibeDesign] CMD params:`, JSON.stringify(command.params).slice(0, 500));

      // Notify UI that code.ts received the command
      mg.ui.postMessage({
        type: 'log',
        level: 'info',
        message: `code.ts: Received ${command.command} [${command.id}], executing handler…`,
      });

      const startTime = Date.now();

      try {
        mg.ui.postMessage({
          type: 'log',
          level: 'info',
          message: `code.ts: Calling handleCommand("${command.command}")…`,
        });

        const result = await handleCommand(command.command, command.params);
        const elapsed = Date.now() - startTime;

        console.log(`[VibeDesign] CMD ✓ ${command.command} (${elapsed}ms)`);

        mg.ui.postMessage({
          type: 'log',
          level: 'success',
          message: `code.ts: Handler ${command.command} OK in ${elapsed}ms, sending response…`,
        });

        const response = {
          id: uuid(),
          type: 'RESPONSE',
          channelId: command.channelId,
          timestamp: Date.now(),
          requestId: command.id,
          success: true,
          data: result,
        };

        console.log(`[VibeDesign] Sending RESPONSE for ${command.command}, requestId=${command.id}, dataKeys=${result ? Object.keys(result as object) : 'null'}`);

        mg.ui.postMessage({
          type: 'ws-send',
          data: response,
        });

        mg.ui.postMessage({
          type: 'log',
          level: 'success',
          message: `code.ts: Response sent for ${command.command} [${command.id}]`,
        });
      } catch (error) {
        const elapsed = Date.now() - startTime;
        const errMsg = error instanceof Error ? error.message : String(error);
        const errStack = error instanceof Error ? error.stack : undefined;
        const errCode = (error as { code?: string })?.code || 'INTERNAL_ERROR';

        console.error(`[VibeDesign] ERR ${command.command}: ${errMsg}`);
        if (errStack) console.error(`[VibeDesign] Stack: ${errStack}`);

        mg.ui.postMessage({
          type: 'log',
          level: 'error',
          message: `code.ts: Handler ${command.command} FAILED in ${elapsed}ms — [${errCode}] ${errMsg}`,
        });

        const errorResponse = {
          id: uuid(),
          type: 'RESPONSE',
          channelId: command.channelId,
          timestamp: Date.now(),
          requestId: command.id,
          success: false,
          error: { code: errCode, message: errMsg },
        };

        mg.ui.postMessage({
          type: 'ws-send',
          data: errorResponse,
        });

        mg.ui.postMessage({
          type: 'log',
          level: 'error',
          message: `code.ts: Error response sent for ${command.command} [${command.id}]`,
        });
      }

      return;
    }

    // Heartbeat – ui.html pings code.ts to confirm plugin is alive
    if (msg.type === 'heartbeat-ping') {
      mg.ui.postMessage({ type: 'heartbeat-pong' });
      return;
    }

    // UI requests current editor context (quick info for status panel)
    if (msg.type === 'get-editor-info') {
      console.log('[VibeDesign] get-editor-info request');
      mg.ui.postMessage({
        type: 'editor-info',
        data: {
          editorType: 'mastergo',
          fileName: mg.document?.name ?? '(unknown)',
          currentPage: mg.document?.currentPage?.name ?? '(unknown)',
        },
      });
      return;
    }

    // UI requests to resize the plugin window
    if (msg.type === 'resize') {
      const { width, height } = msg as unknown as { width: number; height: number };
      if (typeof width === 'number' && typeof height === 'number') {
        mg.ui.resize(Math.max(70, width), Math.max(0, height));
      }
      return;
    }

    // UI requests userId for token generation
    if (msg.type === 'get-user-id') {
      const userId = mg.currentUser?.id;
      console.log('[VibeDesign] get-user-id request, currentUser:', mg.currentUser, 'userId:', userId);
      mg.ui.postMessage({
        type: 'user-id',
        data: {
          userId: userId != null ? String(userId) : null,
        },
      });
      return;
    }
  };
}

init();
