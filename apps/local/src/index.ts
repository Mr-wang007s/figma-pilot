import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createVibeDesignServer, getLocalTools } from '@vibe-design/mcp-server';
import { DEFAULT_RELAY_PORT, DEFAULT_CHANNEL_ID, VERSION } from '@vibe-design/shared';
import { WsTransport } from './ws-transport.js';

async function main() {
  const relayPort = parseInt(process.env.VIBE_DESIGN_PORT || String(DEFAULT_RELAY_PORT), 10);
  const channelId = process.env.VIBE_DESIGN_CHANNEL || DEFAULT_CHANNEL_ID;

  console.error(`[vibe-design] v${VERSION} — local MCP server`);
  console.error(`[vibe-design] Connecting to relay at ws://localhost:${relayPort}...`);

  // 1. Create WS transport (connects to an already-running relay as "server" role)
  const wsTransport = new WsTransport(relayPort, channelId);

  // 2. Create MCP server with all tools
  const mcpServer = createVibeDesignServer({
    tools: getLocalTools(),
    sender: wsTransport,
  });

  // 3. Connect WS transport to relay (relay must already be running)
  try {
    await wsTransport.connect();
    console.error('[vibe-design] Connected to relay');
  } catch (error) {
    console.error('[vibe-design] Warning: Relay not available yet. Will auto-reconnect when relay starts.');
  }

  // 4. Start MCP stdio transport
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);

  console.error('[vibe-design] MCP server ready (stdio transport)');

  // Cleanup on exit
  const shutdown = () => {
    wsTransport.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('[vibe-design] Fatal error:', error);
  process.exit(1);
});
