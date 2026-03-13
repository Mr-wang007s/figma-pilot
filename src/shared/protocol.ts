import { CommandType, ClientRole, ChannelAction } from './types.js';

export type MessageType = 'COMMAND' | 'RESPONSE' | 'ERROR' | 'HEARTBEAT' | 'CHUNK' | 'CHANNEL' | 'PROGRESS';

export interface BaseMessage {
  id: string;
  type: MessageType;
  channelId: string;
  timestamp: number;
}

export interface CommandMessage extends BaseMessage {
  type: 'COMMAND';
  command: CommandType;
  params: Record<string, unknown>;
}

export interface ResponseMessage extends BaseMessage {
  type: 'RESPONSE';
  requestId: string;
  success: boolean;
  data?: unknown;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ErrorMessage extends BaseMessage {
  type: 'ERROR';
  requestId?: string;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HeartbeatMessage extends BaseMessage {
  type: 'HEARTBEAT';
  action: 'ping' | 'pong';
}

export interface ChunkMessage extends BaseMessage {
  type: 'CHUNK';
  requestId: string;
  chunkIndex: number;
  totalChunks: number;
  data: string; // base64 segment
}

export interface ChannelMessage extends BaseMessage {
  type: 'CHANNEL';
  action: ChannelAction;
  role?: ClientRole;
  data?: unknown;
}

export interface ProgressMessage extends BaseMessage {
  type: 'PROGRESS';
  requestId: string;
  current: number;
  total: number;
  message?: string;
}

export type Message =
  | CommandMessage
  | ResponseMessage
  | ErrorMessage
  | HeartbeatMessage
  | ChunkMessage
  | ChannelMessage
  | ProgressMessage;

// Helper to create a message ID
export function createMessageId(): string {
  return crypto.randomUUID();
}

// Helper to create a timestamp
export function createTimestamp(): number {
  return Date.now();
}

// Helper to create a command message
export function createCommand(
  channelId: string,
  command: CommandType,
  params: Record<string, unknown> = {}
): CommandMessage {
  return {
    id: createMessageId(),
    type: 'COMMAND',
    channelId,
    timestamp: createTimestamp(),
    command,
    params,
  };
}

// Helper to create a response message
export function createResponse(
  channelId: string,
  requestId: string,
  success: boolean,
  data?: unknown,
  error?: { code: string; message: string; details?: unknown }
): ResponseMessage {
  return {
    id: createMessageId(),
    type: 'RESPONSE',
    channelId,
    timestamp: createTimestamp(),
    requestId,
    success,
    data,
    error,
  };
}

// Helper to create a channel message
export function createChannelMessage(
  channelId: string,
  action: ChannelAction,
  role?: ClientRole,
  data?: unknown
): ChannelMessage {
  return {
    id: createMessageId(),
    type: 'CHANNEL',
    channelId,
    timestamp: createTimestamp(),
    action,
    role,
    data,
  };
}

// Helper to create chunk messages from large data
export function createChunks(
  channelId: string,
  requestId: string,
  data: string,
  chunkSize: number
): ChunkMessage[] {
  const chunks: ChunkMessage[] = [];
  const totalChunks = Math.ceil(data.length / chunkSize);

  for (let i = 0; i < totalChunks; i++) {
    chunks.push({
      id: createMessageId(),
      type: 'CHUNK',
      channelId,
      timestamp: createTimestamp(),
      requestId,
      chunkIndex: i,
      totalChunks,
      data: data.slice(i * chunkSize, (i + 1) * chunkSize),
    });
  }

  return chunks;
}

// Helper to create a progress message
export function createProgress(
  channelId: string,
  requestId: string,
  current: number,
  total: number,
  message?: string
): ProgressMessage {
  return {
    id: createMessageId(),
    type: 'PROGRESS',
    channelId,
    timestamp: createTimestamp(),
    requestId,
    current,
    total,
    message,
  };
}
