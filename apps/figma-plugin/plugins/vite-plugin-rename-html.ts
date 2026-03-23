import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/**
 * Vite plugin to rename the output index.html → ui.html.
 *
 * Figma expects the UI file to be named "ui.html" (as specified in manifest.json).
 * Vite always outputs "index.html" by default. This plugin renames it after build.
 */
export function vitePluginRenameHtml(): Plugin {
  let outDir = '';

  return {
    name: 'vite-plugin-rename-html',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const src = path.join(outDir, 'index.html');
      const dest = path.join(outDir, 'ui.html');

      if (fs.existsSync(src)) {
        // Remove old ui.html if it exists
        if (fs.existsSync(dest)) {
          fs.unlinkSync(dest);
        }
        fs.renameSync(src, dest);
        console.log('[vite-plugin-rename-html] index.html → ui.html');
      }
    },
  };
}
