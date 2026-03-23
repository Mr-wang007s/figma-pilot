import type { CommandType } from '@vibe-design/shared';

/**
 * Transport-agnostic interface for sending commands to the Figma Plugin.
 *
 * Implemented by:
 * - apps/server: BridgeService (via NestJS RelayGateway)
 */
export interface CommandSender {
  sendCommand(
    command: CommandType,
    params?: Record<string, unknown>,
    timeout?: number,
  ): Promise<unknown>;
}
