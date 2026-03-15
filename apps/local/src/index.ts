import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { startRelay } from '@figma-pilot/relay';
import { createFigmaPilotServer, getLocalTools } from '@figma-pilot/mcp-server';
import { DEFAULT_RELAY_PORT, DEFAULT_CHANNEL_ID, VERSION } from '@figma-pilot/shared';
import { WsTransport } from './ws-transport.js';

async function main() {
  const relayPort = parseInt(process.env.FIGMA_PILOT_PORT || String(DEFAULT_RELAY_PORT), 10);
  const channelId = process.env.FIGMA_PILOT_CHANNEL || DEFAULT_CHANNEL_ID;

  console.error(`[figma-pilot] v${VERSION} — local mode`);

  // 1. Start embedded relay
  console.error(`[figma-pilot] Starting embedded relay on port ${relayPort}...`);
  const relay = await startRelay(relayPort);
  console.error(`[figma-pilot] Relay ready on ws://localhost:${relay.port}`);

  // 2. Create WS transport (connects to embedded relay as "server" role)
  const wsTransport = new WsTransport(relayPort, channelId);

  // 3. Create MCP server with all tools
  const mcpServer = createFigmaPilotServer({
    tools: getLocalTools(),
    sender: wsTransport,
  });

  // 4. Connect WS transport to relay
  try {
    await wsTransport.connect();
    console.error('[figma-pilot] Transport connected to relay');
  } catch (error) {
    console.error('[figma-pilot] Warning: Could not connect to relay. Tools will fail until relay is available.');
  }

  // 5. Start MCP stdio transport
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);

  console.error('[figma-pilot] MCP server started (stdio transport)');
  console.error('[figma-pilot] Waiting for Figma Plugin to connect...');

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
  console.error('[figma-pilot] Fatal error:', error);
  process.exit(1);
});
