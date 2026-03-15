import type { CommandType } from '@figma-pilot/shared';

/**
 * Transport-agnostic interface for sending commands to the Figma Plugin.
 *
 * Implemented by:
 * - apps/local: WsTransport (direct WebSocket to embedded relay)
 * - apps/cloud: BridgeService (via NestJS RelayGateway)
 */
export interface CommandSender {
  sendCommand(
    command: CommandType,
    params?: Record<string, unknown>,
    timeout?: number,
  ): Promise<unknown>;
}
