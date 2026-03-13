import { build } from 'esbuild';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

async function buildPlugin() {
  try {
    await build({
      entryPoints: [resolve(root, 'src/plugin/code.ts')],
      bundle: true,
      outfile: resolve(root, 'dist/plugin/code.js'),
      format: 'iife',
      target: 'es2017',
      platform: 'browser',
      sourcemap: false,
      minify: false,
      define: {
        'process.env.NODE_ENV': '"production"',
      },
    });
    console.log('Plugin code.js built successfully');

    // Copy ui.html and manifest.json to dist/plugin/
    const { copyFileSync, mkdirSync } = await import('fs');
    const pluginDist = resolve(root, 'dist/plugin');
    mkdirSync(pluginDist, { recursive: true });
    copyFileSync(
      resolve(root, 'src/plugin/ui.html'),
      resolve(pluginDist, 'ui.html')
    );
    copyFileSync(
      resolve(root, 'src/plugin/manifest.json'),
      resolve(pluginDist, 'manifest.json')
    );
    console.log('Plugin assets copied successfully');
  } catch (error) {
    console.error('Plugin build failed:', error);
    process.exit(1);
  }
}

buildPlugin();
