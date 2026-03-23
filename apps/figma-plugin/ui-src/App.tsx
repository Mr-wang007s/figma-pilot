import { usePluginStore } from './hooks/use-plugin-store';
import { Header } from './components/Header';
import { DevToolbar } from './components/DevToolbar';
import { ConnectionCard } from './components/ConnectionCard';
import { McpConfigCard } from './components/McpConfigCard';
import { ActivityLog } from './components/ActivityLog';
import { AmbientGlow } from './components/AmbientGlow';

export default function App() {
  const {
    state,
    mcpUrl,
    isLocalMode,
    clearLog,
    toggleConnection,
    copyConfig,
    setCustomUrl,
  } = usePluginStore();

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <AmbientGlow status={state.status} />

      <div className="relative z-10 flex flex-1 flex-col gap-2 overflow-y-auto p-3">
        <Header status={state.status} />

        {state.isDevMode && (
          <DevToolbar
            currentUrl={state.cloudBaseUrl}
            onApply={setCustomUrl}
          />
        )}

        <ConnectionCard
          status={state.status}
          editorInfo={state.editorInfo}
          cmdTotal={state.cmdTotal}
          errTotal={state.errTotal}
          uptime={state.uptime}
          onToggle={toggleConnection}
        />

        <McpConfigCard
          mcpUrl={mcpUrl}
          isCopied={state.isCopied}
          onCopy={copyConfig}
        />

        <ActivityLog
          entries={state.logEntries}
          onClear={clearLog}
        />
      </div>
    </div>
  );
}
