import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { ZodRawShape } from 'zod';
import { WsTransport } from './transport.js';
import { registerFigmaTools } from './register-tools.js';
import { getLocalTools } from './tools/index.js';
import {
  DEFAULT_RELAY_PORT,
  DEFAULT_CHANNEL_ID,
  VERSION,
  SERVER_INSTRUCTIONS,
} from '@figma-pilot/shared';

async function main() {
  const relayPort = parseInt(process.env.FIGMA_PILOT_PORT || String(DEFAULT_RELAY_PORT), 10);
  const channelId = process.env.FIGMA_PILOT_CHANNEL || DEFAULT_CHANNEL_ID;

  console.error(`[Server] figma-pilot v${VERSION}`);
  console.error(`[Server] Connecting to relay at ws://localhost:${relayPort}`);

  // Create MCP server
  const mcpServer = new McpServer(
    { name: 'figma-pilot', version: VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  // Create WebSocket transport to relay
  const wsTransport = new WsTransport(relayPort, channelId);

  // Register all tools (shared definitions + local overrides)
  registerFigmaTools(mcpServer, wsTransport, getLocalTools());

  // Connect to relay
  try {
    await wsTransport.connect();
    console.error('[Server] Connected to relay');
  } catch (error) {
    console.error('[Server] Warning: Could not connect to relay. Tools will fail until relay is available.');
    console.error('[Server] Start the relay with: node dist/relay/index.js');
  }

  // Start MCP stdio transport
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);

  console.error('[Server] MCP server started (stdio transport)');

  // Cleanup on exit
  process.on('SIGINT', () => {
    wsTransport.close();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    wsTransport.close();
    process.exit(0);
  });
}

main().catch((error) => {
  console.error('[Server] Fatal error:', error);
  process.exit(1);
});
