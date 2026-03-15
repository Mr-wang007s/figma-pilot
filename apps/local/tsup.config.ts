import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/relay.ts'],
  format: ['esm'],
  target: 'node18',
  platform: 'node',
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  outDir: 'dist',
  banner: { js: '#!/usr/bin/env node' },
  external: [
    '@vibe-design/shared',
    '@vibe-design/relay',
    '@vibe-design/mcp-server',
    '@modelcontextprotocol/sdk',
    'ws',
    'zod',
  ],
});
