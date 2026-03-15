import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { ChannelManager } from './channel.js';
import { MessageRouter } from './router.js';
import { HeartbeatManager } from './heartbeat.js';
import { DEFAULT_RELAY_PORT, VERSION } from '@figma-pilot/shared';

export { Channel, ChannelManager } from './channel.js';
export { MessageRouter } from './router.js';
export { HeartbeatManager } from './heartbeat.js';

export function startRelay(port: number = DEFAULT_RELAY_PORT): { close: () => void } {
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
    console.log('[Relay] Client connected');
    heartbeat.track(ws);

    ws.on('message', (data: Buffer | string) => {
      const raw = typeof data === 'string' ? data : data.toString('utf-8');
      router.route(ws, raw);
    });

    ws.on('close', () => {
      console.log('[Relay] Client disconnected');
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
    console.log(`[Relay] WebSocket relay server running on port ${port}`);
    console.log(`[Relay] Health check: http://localhost:${port}/health`);
  });

  return {
    close: () => {
      heartbeat.stop();
      wss.close();
      server.close();
    },
  };
}

// CLI entry point
const port = parseInt(process.env.FIGMA_PILOT_PORT || String(DEFAULT_RELAY_PORT), 10);
const relay = startRelay(port);

process.on('SIGINT', () => {
  console.log('[Relay] Shutting down...');
  relay.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('[Relay] Shutting down...');
  relay.close();
  process.exit(0);
});
