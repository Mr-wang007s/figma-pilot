// Figma Plugin main thread (sandbox - no DOM, no network)
// Communication: postMessage <-> ui.html <-> WebSocket <-> Relay <-> MCP Server
//
// Supported editors: figma, figjam, slides, buzz
// The plugin shows a persistent UI panel that bridges WebSocket ↔ Figma API.

import { handleCommand } from './handlers/index.js';

/** UUID v4 generator — crypto.randomUUID() is NOT available in Figma sandbox */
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

/** Sizing for the UI panel per editor type */
const UI_SIZE: Record<string, { width: number; height: number }> = {
  figma:  { width: 320, height: 520 },
  figjam: { width: 320, height: 520 },
  slides: { width: 320, height: 520 },
  buzz:   { width: 320, height: 520 },
};

/** Initialise the plugin for the current editor */
function init() {
  const editor = figma.editorType;
  const size = UI_SIZE[editor] ?? UI_SIZE.figma;

  console.log(`[VibeDesign] Loaded in ${editor} editor`);

  // Show UI – the panel stays open so the WebSocket bridge keeps running
  figma.showUI(__html__, {
    visible: true,
    width: size.width,
    height: size.height,
    themeColors: true,
  });

  // ── Message handler from ui.html ──────────────────────────────

  figma.ui.onmessage = async (msg: { type: string; data?: unknown }) => {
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

      // Notify UI that code.ts received the command
      figma.ui.postMessage({
        type: 'log',
        level: 'info',
        message: `code.ts: Received ${command.command}, executing handler…`,
      });

      const startTime = Date.now();

      try {
        const result = await handleCommand(command.command, command.params);
        const elapsed = Date.now() - startTime;

        console.log(`[VibeDesign] CMD ✓ ${command.command} (${elapsed}ms)`);

        // Notify UI about handler success
        figma.ui.postMessage({
          type: 'log',
          level: 'success',
          message: `code.ts: Handler ${command.command} completed in ${elapsed}ms`,
        });

        figma.ui.postMessage({
          type: 'ws-send',
          data: {
            id: uuid(),
            type: 'RESPONSE',
            channelId: command.channelId,
            timestamp: Date.now(),
            requestId: command.id,
            success: true,
            data: result,
          },
        });
      } catch (error) {
        const elapsed = Date.now() - startTime;
        const errMsg = error instanceof Error ? error.message : String(error);
        const errCode = (error as { code?: string })?.code || 'INTERNAL_ERROR';

        console.error(`[VibeDesign] ERR ${command.command}: ${errMsg}`);

        // Notify UI about handler error
        figma.ui.postMessage({
          type: 'log',
          level: 'error',
          message: `code.ts: Handler ${command.command} FAILED in ${elapsed}ms — [${errCode}] ${errMsg}`,
        });

        figma.ui.postMessage({
          type: 'ws-send',
          data: {
            id: uuid(),
            type: 'RESPONSE',
            channelId: command.channelId,
            timestamp: Date.now(),
            requestId: command.id,
            success: false,
            error: { code: errCode, message: errMsg },
          },
        });
      }

      return;
    }

    // Heartbeat – ui.html pings code.ts to confirm plugin is alive
    if (msg.type === 'heartbeat-ping') {
      figma.ui.postMessage({ type: 'heartbeat-pong' });
      return;
    }

    // UI requests current editor context (quick info for status panel)
    if (msg.type === 'get-editor-info') {
      figma.ui.postMessage({
        type: 'editor-info',
        data: {
          editorType: figma.editorType,
          fileName: figma.root?.name ?? '(unknown)',
          currentPage: figma.currentPage?.name ?? '(unknown)',
        },
      });
      return;
    }

    // UI requests to resize the plugin window
    if (msg.type === 'resize') {
      const { width, height } = msg as unknown as { width: number; height: number };
      if (typeof width === 'number' && typeof height === 'number') {
        figma.ui.resize(Math.max(70, width), Math.max(0, height));
      }
      return;
    }

    // UI requests userId for token generation
    if (msg.type === 'get-user-id') {
      figma.ui.postMessage({
        type: 'user-id',
        data: {
          userId: figma.currentUser?.id ?? null,
        },
      });
      return;
    }
  };
}

init();
