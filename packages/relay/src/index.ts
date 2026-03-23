import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { ChannelManager } from './channel.js';
import { MessageRouter } from './router.js';
import { HeartbeatManager } from './heartbeat.js';
import { DEFAULT_RELAY_PORT, VERSION } from '@vibe-design/shared';

export { Channel, ChannelManager } from './channel.js';
export { MessageRouter } from './router.js';
export { HeartbeatManager } from './heartbeat.js';

export interface RelayInstance {
  /** Gracefully shut down the relay */
  close: () => void;
  /** The port the relay is listening on */
  port: number;
}

/**
 * Start a standalone WebSocket relay server.
 *
 * Used by:
 * - apps/local (embedded, same process)
 * - CLI standalone mode (relay/cli.ts)
 */
export function startRelay(port: number = DEFAULT_RELAY_PORT): Promise<RelayInstance> {
  return new Promise((resolve, reject) => {
    const channelManager = new ChannelManager();
    const router = new MessageRouter(channelManager);
    const heartbeat = new HeartbeatManager();

    const server = createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          status: 'ok',
          version: VERSION,
          uptime: process.uptime(),
          channels: channelManager.channelCount,
          connections: heartbeat.size,
        }));
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    const wss = new WebSocketServer({ server });

    wss.on('connection', (ws: WebSocket) => {
      console.error('[Relay] Client connected');
      heartbeat.track(ws);

      ws.on('message', (data: Buffer | string) => {
        const raw = typeof data === 'string' ? data : data.toString('utf-8');
        router.route(ws, raw);
      });

      ws.on('close', () => {
        console.error('[Relay] Client disconnected');
        channelManager.leave(ws);
        heartbeat.untrack(ws);
      });

      ws.on('error', (err) => {
        console.error('[Relay] Client error:', err.message);
        channelManager.leave(ws);
        heartbeat.untrack(ws);
      });
    });

    heartbeat.start();

    server.listen(port, () => {
      console.error(`[Relay] WebSocket relay server running on port ${port}`);
      console.error(`[Relay] Health check: http://localhost:${port}/health`);
      resolve({
        close: () => {
          heartbeat.stop();
          wss.close();
          server.close();
        },
        port,
      });
    });

    server.on('error', reject);
  });
}
