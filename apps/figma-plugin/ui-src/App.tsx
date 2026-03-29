import { useState } from 'react';
import { usePluginStore } from './hooks/use-plugin-store';
import { AmbientGlow } from './components/AmbientGlow';
import { TabBar } from './components/TabBar';
import { DevToolbar } from './components/DevToolbar';
import { ChatPanel } from './components/ChatPanel';
import { McpPanel } from './components/McpPanel';
import { ResizeHandle } from './components/ResizeHandle';
import type { TabId } from './components/TabBar';
import { FEATURE_FLAGS } from './config';

export default function App() {
  const {
    state,
    mcpUrl,
    log,
    clearLog,
    toggleConnection,
    copyConfig,
    setCustomUrl,
  } = usePluginStore();

  const [activeTab, setActiveTab] = useState<TabId>(
    FEATURE_FLAGS.enableChat ? 'chat' : 'mcp',
  );

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <AmbientGlow status={state.status} />
      <ResizeHandle />

      <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
        <TabBar activeTab={activeTab} onTabChange={setActiveTab} />

        {/* Global DevToolbar — single instance for both Chat and MCP */}
        {state.isDevMode && (
          <div className="px-3 pt-2">
            <DevToolbar
              currentUrl={state.cloudBaseUrl}
              onApply={setCustomUrl}
              token={state.currentToken}
              log={log}
            />
          </div>
        )}

        {FEATURE_FLAGS.enableChat && activeTab === 'chat' ? (
          <ChatPanel
            token={state.currentToken}
            baseUrl={state.cloudBaseUrl}
          />
        ) : (
          <McpPanel
            state={state}
            mcpUrl={mcpUrl}
            onToggleConnection={toggleConnection}
            onCopyConfig={copyConfig}
            onClearLog={clearLog}
          />
        )}
      </div>
    </div>
  );
}
