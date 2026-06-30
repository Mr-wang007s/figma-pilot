import { defineConfig } from 'vite';
import { resolve } from 'path';
import { copyFileSync, mkdirSync } from 'fs';
import figmaHtmlPlugin from './scripts/vite-plugin-figma-html.js';

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development';

  return {
    build: {
      // Build the main plugin code (sandbox entry)
      lib: {
        entry: resolve(__dirname, 'src/code.ts'),
        formats: ['iife'],
        name: 'DesignPilotPlugin',
        fileName: () => 'code.js',
      },
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: isDev ? 'inline' : false,
      minify: isDev ? false : 'esbuild',
      target: 'es2017',
      rollupOptions: {
        output: {
          // No code splitting — Figma requires a single file
          inlineDynamicImports: true,
          // Ensure no external dependencies leak
          manualChunks: undefined,
        },
      },
    },

    plugins: [
      // Inline ui.html as a self-contained file
      figmaHtmlPlugin({
        input: 'src/ui.html',
        output: 'ui.html',
      }),

      // Copy manifest.json to dist after build
      {
        name: 'copy-manifest',
        closeBundle() {
          const distDir = resolve(__dirname, 'dist');
          mkdirSync(distDir, { recursive: true });
          copyFileSync(
            resolve(__dirname, 'manifest.json'),
            resolve(distDir, 'manifest.json')
          );
          console.log('✓ manifest.json copied to dist/');
        },
      },
    ],

    // Figma sandbox is browser-like but has no DOM
    define: {
      'process.env.NODE_ENV': JSON.stringify(isDev ? 'development' : 'production'),
    },
  };
});
