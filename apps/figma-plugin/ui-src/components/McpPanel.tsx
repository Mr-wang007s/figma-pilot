import { ConnectionCard } from './ConnectionCard';
import { McpConfigCard } from './McpConfigCard';
import { ActivityLog } from './ActivityLog';
import type { ConnectionStatus, EditorInfo, LogEntry } from '../hooks/use-mcp-connection';

interface McpPanelProps {
  state: {
    status: ConnectionStatus;
    editorInfo: EditorInfo | null;
    cmdTotal: number;
    errTotal: number;
    uptime: string;
    cloudBaseUrl: string;
    logEntries: LogEntry[];
    isCopied: boolean;
  };
  mcpUrl: string;
  onToggleConnection: () => void;
  onCopyConfig: () => void;
  onClearLog: () => void;
}

export function McpPanel({
  state,
  mcpUrl,
  onToggleConnection,
  onCopyConfig,
  onClearLog,
}: McpPanelProps) {
  return (
    <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
      <ConnectionCard
        status={state.status}
        editorInfo={state.editorInfo}
        cmdTotal={state.cmdTotal}
        errTotal={state.errTotal}
        uptime={state.uptime}
        onToggle={onToggleConnection}
      />

      <McpConfigCard
        mcpUrl={mcpUrl}
        isCopied={state.isCopied}
        onCopy={onCopyConfig}
      />

      <a
        href={`${state.cloudBaseUrl}/guide/getting-started`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700/50 bg-zinc-800/50 px-3 py-2 text-xs text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        Help &amp; Docs
      </a>

      <ActivityLog
        entries={state.logEntries}
        onClear={onClearLog}
      />
    </div>
  );
}
