import { Zap, X, Info, HelpCircle } from 'lucide-react';
import type { ConnectionStatus, EditorInfo } from '../hooks/use-plugin-store';

interface ConnectionCardProps {
  status: ConnectionStatus;
  editorInfo: EditorInfo | null;
  cmdTotal: number;
  errTotal: number;
  uptime: string;
  onToggle: () => void;
  helpUrl?: string;
}

export function ConnectionCard({
  status,
  editorInfo,
  cmdTotal,
  errTotal,
  uptime,
  onToggle,
  helpUrl,
}: ConnectionCardProps) {
  const isConnected = status === 'connected';
  const isReconnecting = status === 'reconnecting';

  return (
    <section
      className="group relative overflow-hidden rounded-xl border border-subtle bg-surface-1 transition-colors duration-200 hover:border-muted animate-slide-up"
      style={{ animationDelay: '0.05s' }}
    >
      {/* Gradient top border */}
      <div className="absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-blue-500/20 to-transparent" />
      {/* Hover glow */}
      <div className="pointer-events-none absolute left-1/2 top-0 h-[60px] w-4/5 -translate-x-1/2 bg-[radial-gradient(ellipse,rgba(59,130,246,0.08)_0%,transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />

      <div className="relative flex flex-col gap-3 p-4">
        {/* Connection status and button row */}
        <div className="flex items-center gap-2">
          {/* Connect / Disconnect button */}
          <button
            onClick={onToggle}
            disabled={isReconnecting}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold tracking-wide transition-all duration-200 ${
              isConnected
                ? 'border border-signal-off/30 bg-transparent text-signal-off hover:border-signal-off hover:bg-signal-off-soft'
                : 'bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-[0_2px_12px_rgba(59,130,246,0.15)] hover:-translate-y-px hover:shadow-[0_4px_20px_rgba(59,130,246,0.25)]'
            } disabled:cursor-not-allowed disabled:opacity-35 disabled:!translate-y-0 disabled:!shadow-none active:scale-[0.98]`}
          >
            <span className="flex items-center transition-transform duration-200">
              {isConnected ? <X size={14} /> : <Zap size={14} />}
            </span>
            <span>{isConnected ? 'Disconnect' : 'Connect'}</span>
            <span className="ml-auto font-mono text-[10px] opacity-60">
              v{__APP_VERSION__}
            </span>
          </button>

          {/* Status chip */}
          <div
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider transition-all duration-300 ${
              isConnected
                ? 'bg-signal-on-soft text-signal-on'
                : isReconnecting
                  ? 'bg-signal-warn-soft text-signal-warn'
                  : 'bg-signal-off-soft text-signal-off'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full transition-all duration-300 ${
                isConnected
                  ? 'bg-signal-on shadow-[0_0_8px_rgba(52,211,153,0.4)]'
                  : isReconnecting
                    ? 'bg-signal-warn animate-dot-blink'
                    : 'bg-signal-off opacity-70'
              }`}
            />
            <span>
              {isConnected ? 'Online' : isReconnecting ? 'Reconnecting' : 'Offline'}
            </span>
          </div>
        </div>

        {/* Editor info + Help */}
        <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
          {editorInfo ? (
            <>
              <span className="text-zinc-400 font-medium">{editorInfo.editorType}</span>
              <span className="text-zinc-600">·</span>
              <span>{editorInfo.fileName}</span>
              <span className="text-zinc-600">·</span>
              <span>{editorInfo.currentPage}</span>
            </>
          ) : (
            <>
              <Info size={11} className="text-zinc-600" />
              <span>Waiting for editor info…</span>
            </>
          )}
          {helpUrl && (
            <a
              href={helpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto flex items-center gap-1 text-[10px] text-zinc-500 transition-colors hover:text-zinc-300"
              title="Help & Docs"
            >
              <HelpCircle size={12} />
              <span>Help</span>
            </a>
          )}
        </div>

        {/* Stats row */}
        <div className="flex items-center rounded-lg border border-zinc-800/50 bg-surface-0 px-3 py-2.5">
          <StatItem label="Commands" value={String(cmdTotal)} />
          <div className="mx-0 h-6 w-px shrink-0 bg-zinc-800/60" />
          <StatItem label="Errors" value={String(errTotal)} />
          <div className="mx-0 h-6 w-px shrink-0 bg-zinc-800/60" />
          <StatItem label="Uptime" value={uptime} />
        </div>
      </div>
    </section>
  );
}

function StatItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-0.5">
      <span className="font-mono text-[13px] font-bold leading-none tracking-tight text-zinc-200">
        {value}
      </span>
      <span className="text-[9px] font-medium uppercase tracking-widest text-zinc-600">
        {label}
      </span>
    </div>
  );
}
