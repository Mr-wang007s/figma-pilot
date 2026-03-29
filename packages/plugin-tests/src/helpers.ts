/**
 * Shared helper utilities for plugin tests.
 * All communication goes through the injected Transport — no browser APIs here.
 */

import type { Transport, TestCase, TestLogger, TestResult, RunOptions } from './types.js';

/* ── Generic utilities ── */

export function errorMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function genId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Summarize response data into a compact string. */
export function summarizeData(data: unknown): string {
  if (!data || typeof data !== 'object') return String(data ?? 'null');
  const obj = data as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) return '{}';

  if (obj.results && Array.isArray(obj.results)) {
    return `${obj.results.length} result(s)`;
  }
  if (obj.editorType || obj.fileName) {
    return `editor=${obj.editorType ?? '?'} file="${obj.fileName ?? '?'}"`;
  }

  return keys.slice(0, 5).join(', ') + (keys.length > 5 ? ` (+${keys.length - 5} more)` : '');
}

/* ── L2 command test factory ── */

/**
 * Factory to create a command pipeline test case.
 * Tests that the command can be sent and a response received.
 */
export function cmdTest(
  command: string,
  params: Record<string, unknown> = {},
  opts?: { allowError?: string[]; summarize?: (data: unknown) => string },
): TestCase {
  return async (transport: Transport) => {
    const name = `[L2] ${command}`;
    const start = Date.now();
    try {
      const resp = await transport.sendCommand(command, params);
      const duration = Date.now() - start;

      if (resp.success) {
        const detail = opts?.summarize
          ? opts.summarize(resp.data)
          : summarizeData(resp.data);
        return { name, passed: true, duration, detail };
      }

      const errCode = resp.error?.code ?? '';
      if (opts?.allowError?.includes(errCode)) {
        const detail = `Expected error: [${errCode}] ${resp.error?.message ?? ''}`;
        return { name, passed: true, duration, detail };
      }

      const detail = `[${errCode}] ${resp.error?.message ?? 'unknown error'}`;
      return { name, passed: false, duration, detail };
    } catch (err) {
      return { name, passed: false, duration: Date.now() - start, detail: errorMsg(err) };
    }
  };
}

/* ── Runner ── */

/**
 * Execute an array of test cases sequentially and log results.
 * Returns { passed, failed, total }.
 */
export async function runTests(
  tests: TestCase[],
  transport: Transport,
  logger: TestLogger,
  options?: RunOptions,
): Promise<{ passed: number; failed: number; total: number }> {
  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    const result = await test(transport, logger, options);
    const icon = result.passed ? '✅' : '❌';
    const status = result.passed ? 'success' : 'error';
    logger.log(`${icon} ${result.name} (${result.duration}ms)`, status);
    if (result.detail) {
      logger.log(`   ${result.detail}`, 'detail');
    }
    if (result.passed) passed++;
    else failed++;
  }

  return { passed, failed, total: tests.length };
}
