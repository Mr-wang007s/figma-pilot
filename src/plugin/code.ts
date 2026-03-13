// Figma Plugin main thread (sandbox - no DOM, no network)
// Communication: postMessage <-> ui.html <-> WebSocket <-> Relay <-> MCP Server

import { handleCommand } from './handlers/index.js';

// Show UI (hidden but needed for WebSocket)
figma.showUI(__html__, { visible: true, width: 300, height: 350 });

// Listen for messages from ui.html
figma.ui.onmessage = async (msg: { type: string; data?: unknown }) => {
  if (msg.type === 'ws-message' && msg.data) {
    const command = msg.data as {
      id: string;
      type: string;
      channelId: string;
      command: string;
      params: Record<string, unknown>;
    };

    try {
      const result = await handleCommand(command.command, command.params);

      // Send response back via ui.html -> WebSocket
      figma.ui.postMessage({
        type: 'ws-send',
        data: {
          id: crypto.randomUUID(),
          type: 'RESPONSE',
          channelId: command.channelId,
          timestamp: Date.now(),
          requestId: command.id,
          success: true,
          data: result,
        },
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const errCode = (error as { code?: string })?.code || 'INTERNAL_ERROR';

      figma.ui.postMessage({
        type: 'ws-send',
        data: {
          id: crypto.randomUUID(),
          type: 'RESPONSE',
          channelId: command.channelId,
          timestamp: Date.now(),
          requestId: command.id,
          success: false,
          error: { code: errCode, message: errMsg },
        },
      });
    }
  }
};

console.log('Figma Pilot plugin loaded');
