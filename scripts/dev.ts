import { spawn, ChildProcess } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { watch } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const srcDir = resolve(root, 'src');

const PORT = process.env.FIGMA_PILOT_PORT || '3055';

let relayProcess: ChildProcess | null = null;
let buildTimeout: ReturnType<typeof setTimeout> | null = null;

function log(tag: string, msg: string) {
  const time = new Date().toLocaleTimeString();
  console.log(`[${time}] [${tag}] ${msg}`);
}

async function build(): Promise<boolean> {
  return new Promise((resolve) => {
    log('build', 'Building...');
    const proc = spawn('npm', ['run', 'build'], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    proc.stderr?.on('data', (d) => { stderr += d.toString(); });
    proc.stdout?.on('data', (d) => { process.stdout.write(d); });

    proc.on('close', (code) => {
      if (code === 0) {
        log('build', 'Build succeeded');
        resolve(true);
      } else {
        log('build', `Build failed (exit ${code})`);
        if (stderr) console.error(stderr);
        resolve(false);
      }
    });
  });
}

function startRelay() {
  if (relayProcess) {
    log('relay', 'Stopping previous relay...');
    relayProcess.kill('SIGTERM');
    relayProcess = null;
  }

  log('relay', `Starting relay on port ${PORT}...`);
  relayProcess = spawn('node', [resolve(root, 'dist/relay/index.js')], {
    env: { ...process.env, FIGMA_PILOT_PORT: PORT },
    stdio: ['ignore', 'inherit', 'inherit'],
  });

  relayProcess.on('close', (code) => {
    if (code !== null && code !== 0) {
      log('relay', `Relay exited with code ${code}`);
    }
    relayProcess = null;
  });
}

function debouncedRebuild() {
  if (buildTimeout) clearTimeout(buildTimeout);
  buildTimeout = setTimeout(async () => {
    const ok = await build();
    if (ok) {
      startRelay();
    }
  }, 500);
}

async function main() {
  log('dev', '=== figma-pilot dev mode ===');
  log('dev', `Watching ${srcDir} for changes...`);

  const ok = await build();
  if (!ok) {
    log('dev', 'Initial build failed. Fix errors and save to retry.');
  } else {
    startRelay();
  }

  // Watch for source changes (recursive)
  watch(srcDir, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    // Skip non-source files
    if (!filename.endsWith('.ts') && !filename.endsWith('.html') && !filename.endsWith('.json')) return;
    log('watch', `Changed: ${filename}`);
    debouncedRebuild();
  });

  log('dev', '');
  log('dev', `MCP server command: node ${resolve(root, 'dist/server/index.js')}`);
  log('dev', `Relay: ws://localhost:${PORT}`);
  log('dev', 'Press Ctrl+C to stop');
}

process.on('SIGINT', () => {
  log('dev', 'Shutting down...');
  if (relayProcess) relayProcess.kill('SIGTERM');
  process.exit(0);
});

process.on('SIGTERM', () => {
  log('dev', 'Shutting down...');
  if (relayProcess) relayProcess.kill('SIGTERM');
  process.exit(0);
});

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
