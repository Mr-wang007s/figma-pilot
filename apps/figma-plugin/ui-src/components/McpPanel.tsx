import { DevToolbar } from './DevToolbar';
import { ConnectionCard } from './ConnectionCard';
import { McpConfigCard } from './McpConfigCard';
import { ActivityLog } from './ActivityLog';
import type { ConnectionStatus, EditorInfo, LogEntry } from '../hooks/use-plugin-store';

interface McpPanelProps {
  state: {
    status: ConnectionStatus;
    editorInfo: EditorInfo | null;
    cmdTotal: number;
    errTotal: number;
    uptime: string;
    isDevMode: boolean;
    cloudBaseUrl: string;
    logEntries: LogEntry[];
    isCopied: boolean;
  };
  mcpUrl: string;
  onToggleConnection: () => void;
  onCopyConfig: () => void;
  onClearLog: () => void;
  onSetCustomUrl: (url: string) => void;
}

export function McpPanel({
  state,
  mcpUrl,
  onToggleConnection,
  onCopyConfig,
  onClearLog,
  onSetCustomUrl,
}: McpPanelProps) {
  return (
    <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
      {state.isDevMode && (
        <DevToolbar
          currentUrl={state.cloudBaseUrl}
          onApply={onSetCustomUrl}
        />
      )}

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

      <ActivityLog
        entries={state.logEntries}
        onClear={onClearLog}
      />
    </div>
  );
}
