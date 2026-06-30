import { build, context } from 'esbuild';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { copyFileSync, mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const isWatch = process.argv.includes('--watch');

const esbuildConfig = {
  entryPoints: [resolve(root, 'src/code.ts')],
  bundle: true,
  outfile: resolve(root, 'dist/code.js'),
  format: 'iife',
  target: 'es2017',
  platform: 'browser',
  sourcemap: false,
  minify: false,
  define: {
    'process.env.NODE_ENV': isWatch ? '"development"' : '"production"',
  },
};

async function buildCode() {
  try {
    const pluginDist = resolve(root, 'dist');
    mkdirSync(pluginDist, { recursive: true });

    if (isWatch) {
      // Watch mode for development
      const ctx = await context(esbuildConfig);
      await ctx.watch();
      console.log('[esbuild] Watching code.ts for changes…');
    } else {
      // One-shot build for production
      await build(esbuildConfig);
      console.log('[esbuild] code.js built successfully');
    }

    // Copy manifest.json to dist/
    copyFileSync(
      resolve(root, 'manifest.json'),
      resolve(pluginDist, 'manifest.json'),
    );
    console.log('[esbuild] manifest.json copied to dist/');
  } catch (error) {
    console.error('Plugin code build failed:', error);
    process.exit(1);
  }
}

buildCode();
