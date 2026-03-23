import { Injectable } from '@nestjs/common';
import type WebSocket from 'ws';

export interface ChannelEntry {
  token: string;
  pluginWs: WebSocket | null;
  joinedAt: number;
  lastActivity: number;
}

@Injectable()
export class ChannelService {
  private readonly channels = new Map<string, ChannelEntry>();

  getOrCreateChannel(token: string): ChannelEntry {
    let entry = this.channels.get(token);
    if (!entry) {
      entry = {
        token,
        pluginWs: null,
        joinedAt: Date.now(),
        lastActivity: Date.now(),
      };
      this.channels.set(token, entry);
    }
    return entry;
  }

  registerPlugin(token: string, ws: WebSocket): void {
    const entry = this.getOrCreateChannel(token);
    if (entry.pluginWs && entry.pluginWs !== ws) {
      try {
        entry.pluginWs.close(1000, 'Replaced by new connection');
      } catch {
        // ignore close errors
      }
    }
    entry.pluginWs = ws;
    entry.lastActivity = Date.now();
    console.log(`[Channel] Plugin registered for token ${token.substring(0, 8)}...`);
  }

  removePlugin(token: string, ws: WebSocket): void {
    const entry = this.channels.get(token);
    if (entry && entry.pluginWs === ws) {
      entry.pluginWs = null;
      console.log(`[Channel] Plugin removed for token ${token.substring(0, 8)}...`);
    }
  }

  getPluginByToken(token: string): WebSocket | null {
    const entry = this.channels.get(token);
    return entry?.pluginWs ?? null;
  }

  hasPlugin(token: string): boolean {
    const entry = this.channels.get(token);
    if (!entry || !entry.pluginWs) return false;
    return entry.pluginWs.readyState === 1;
  }

  refreshActivity(token: string): void {
    const entry = this.channels.get(token);
    if (entry) {
      entry.lastActivity = Date.now();
    }
  }

  removeChannel(token: string): void {
    const entry = this.channels.get(token);
    if (entry?.pluginWs) {
      try {
        entry.pluginWs.close(1000, 'Channel removed');
      } catch {
        // ignore
      }
    }
    this.channels.delete(token);
  }

  getActiveConnectionCount(): number {
    let count = 0;
    for (const entry of this.channels.values()) {
      if (entry.pluginWs && entry.pluginWs.readyState === 1) {
        count++;
      }
    }
    return count;
  }
}
