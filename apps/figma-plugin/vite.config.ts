import { resolve } from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { vitePluginCopy } from './plugins/vite-plugin-copy';
import { vitePluginRenameHtml } from './plugins/vite-plugin-rename-html';

/**
 * Vite production config — builds UI only.
 *
 * Output: dist/ui.html (all CSS/JS inlined into a single file, Figma requirement)
 * Also copies manifest.json into dist/.
 *
 * code.ts is built separately via esbuild (scripts/build-code.js).
 */
export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    // Rename index.html → ui.html (Figma expects "ui.html" per manifest)
    vitePluginRenameHtml(),
    // Copy manifest.json to dist/
    vitePluginCopy([
      {
        src: resolve(__dirname, 'manifest.json'),
        dest: resolve(__dirname, 'dist'),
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
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: false,
  },
  resolve: {
    alias: {
      '@ui': resolve(__dirname, './ui-src'),
    },
  },
});
