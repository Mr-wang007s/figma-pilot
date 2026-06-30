import type { WebSocket } from 'ws';
import { HEARTBEAT_INTERVAL, HEARTBEAT_TIMEOUT } from '@vibe-design/shared';

interface ClientMeta {
  ws: WebSocket;
  isAlive: boolean;
  lastPong: number;
}

export class HeartbeatManager {
  private clients = new Map<WebSocket, ClientMeta>();
  private interval: ReturnType<typeof setInterval> | null = null;

  start(): void {
    if (this.interval) return;
    this.interval = setInterval(() => this.check(), HEARTBEAT_INTERVAL);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  track(ws: WebSocket): void {
    this.clients.set(ws, { ws, isAlive: true, lastPong: Date.now() });
    ws.on('pong', () => {
      const meta = this.clients.get(ws);
      if (meta) {
        meta.isAlive = true;
        meta.lastPong = Date.now();
      }
    });
  }

  untrack(ws: WebSocket): void {
    this.clients.delete(ws);
  }

  private check(): void {
    const now = Date.now();
    for (const [ws, meta] of this.clients) {
      if (!meta.isAlive || now - meta.lastPong > HEARTBEAT_TIMEOUT) {
        console.log('[Relay] Terminating unresponsive client');
        ws.terminate();
        this.clients.delete(ws);
        continue;
      }
      meta.isAlive = false;
      ws.ping();
    }
  }

  get size(): number {
    return this.clients.size;
  }
}
