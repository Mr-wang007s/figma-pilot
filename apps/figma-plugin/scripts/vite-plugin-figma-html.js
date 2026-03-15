/**
 * vite-plugin-html — Inline all CSS/JS into ui.html for Figma plugin packaging.
 *
 * Figma plugins require `ui.html` to be a self-contained single file with all
 * scripts and styles inlined (no external file references allowed in the sandbox).
 *
 * This plugin:
 * 1. Reads the source `ui.html`
 * 2. Resolves <script src="..."> and <link rel="stylesheet" href="..."> tags
 * 3. Bundles and inlines them into the output HTML
 * 4. Emits the final self-contained `ui.html` to the Vite output directory
 *
 * Inspired by htmlToDesign's approach for Figma plugin builds.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';

/**
 * @param {object} [options]
 * @param {string} [options.input] - Path to the source ui.html (relative to project root)
 * @param {string} [options.output] - Output filename (default: 'ui.html')
 * @returns {import('vite').Plugin}
 */
export default function figmaHtmlPlugin(options = {}) {
  const { input = 'src/ui.html', output = 'ui.html' } = options;
  let projectRoot = '';

  return {
    name: 'vite-plugin-figma-html',
    enforce: 'post',

    configResolved(config) {
      projectRoot = config.root;
    },

    generateBundle(_outputOptions, bundle) {
      const htmlPath = resolve(projectRoot, input);
      if (!existsSync(htmlPath)) {
        this.error(`[vite-plugin-figma-html] Source HTML not found: ${htmlPath}`);
        return;
      }

      let html = readFileSync(htmlPath, 'utf-8');
      const htmlDir = dirname(htmlPath);

      // Inline <script src="..."> tags with local file references
      html = html.replace(
        /<script\s+[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
        (_match, src) => {
          // Skip external URLs
          if (/^https?:\/\//.test(src)) return _match;

          const scriptPath = resolve(htmlDir, src);
          if (existsSync(scriptPath)) {
            const content = readFileSync(scriptPath, 'utf-8');
            return `<script>${content}</script>`;
          }

          // Check if it's in the bundle output
          const bundleKey = Object.keys(bundle).find(
            (k) => k === src || k.endsWith(`/${src}`) || bundle[k].fileName === src
          );
          if (bundleKey && bundle[bundleKey].type === 'chunk') {
            const content = bundle[bundleKey].code;
            // Remove the chunk from bundle since we've inlined it
            delete bundle[bundleKey];
            return `<script>${content}</script>`;
          }

          this.warn(`[vite-plugin-figma-html] Script not found: ${src}`);
          return _match;
        }
      );

      // Inline <link rel="stylesheet" href="..."> tags
      html = html.replace(
        /<link\s+[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
        (_match, href) => {
          if (/^https?:\/\//.test(href)) return _match;

          const cssPath = resolve(htmlDir, href);
          if (existsSync(cssPath)) {
            const content = readFileSync(cssPath, 'utf-8');
            return `<style>${content}</style>`;
          }

          // Check bundle
          const bundleKey = Object.keys(bundle).find(
            (k) => k === href || k.endsWith(`/${href}`) || bundle[k].fileName === href
          );
          if (bundleKey && bundle[bundleKey].type === 'asset') {
            const content =
              typeof bundle[bundleKey].source === 'string'
                ? bundle[bundleKey].source
                : new TextDecoder().decode(bundle[bundleKey].source);
            delete bundle[bundleKey];
            return `<style>${content}</style>`;
          }

          this.warn(`[vite-plugin-figma-html] Stylesheet not found: ${href}`);
          return _match;
        }
      );

      // Emit the final self-contained ui.html
      this.emitFile({
        type: 'asset',
        fileName: output,
        source: html,
      });
    },
  };
}
