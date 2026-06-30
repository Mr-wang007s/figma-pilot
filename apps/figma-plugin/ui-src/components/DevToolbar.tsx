import { useState, useCallback } from 'react';
import { ENV_CONFIG } from '../config';
import { runApiTests } from '../api-tester';

interface DevToolbarProps {
  currentUrl: string;
  onApply: (url: string) => void;
  token?: string | null;
  log?: (msg: string, cls?: string) => void;
}

const presets = [
  { key: 'production', label: 'Prod', style: 'bg-blue-500 text-white' },
  { key: 'local', label: 'Local', style: 'bg-emerald-500 text-white' },
] as const;

export function DevToolbar({ currentUrl, onApply, token, log }: DevToolbarProps) {
  const [draft, setDraft] = useState(currentUrl);
  const [isTesting, setIsTesting] = useState(false);
  const [skipCleanup, setSkipCleanup] = useState(false);
  const isDirty = draft !== currentUrl;

  const handleApply = useCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onApply(trimmed);
  }, [draft, onApply]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') handleApply();
    },
    [handleApply],
  );

  const handlePreset = useCallback(
    (key: string) => {
      const cfg = ENV_CONFIG[key];
      if (!cfg) return;
      setDraft(cfg.baseUrl);
      onApply(cfg.baseUrl);
    },
    [onApply],
  );

  const handleTestApi = useCallback(async () => {
    if (!log || isTesting) return;
    setIsTesting(true);
    try {
      await runApiTests({ log, skipCleanup });
    } finally {
      setIsTesting(false);
    }
  }, [log, isTesting, skipCleanup]);

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-subtle bg-surface-3 px-2.5 py-2 animate-slide-up">
      {/* Label row */}
      <div className="flex items-center justify-between">
        <span className="whitespace-nowrap font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-600">
          BASE URL
        </span>
        <div className="flex gap-1">
          {presets.map(({ key, label, style }) => (
            <button
              key={key}
              onClick={() => handlePreset(key)}
              className={`rounded px-2 py-0.5 text-[9px] font-semibold tracking-wide transition-all duration-200 ${
                currentUrl === ENV_CONFIG[key].baseUrl
                  ? style
                  : 'bg-surface-0 text-zinc-500 hover:bg-surface-2 hover:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
          {log && (
            <>
              <label
                className="flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[9px] text-zinc-500 transition-colors hover:text-zinc-300"
                title="Keep E2E test nodes on canvas for manual inspection"
              >
                <input
                  type="checkbox"
                  checked={skipCleanup}
                  onChange={(e) => setSkipCleanup(e.target.checked)}
                  className="h-2.5 w-2.5 accent-amber-500"
                />
                Keep
              </label>
              <button
                onClick={handleTestApi}
                disabled={isTesting}
                className={`rounded px-2 py-0.5 text-[9px] font-semibold tracking-wide transition-all duration-200 ${
                  isTesting
                    ? 'bg-amber-600 text-white animate-pulse cursor-wait'
                    : 'bg-surface-0 text-amber-400 hover:bg-amber-500/20 hover:text-amber-300'
                }`}
                title="Run API test suite"
              >
                {isTesting ? 'Testing…' : 'Test'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Input + Apply row */}
      <div className="flex gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          placeholder="https://your-server.up.railway.app"
          className="min-w-0 flex-1 rounded-md border border-subtle bg-surface-0 px-2 py-1 font-mono text-[10px] text-zinc-300 placeholder-zinc-600 outline-none transition-colors focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20"
        />
        {isDirty && (
          <button
            onClick={handleApply}
            className="shrink-0 rounded-md bg-blue-500 px-2.5 py-1 text-[10px] font-semibold text-white transition-all hover:bg-blue-400 active:scale-95"
          >
            Apply
          </button>
        )}
      </div>
    </div>
  );
}
