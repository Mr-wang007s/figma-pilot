import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { startRelay } from '@vibe-design/relay';
import { createVibeDesignServer, getLocalTools } from '@vibe-design/mcp-server';
import { DEFAULT_RELAY_PORT, DEFAULT_CHANNEL_ID, VERSION } from '@vibe-design/shared';
import { WsTransport } from './ws-transport.js';

async function main() {
  const relayPort = parseInt(process.env.VIBE_DESIGN_PORT || String(DEFAULT_RELAY_PORT), 10);
  const channelId = process.env.VIBE_DESIGN_CHANNEL || DEFAULT_CHANNEL_ID;

  console.error(`[vibe-design] v${VERSION} — local mode`);

  // 1. Start embedded relay
  console.error(`[vibe-design] Starting embedded relay on port ${relayPort}...`);
  const relay = await startRelay(relayPort);
  console.error(`[vibe-design] Relay ready on ws://localhost:${relay.port}`);

  // 2. Create WS transport (connects to embedded relay as "server" role)
  const wsTransport = new WsTransport(relayPort, channelId);

  // 3. Create MCP server with all tools
  const mcpServer = createVibeDesignServer({
    tools: getLocalTools(),
    sender: wsTransport,
  });

  // 4. Connect WS transport to relay
  try {
    await wsTransport.connect();
    console.error('[vibe-design] Transport connected to relay');
  } catch (error) {
    console.error('[vibe-design] Warning: Could not connect to relay. Tools will fail until relay is available.');
  }

  // 5. Start MCP stdio transport
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);

  console.error('[vibe-design] MCP server started (stdio transport)');
  console.error('[vibe-design] Waiting for Figma Plugin to connect...');

  // Cleanup on exit
  const shutdown = () => {
    wsTransport.close();
    relay.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('[vibe-design] Fatal error:', error);
  process.exit(1);
});
