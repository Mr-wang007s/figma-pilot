import { useRef, useEffect, useState, useCallback } from 'react';
import type { ToolCallStatus } from '@vibe-design/shared';
import { ChatMessageBubble } from './ChatMessage';
import { ChatInput } from './ChatInput';
import { ToolCallCard } from './ToolCallCard';
import { ScreenshotCard } from './ScreenshotCard';
import { WelcomeScreen } from './WelcomeScreen';
import { SettingsModal } from './SettingsModal';
import { DevToolbar } from './DevToolbar';
import { useChat } from '../hooks/use-chat';
import { Loader } from 'lucide-react';

interface ChatPanelProps {
  token: string | null;
  baseUrl: string;
  isDevMode?: boolean;
}

const DEFAULT_MODEL = 'claude-sonnet-4-20250514';

const AGENT_URL_KEY = 'vibe-design-agent-base-url';

function readModel(): string {
  try {
    return localStorage.getItem('vibe-design-agent-model') ?? DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
  }
}

function readAgentUrl(): string | null {
  try {
    return localStorage.getItem(AGENT_URL_KEY);
  } catch {
    return null;
  }
}

export function ChatPanel({ token, baseUrl, isDevMode }: ChatPanelProps) {
  // In dev mode, the Agent API baseUrl can be overridden independently
  // from the global WebSocket/Token baseUrl. This allows debugging
  // the agent against localhost while keeping the Figma connection on production.
  const [agentBaseUrl, setAgentBaseUrl] = useState(() => readAgentUrl() || baseUrl);

  const handleAgentUrlChange = useCallback((url: string) => {
    setAgentBaseUrl(url);
    try { localStorage.setItem(AGENT_URL_KEY, url); } catch { /* ignore */ }
  }, []);

  // When global baseUrl changes (e.g. env switch from MCP panel), sync if no override
  useEffect(() => {
    if (!readAgentUrl()) {
      setAgentBaseUrl(baseUrl);
    }
  }, [baseUrl]);

  const {
    messages,
    toolCalls,
    screenshots,
    layoutVerifications,
    isStreaming,
    isGatheringContext,
    thinkingContent,
    isThinking,
    turnInfo,
    sendMessage,
    stopGeneration,
  } = useChat({ token, baseUrl: agentBaseUrl });

  const scrollRef = useRef<HTMLDivElement>(null);
  const hasToken = !!token;

  // Model state
  const [currentModel, setCurrentModel] = useState(readModel);

  // Settings modal
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const handleModelChange = useCallback((model: string) => {
    setCurrentModel(model);
  }, []);

  const handleOpenSettings = useCallback(() => {
    setIsSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  // Auto-scroll to bottom on new messages or streaming
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, toolCalls, screenshots, layoutVerifications, isStreaming, thinkingContent]);

  const hasMessages = messages.length > 0;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Message area */}
      <div
        ref={scrollRef}
        className="custom-scroll flex flex-1 flex-col gap-2 overflow-y-auto p-3"
      >
        {isDevMode && (
          <DevToolbar currentUrl={agentBaseUrl} onApply={handleAgentUrlChange} />
        )}

        {!hasMessages && !isStreaming ? (
          <WelcomeScreen isConnected={hasToken} />
        ) : (
          <>
            {messages.map((msg, idx) => {
              // Determine if this is the last assistant message and currently thinking
              const isLastAssistant = msg.role === 'assistant' && idx === messages.length - 1;
              const showThinking = isLastAssistant && isThinking;

              return (
                <div key={idx}>
                  <ChatMessageBubble
                    message={{
                      ...msg,
                      thinking: isLastAssistant && thinkingContent ? thinkingContent : msg.thinking,
                    }}
                    isThinking={showThinking}
                  />
                  {/* Show tool calls that belong to this message */}
                  {msg.role === 'assistant' && toolCalls
                    .filter((tc) => tc.afterMessageIndex === idx)
                    .map((tc) => (
                      <ToolCallCard
                        key={tc.id}
                        name={tc.name}
                        arguments={tc.arguments}
                        status={tc.status as ToolCallStatus}
                        duration={tc.duration}
                        result={tc.result}
                        error={tc.error}
                      />
                    ))}
                  {/* Show verification screenshots that belong to this message */}
                  {msg.role === 'assistant' && screenshots
                    .filter((s) => s.afterMessageIndex === idx)
                    .map((s, sIdx) => {
                      const matchingLayout = layoutVerifications.find(
                        (lv) => lv.afterMessageIndex === idx,
                      );
                      return (
                        <ScreenshotCard
                          key={`screenshot-${idx}-${sIdx}`}
                          base64={s.base64}
                          nodeId={s.nodeId}
                          analysis={s.analysis}
                          layoutProblems={matchingLayout?.problems}
                        />
                      );
                    })}
                </div>
              );
            })}

            {/* Context gathering indicator */}
            {isGatheringContext && (
              <div className="flex items-center gap-1.5 px-1 py-1">
                <Loader size={10} className="animate-spin text-violet-400" />
                <span className="text-[10px] text-zinc-500">Gathering editor context…</span>
              </div>
            )}

            {/* Streaming indicator + Turn info */}
            {isStreaming && hasMessages && messages[messages.length - 1].role === 'assistant' && (
              <div className="flex items-center gap-2 px-1">
                <div className="flex gap-0.5">
                  <span className="h-1 w-1 animate-bounce rounded-full bg-blue-400" style={{ animationDelay: '0ms' }} />
                  <span className="h-1 w-1 animate-bounce rounded-full bg-blue-400" style={{ animationDelay: '150ms' }} />
                  <span className="h-1 w-1 animate-bounce rounded-full bg-blue-400" style={{ animationDelay: '300ms' }} />
                </div>
                {turnInfo && (
                  <span className="text-[9px] font-mono text-zinc-600">
                    Turn {turnInfo.current}/{turnInfo.max}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Input area */}
      <ChatInput
        onSend={sendMessage}
        onStop={stopGeneration}
        isStreaming={isStreaming}
        disabled={!token}
        placeholder={
          !token
            ? 'Waiting for token…'
            : 'Describe your design task…'
        }
        currentModel={currentModel}
        onModelChange={handleModelChange}
        onOpenSettings={handleOpenSettings}
      />

      {/* Settings modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={handleCloseSettings}
        isConnected={hasToken}
        currentModel={currentModel}
        onModelChange={handleModelChange}
      />
    </div>
  );
}
