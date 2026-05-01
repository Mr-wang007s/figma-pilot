#!/usr/bin/env node
/**
 * Sync the two official plugin `.d.ts` files from node_modules into
 * .codebuddy/rules/api-typings/ so they are committed to the repo and
 * available as an AI "source of truth" reference.
 *
 * Run: `npm run sync:plugin-typings`
 */

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const jobs = [
  {
    name: '@mastergo/plugin-typings',
    from: 'node_modules/@mastergo/plugin-typings/dist/index.d.ts',
    to: '.codebuddy/rules/api-typings/mastergo-plugin-api.d.ts',
    pkgJson: 'node_modules/@mastergo/plugin-typings/package.json',
  },
  {
    name: '@figma/plugin-typings',
    from: 'node_modules/@figma/plugin-typings/plugin-api.d.ts',
    to: '.codebuddy/rules/api-typings/figma-plugin-api.d.ts',
    pkgJson: 'node_modules/@figma/plugin-typings/package.json',
  },
];

let hasError = false;

for (const job of jobs) {
  const src = path.join(repoRoot, job.from);
  const dst = path.join(repoRoot, job.to);
  const pkg = path.join(repoRoot, job.pkgJson);

  if (!fs.existsSync(src)) {
    console.error(`✗ ${job.name}: source not found at ${job.from}. Did you run \`npm install\`?`);
    hasError = true;
    continue;
  }

  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);

  let version = 'unknown';
  try {
    version = JSON.parse(fs.readFileSync(pkg, 'utf8')).version;
  } catch { /* ignore */ }

  const size = fs.statSync(dst).size;
  console.log(`✓ ${job.name}@${version} → ${job.to} (${(size / 1024).toFixed(1)} KB)`);
}

if (hasError) process.exit(1);

console.log('\nDone. Review diffs and commit if the rules need updating.');
console.log('See .codebuddy/rules/plugin-api-reference.md for the diff cheat sheet.');
