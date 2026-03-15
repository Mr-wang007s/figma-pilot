import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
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
    '@figma-pilot/shared',
    '@figma-pilot/relay',
    '@figma-pilot/mcp-server',
    '@modelcontextprotocol/sdk',
    'ws',
    'zod',
  ],
});
