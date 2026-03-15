import type { WebSocket } from 'ws';
import type { ChannelManager } from './channel.js';
import type { Message, ChannelMessage } from '@figma-pilot/shared';
import { createMessageId, createTimestamp } from '@figma-pilot/shared';

export class MessageRouter {
  constructor(private channelManager: ChannelManager) {}

  /**
   * Route an incoming message from a client to the appropriate destination(s).
   * Returns true if message was routed, false if it was a channel management message.
   */
  route(sender: WebSocket, raw: string): void {
    let message: Message;
    try {
      message = JSON.parse(raw) as Message;
    } catch {
      console.error('[Router] Failed to parse message');
      this.sendError(sender, 'PARSE_ERROR', 'Invalid JSON message');
      return;
    }

    // Handle channel management messages
    if (message.type === 'CHANNEL') {
      this.handleChannelMessage(sender, message as ChannelMessage);
      return;
    }

    // All other messages require the sender to be in a channel
    const channel = this.channelManager.getChannel(sender);
    if (!channel) {
      this.sendError(sender, 'DISCONNECTED', 'Not in a channel. Send a CHANNEL join message first.');
      return;
    }

    const senderRole = channel.getRole(sender);

    // Route based on message type and sender role
    switch (message.type) {
      case 'COMMAND': {
        // Commands flow from server to plugin
        if (senderRole !== 'server') {
          this.sendError(sender, 'INVALID_PARAMS', 'Only server role can send COMMAND messages');
          return;
        }
        const plugins = channel.getClientsByRole('plugin');
        if (plugins.length === 0) {
          this.sendError(sender, 'DISCONNECTED', 'No plugin connected in this channel');
          return;
        }
        // Send to first available plugin
        this.send(plugins[0].ws, raw);
        break;
      }

      case 'RESPONSE':
      case 'CHUNK':
      case 'PROGRESS': {
        // Responses/chunks/progress flow from plugin to server
        if (senderRole !== 'plugin') {
          this.sendError(sender, 'INVALID_PARAMS', `Only plugin role can send ${message.type} messages`);
          return;
        }
        const servers = channel.getClientsByRole('server');
        for (const server of servers) {
          this.send(server.ws, raw);
        }
        break;
      }

      case 'HEARTBEAT': {
        // Heartbeats are handled at the WS level, not routed
        break;
      }

      default: {
        this.sendError(sender, 'PARSE_ERROR', `Unknown message type: ${message.type}`);
      }
    }
  }

  private handleChannelMessage(ws: WebSocket, message: ChannelMessage): void {
    switch (message.action) {
      case 'join': {
        const role = message.role || 'server';
        const channel = this.channelManager.join(ws, message.channelId, role);
        console.log(`[Router] Client joined channel "${message.channelId}" as ${role} (${channel.size} clients)`);
        this.send(ws, JSON.stringify({
          id: createMessageId(),
          type: 'CHANNEL',
          channelId: message.channelId,
          timestamp: createTimestamp(),
          action: 'join',
          data: { success: true, clients: channel.size },
        }));
        break;
      }

      case 'leave': {
        this.channelManager.leave(ws);
        console.log(`[Router] Client left channel "${message.channelId}"`);
        this.send(ws, JSON.stringify({
          id: createMessageId(),
          type: 'CHANNEL',
          channelId: message.channelId,
          timestamp: createTimestamp(),
          action: 'leave',
          data: { success: true },
        }));
        break;
      }

      case 'list': {
        const channels = this.channelManager.listChannels().map((ch) => ch.toJSON());
        this.send(ws, JSON.stringify({
          id: createMessageId(),
          type: 'CHANNEL',
          channelId: message.channelId || '',
          timestamp: createTimestamp(),
          action: 'list',
          data: { channels },
        }));
        break;
      }
    }
  }

  private send(ws: WebSocket, data: string): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(data);
    }
  }

  private sendError(ws: WebSocket, code: string, errorMessage: string): void {
    this.send(ws, JSON.stringify({
      id: createMessageId(),
      type: 'ERROR',
      channelId: '',
      timestamp: createTimestamp(),
      error: { code, message: errorMessage },
    }));
  }
}
