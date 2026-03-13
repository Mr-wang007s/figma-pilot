import { spawn, execSync, ChildProcess } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { watch } from 'fs';
import { createConnection } from 'net';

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
      shell: true,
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

/** Check if a port is in use by attempting a TCP connection */
function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const conn = createConnection({ port, host: '127.0.0.1' });
    conn.on('connect', () => { conn.destroy(); resolve(true); });
    conn.on('error', () => { resolve(false); });
    // Timeout after 500ms — treat as not in use
    conn.setTimeout(500, () => { conn.destroy(); resolve(false); });
  });
}

/** Find the PID occupying a port and kill it (Windows) */
function killPortOccupier(port: number): boolean {
  try {
    const output = execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, {
      encoding: 'utf-8',
      timeout: 5000,
    });
    // Parse PID from netstat output (last column)
    const pids = new Set<string>();
    for (const line of output.trim().split('\n')) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && /^\d+$/.test(pid) && pid !== '0') pids.add(pid);
    }
    if (pids.size === 0) return false;

    for (const pid of pids) {
      log('relay', `Killing process PID ${pid} occupying port ${port}...`);
      try {
        execSync(`taskkill /F /PID ${pid}`, { encoding: 'utf-8', timeout: 5000 });
        log('relay', `Process ${pid} killed successfully`);
      } catch {
        // On non-Windows, try SIGKILL
        try {
          process.kill(parseInt(pid, 10), 'SIGKILL');
          log('relay', `Process ${pid} killed via SIGKILL`);
        } catch {
          log('relay', `Failed to kill process ${pid} — you may need to do it manually`);
          return false;
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

async function startRelay() {
  if (relayProcess) {
    log('relay', 'Stopping previous relay...');
    relayProcess.kill('SIGTERM');
    relayProcess = null;
    // Give it a moment to release the port
    await new Promise((r) => setTimeout(r, 500));
  }

  // Check if port is already in use
  const portNum = parseInt(PORT, 10);
  if (await isPortInUse(portNum)) {
    log('relay', `⚠ Port ${PORT} is already in use — attempting to free it...`);
    const killed = killPortOccupier(portNum);
    if (killed) {
      // Wait for port to be released
      await new Promise((r) => setTimeout(r, 1000));
      if (await isPortInUse(portNum)) {
        log('relay', `Port ${PORT} is still in use after kill attempt. Retrying in 2s...`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    } else {
      log('relay', `Could not auto-free port ${PORT}. Trying to start anyway...`);
    }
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
      await startRelay();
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
    await startRelay();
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
