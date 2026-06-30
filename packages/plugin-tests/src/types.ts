/**
 * Shared type definitions for @vibe-design/plugin-tests.
 * Zero runtime dependencies — imported by all other modules.
 */

/* ── Transport (dependency injection core) ── */

/** Abstract communication layer injected by the host environment. */
export interface Transport {
  /** Send a direct message and wait for a specific response type. */
  sendDirect(
    message: Record<string, unknown>,
    responseType: string,
    timeoutMs?: number,
  ): Promise<Record<string, unknown>>;

  /** Send a ws-message command and wait for the matching response. */
  sendCommand(
    command: string,
    params?: Record<string, unknown>,
    timeoutMs?: number,
  ): Promise<CommandResponse>;

  /** Fire-and-forget message (e.g. resize). */
  postMessage(message: Record<string, unknown>): void;
}

export interface CommandResponse {
  success: boolean;
  data?: unknown;
  error?: { code: string; message: string };
}

/* ── Test infrastructure ── */

export interface TestLogger {
  log: (msg: string, cls?: string) => void;
}

/** Options passed through to all test runners. */
export interface RunOptions {
  /** When true, E2E tests will NOT delete created nodes — useful for manual inspection. */
  skipCleanup?: boolean;
}

export interface TestResult {
  name: string;
  passed: boolean;
  duration: number;
  detail?: string;
}

export type TestCase = (
  transport: Transport,
  logger: TestLogger,
  options?: RunOptions,
) => Promise<TestResult>;

/* ── E2E step types ── */

export interface E2EStep {
  step: string;
  passed: boolean;
  detail?: string;
}

export type StepFn = (
  name: string,
  fn: () => Promise<{ passed: boolean; detail?: string }>,
) => Promise<void>;
