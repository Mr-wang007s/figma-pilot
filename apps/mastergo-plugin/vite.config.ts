import { resolve } from 'path';
import { readFileSync } from 'fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { vitePluginCopy } from '../figma-plugin/plugins/vite-plugin-copy';
import { vitePluginRenameHtml } from '../figma-plugin/plugins/vite-plugin-rename-html';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf-8'));

/**
 * Vite config for MasterGo plugin — builds UI from shared figma-plugin/ui-src.
 *
 * Output: dist/ui.html (all CSS/JS inlined into a single file)
 * Also copies manifest.json into dist/.
 *
 * code.ts is built separately via esbuild (scripts/build-code.js).
 */
export default defineConfig(({ mode }) => {
  const isDev = mode === 'development' || !!process.env.WATCH;

  // Use figma-plugin as the root to share ui-src and index.html
  const figmaPluginDir = resolve(__dirname, '../figma-plugin');
  const mastergoPluginDir = resolve(__dirname);

  return {
    root: figmaPluginDir,
    define: {
      __DEV_MODE__: JSON.stringify(isDev),
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
      react(),
      viteSingleFile(),
      vitePluginRenameHtml(),
      vitePluginCopy([
        {
          src: resolve(mastergoPluginDir, 'manifest.json'),
          dest: resolve(mastergoPluginDir, 'dist'),
        },
      ]),
    ],
    build: {
      target: 'esnext',
      assetsInlineLimit: 100000000,
      chunkSizeWarningLimit: 100000000,
      cssCodeSplit: false,
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
      outDir: resolve(mastergoPluginDir, 'dist'),
      emptyOutDir: false,
    },
    resolve: {
      alias: {
        '@ui': resolve(figmaPluginDir, './ui-src'),
      },
    },
  };
});
