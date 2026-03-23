import { WebSocketServer } from 'ws';
import type { Server as HttpServer } from 'http';
import type { RelayGateway } from './relay.gateway.js';

/**
 * Attach a raw ws.Server to the HTTP server for WebSocket upgrade handling.
 * Routes /ws/:token connections to the RelayGateway.
 */
export function setupWebSocket(httpServer: HttpServer, relayGateway: RelayGateway): void {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '', `http://${request.headers.host}`);
    const pathname = url.pathname;

    // Token format: figma_<base64url_payload>.<base64url_signature>
    // base64url charset: [A-Za-z0-9_-], plus '.' as separator
    const wsMatch = pathname.match(/^\/ws\/(figma_[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+)$/);
    if (!wsMatch) {
      socket.destroy();
      return;
    }

    const token = wsMatch[1];

    wss.handleUpgrade(request, socket, head, (ws) => {
      relayGateway.handleConnection(ws, token);
    });
  });

  console.log('[Cloud] WebSocket server attached for /ws/:token');
}
