import type { WebSocket } from 'ws';
import type { ClientRole } from '@figma-pilot/shared';

export interface ChannelClient {
  ws: WebSocket;
  role: ClientRole;
  joinedAt: number;
}

export class Channel {
  public readonly id: string;
  private clients = new Map<WebSocket, ChannelClient>();

  constructor(id: string) {
    this.id = id;
  }

  join(ws: WebSocket, role: ClientRole): void {
    this.clients.set(ws, { ws, role, joinedAt: Date.now() });
  }

  leave(ws: WebSocket): void {
    this.clients.delete(ws);
  }

  has(ws: WebSocket): boolean {
    return this.clients.has(ws);
  }

  getRole(ws: WebSocket): ClientRole | undefined {
    return this.clients.get(ws)?.role;
  }

  getClientsByRole(role: ClientRole): ChannelClient[] {
    return Array.from(this.clients.values()).filter((c) => c.role === role);
  }

  getOtherClients(ws: WebSocket): ChannelClient[] {
    return Array.from(this.clients.values()).filter((c) => c.ws !== ws);
  }

  get size(): number {
    return this.clients.size;
  }

  get isEmpty(): boolean {
    return this.clients.size === 0;
  }

  toJSON() {
    return {
      id: this.id,
      clients: Array.from(this.clients.values()).map((c) => ({
        role: c.role,
        joinedAt: c.joinedAt,
      })),
    };
  }
}

export class ChannelManager {
  private channels = new Map<string, Channel>();
  private clientChannels = new Map<WebSocket, string>();

  join(ws: WebSocket, channelId: string, role: ClientRole): Channel {
    // Leave current channel if in one
    this.leave(ws);

    let channel = this.channels.get(channelId);
    if (!channel) {
      channel = new Channel(channelId);
      this.channels.set(channelId, channel);
    }

    channel.join(ws, role);
    this.clientChannels.set(ws, channelId);
    return channel;
  }

  leave(ws: WebSocket): void {
    const channelId = this.clientChannels.get(ws);
    if (!channelId) return;

    const channel = this.channels.get(channelId);
    if (channel) {
      channel.leave(ws);
      // Clean up empty channels
      if (channel.isEmpty) {
        this.channels.delete(channelId);
      }
    }
    this.clientChannels.delete(ws);
  }

  getChannel(ws: WebSocket): Channel | undefined {
    const channelId = this.clientChannels.get(ws);
    if (!channelId) return undefined;
    return this.channels.get(channelId);
  }

  getChannelById(channelId: string): Channel | undefined {
    return this.channels.get(channelId);
  }

  listChannels(): Channel[] {
    return Array.from(this.channels.values());
  }

  get channelCount(): number {
    return this.channels.size;
  }
}
