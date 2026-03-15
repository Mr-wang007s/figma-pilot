import { startRelay } from '@vibe-design/relay';
import { DEFAULT_RELAY_PORT, VERSION } from '@vibe-design/shared';

/**
 * Standalone relay entry point for local mode.
 *
 * Start this FIRST, then:
 * 1. Figma Plugin connects via WebSocket
 * 2. AI editor starts the MCP server (index.ts) which also connects here
 */
const port = parseInt(process.env.VIBE_DESIGN_PORT || String(DEFAULT_RELAY_PORT), 10);

console.error(`[vibe-design] v${VERSION} — starting relay on port ${port}...`);

startRelay(port).then((relay) => {
  console.error(`[vibe-design] Relay ready on ws://localhost:${relay.port}`);
  console.error('[vibe-design] Waiting for Figma Plugin and MCP server to connect...');

  process.on('SIGINT', () => {
    console.error('[vibe-design] Relay shutting down...');
    relay.close();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.error('[vibe-design] Relay shutting down...');
    relay.close();
    process.exit(0);
  });
}).catch((err) => {
  console.error('[vibe-design] Fatal error:', err);
  process.exit(1);
});
