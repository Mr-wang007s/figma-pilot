/**
 * @vibe-design/plugin-tests — entry point.
 *
 * Exports runAllTests() and all shared types.
 * The caller provides a Transport implementation and a logger.
 */

export type {
  Transport,
  CommandResponse,
  TestLogger,
  TestResult,
  TestCase,
  E2EStep,
  StepFn,
  RunOptions,
} from './types.js';

export { summarizeData, cmdTest, genId, errorMsg, runTests } from './helpers.js';
export { e2eTest, collectNodeIds, cleanupNodes } from './e2e-helpers.js';

import type { Transport, TestLogger, RunOptions } from './types.js';
import { runTests } from './helpers.js';
import { l1Tests } from './tests/l1-direct.js';
import { l2Tests } from './tests/l2-commands.js';
import { e2eLogoTests } from './tests/e2e-logo.js';
import { e2eDashboardTests } from './tests/e2e-dashboard.js';
import { e2ePosterTests } from './tests/e2e-poster.js';
import { e2eAuditTests } from './tests/e2e-audit.js';
import { e2eTokenTests } from './tests/e2e-tokens.js';

const e2eTests = [
  ...e2eLogoTests,
  ...e2eDashboardTests,
  ...e2ePosterTests,
  ...e2eAuditTests,
  ...e2eTokenTests,
];

/**
 * Run all plugin API tests — L1 direct, L2 command pipeline, and E2E workflows.
 *
 * @param options.skipCleanup  When true, E2E tests keep created nodes for manual inspection.
 */
export async function runAllTests(
  transport: Transport,
  logger: TestLogger,
  options?: RunOptions,
): Promise<void> {
  const l1Count = l1Tests.length;
  const l2Count = l2Tests.length;
  const e2eCount = e2eTests.length;
  const total = l1Count + l2Count + e2eCount;

  logger.log('━━━ PLUGIN API TEST START ━━━', 'separator');
  logger.log(`Tests: ${total} (${l1Count} direct + ${l2Count} commands + ${e2eCount} e2e)`, 'detail');
  if (options?.skipCleanup) {
    logger.log('⚠ Cleanup disabled — E2E test nodes will be kept on canvas', 'detail');
  }

  const allTests = [...l1Tests, ...l2Tests, ...e2eTests];
  const { passed, failed } = await runTests(allTests, transport, logger, options);

  logger.log('━━━ PLUGIN API TEST COMPLETE ━━━', 'separator');
  logger.log(
    `Results: ${passed} passed, ${failed} failed, ${total} total`,
    failed > 0 ? 'error' : 'success',
  );
}
