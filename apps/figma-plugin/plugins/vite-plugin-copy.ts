import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';

interface CopyItem {
  /** Source file or directory path */
  src: string | string[];
  /** Destination directory path */
  dest: string;
  /** Optional output file name (defaults to basename of src) */
  name?: string;
}

async function ensureDir(dirPath: string): Promise<void> {
  await fsPromises.mkdir(dirPath, { recursive: true });
}

async function copyDir(src: string, dest: string): Promise<void> {
  const entries = fs.readdirSync(src);
  for (const entry of entries) {
    const srcFull = path.join(src, entry);
    const destFull = path.join(dest, entry);
    if (fs.lstatSync(srcFull).isDirectory()) {
      await ensureDir(destFull);
      await copyDir(srcFull, destFull);
    } else {
      fs.copyFileSync(srcFull, destFull);
    }
  }
}

/**
 * Vite plugin to copy files/directories after build.
 * Used to copy manifest.json and built ui.html to the final dist directory.
 */
export function vitePluginCopy(copyList: CopyItem[]): Plugin {
  return {
    name: 'vite-plugin-copy',
    apply: 'build',
    async closeBundle() {
      if (!Array.isArray(copyList)) return;

      for (const { src, dest, name } of copyList) {
        await ensureDir(dest);
        if (Array.isArray(src)) {
          for (const s of src) {
            fs.copyFileSync(s, path.join(dest, name || path.basename(s)));
          }
        } else {
          if (fs.lstatSync(src).isDirectory()) {
            await copyDir(src, dest);
          } else {
            fs.copyFileSync(src, path.join(dest, name || path.basename(src)));
          }
        }
      }
    },
  };
}
