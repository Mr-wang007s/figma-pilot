/**
 * E2E test helpers — e2eTest factory, node ID collection, cleanup utilities.
 * All communication goes through the injected Transport.
 */

import type { Transport, TestLogger, TestCase, E2EStep, StepFn, RunOptions } from './types.js';
import { errorMsg } from './helpers.js';

/* ── Node ID utilities ── */

/** Extract all nodeIds from a BATCH_DESIGN response. */
export function collectNodeIds(data: unknown): string[] {
  if (!data || typeof data !== 'object') return [];
  const obj = data as Record<string, unknown>;
  const results = obj.results;
  if (!Array.isArray(results)) return [];
  return results
    .map((r: Record<string, unknown>) => r?.nodeId as string | undefined)
    .filter((id): id is string => !!id);
}

/**
 * Delete nodes by ID via BATCH_DESIGN D() operations.
 * Each deletion is independent — one failure doesn't block others.
 */
export async function cleanupNodes(
  ids: string[],
  transport: Transport,
  logger?: TestLogger,
): Promise<void> {
  if (ids.length === 0) return;

  // Build D() operations, batch up to 25
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += 25) {
    batches.push(ids.slice(i, i + 25));
  }

  for (const batch of batches) {
    const ops = batch.map((id) => `D("${id}")`).join('\n');
    try {
      await transport.sendCommand('BATCH_DESIGN', { operations: ops }, 10000);
    } catch (err) {
      logger?.log(`   ⚠ cleanup error: ${errorMsg(err)}`, 'detail');
    }
  }
}

/* ── E2E test factory ── */

/**
 * Factory to create a multi-step E2E test case.
 *
 * The runner receives a `step()` callback to record each step's result.
 * It returns an array of nodeIds to clean up (via BATCH_DESIGN D).
 * Cleanup runs in `finally` — even if a step throws.
 *
 * @param name  Display name like "[E2E] Logo Design"
 * @param runner  Async function that calls step() for each test step
 *                and returns nodeIds to clean up
 */
export function e2eTest(
  name: string,
  runner: (step: StepFn, transport: Transport) => Promise<string[]>,
): TestCase {
  return async (transport: Transport, logger: TestLogger, options?: RunOptions) => {
    const start = Date.now();
    const steps: E2EStep[] = [];
    let cleanupIds: string[] = [];
    let overallPassed = true;

    const step: StepFn = async (stepName, fn) => {
      try {
        const result = await fn();
        steps.push({ step: stepName, passed: result.passed, detail: result.detail });
        if (!result.passed) overallPassed = false;

        const icon = result.passed ? '  ✓' : '  ✗';
        const cls = result.passed ? 'detail' : 'error';
        logger.log(`${icon} ${stepName}`, cls);
        if (result.detail) {
          logger.log(`      ${result.detail}`, 'detail');
        }
      } catch (err) {
        const detail = errorMsg(err);
        steps.push({ step: stepName, passed: false, detail });
        overallPassed = false;
        logger.log(`  ✗ ${stepName}`, 'error');
        logger.log(`      ${detail}`, 'detail');
      }
    };

    try {
      cleanupIds = await runner(step, transport);
    } catch (err) {
      overallPassed = false;
      logger.log(`  ✗ runner error: ${errorMsg(err)}`, 'error');
    } finally {
      if (cleanupIds.length > 0) {
        if (options?.skipCleanup) {
          logger.log(`  ⏭ Cleanup skipped — ${cleanupIds.length} node(s) kept for manual inspection`, 'detail');
        } else {
          await cleanupNodes(cleanupIds, transport);
        }
      }
    }

    const duration = Date.now() - start;
    const passedCount = steps.filter((s) => s.passed).length;
    const detail = `${passedCount}/${steps.length} steps passed`;
    return { name, passed: overallPassed, duration, detail };
  };
}
