import { WebSocketServer } from 'ws';
import type { Server as HttpServer } from 'http';
import type { RelayGateway } from './relay.gateway.js';
import type { TokenService } from '../token/token.service.js';

/**
 * Attach a raw ws.Server to the HTTP server for WebSocket upgrade handling.
 * Routes /ws connections to the RelayGateway.
 * 
 * Authentication: API key is passed via query parameter `?key=<apiKey>`
 * Example: wss://host/ws?key=fp_xxxxx
 */
export function setupWebSocket(
  httpServer: HttpServer,
  relayGateway: RelayGateway,
  tokenService: TokenService,
): void {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '', `http://${request.headers.host}`);
    const pathname = url.pathname;

    // Accept both /ws and /ws/ (no more :token in path)
    if (pathname !== '/ws' && pathname !== '/ws/') {
      socket.destroy();
      return;
    }

    // Extract API key from query parameter
    const apiKey = url.searchParams.get('key') || '';
    if (!apiKey || !tokenService.validateToken(apiKey)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      relayGateway.handleConnection(ws, apiKey);
    });
  });

  console.log('[Cloud] WebSocket server attached for /ws?key=<apiKey>');
}
