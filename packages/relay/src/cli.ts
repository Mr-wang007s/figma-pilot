import { startRelay } from './index.js';
import { DEFAULT_RELAY_PORT } from '@vibe-design/shared';

/**
 * Standalone CLI entry point for the relay server.
 * Usage: node dist/cli.js
 */
const port = parseInt(process.env.VIBE_DESIGN_PORT || String(DEFAULT_RELAY_PORT), 10);

startRelay(port).then((relay) => {
  process.on('SIGINT', () => {
    console.error('[Relay] Shutting down...');
    relay.close();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.error('[Relay] Shutting down...');
    relay.close();
    process.exit(0);
  });
}).catch((err) => {
  console.error('[Relay] Fatal error:', err);
  process.exit(1);
});
