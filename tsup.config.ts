import { defineConfig } from 'tsup';

export default defineConfig([
  {
    name: 'server',
    entry: { 'server/index': 'src/server/index.ts' },
    format: ['esm'],
    target: 'node18',
    platform: 'node',
    dts: true,
    sourcemap: true,
    clean: true,
    splitting: false,
    outDir: 'dist',
    banner: { js: '#!/usr/bin/env node' },
    external: ['@modelcontextprotocol/sdk', 'ws', 'zod'],
  },
  {
    name: 'relay',
    entry: { 'relay/index': 'src/relay/index.ts' },
    format: ['esm'],
    target: 'node18',
    platform: 'node',
    dts: true,
    sourcemap: true,
    splitting: false,
    outDir: 'dist',
    external: ['ws'],
  },
]);
