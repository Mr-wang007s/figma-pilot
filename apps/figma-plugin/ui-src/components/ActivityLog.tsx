import { useEffect, useRef, memo } from 'react';
import { ScrollText, Inbox } from 'lucide-react';
import type { LogEntry } from '../hooks/use-plugin-store';

interface ActivityLogProps {
  entries: LogEntry[];
  onClear: () => void;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function ActivityLog({ entries, onClear }: ActivityLogProps) {
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [entries]);

  const isEmpty = entries.length === 0;

  return (
    <section
      className="relative flex min-h-[160px] flex-1 flex-col overflow-hidden rounded-xl border border-subtle bg-surface-1 transition-colors duration-200 hover:border-muted animate-slide-up"
      style={{ animationDelay: '0.15s' }}
    >
      {/* Gradient top border */}
      <div className="absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-blue-500/10 to-transparent" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/40 px-3 py-1.5">
        <div className="flex items-center gap-1">
          <ScrollText size={10} className="text-zinc-600" />
          <span className="text-[9px] font-semibold uppercase tracking-widest text-zinc-500">
            Activity
          </span>
          <span className="min-w-[16px] rounded-full bg-surface-3 px-1 py-px text-center font-mono text-[8px] font-bold leading-snug text-zinc-500">
            {entries.length}
          </span>
        </div>
        <button
          onClick={onClear}
          className="rounded border border-subtle px-2 py-0.5 text-[9px] font-medium text-zinc-500 transition-all duration-150 hover:border-zinc-600 hover:text-zinc-400"
        >
          Clear
        </button>
      </div>

      {/* Log body */}
      <div
        ref={logRef}
        className="custom-scroll flex-1 overflow-y-auto px-3 py-2 font-mono text-[10px] leading-relaxed"
      >
        {isEmpty ? (
          <div className="flex h-full min-h-[80px] flex-col items-center justify-center gap-1.5 text-zinc-700">
            <Inbox size={22} strokeWidth={1.2} className="opacity-40" />
            <span className="font-sans text-[11px]">No activity yet</span>
          </div>
        ) : (
          entries.map((entry) => (
            <LogEntryRow key={entry.id} entry={entry} />
          ))
        )}
      </div>
    </section>
  );
}

/* ── Memoized log entry row ── */
const LogEntryRow = memo(function LogEntryRow({ entry }: { entry: LogEntry }) {
  return (
    <div
      className={`rounded-sm px-0 py-0.5 transition-colors duration-100 hover:bg-white/[0.02] ${
        entry.cls ? `log-${entry.cls}` : 'text-zinc-500'
      }`}
    >
      <span className="mr-1.5 text-[9px] text-zinc-700">{entry.timestamp}</span>
      <span dangerouslySetInnerHTML={{ __html: escapeHtml(entry.message) }} />
    </div>
  );
});
