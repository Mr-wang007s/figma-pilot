import { useState, useRef, useCallback, useEffect } from 'react';
import { Send, Square, Settings } from 'lucide-react';
import { ModelSelector } from './ModelSelector';

interface ChatInputProps {
  onSend: (message: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled: boolean;
  placeholder?: string;
  currentModel: string;
  onModelChange: (model: string) => void;
  onOpenSettings: () => void;
}

/**
 * Enhanced chat input with bottom toolbar.
 * Top: textarea + send/stop button
 * Bottom: ModelSelector pill + Settings button
 */
export function ChatInput({
  onSend,
  onStop,
  isStreaming,
  disabled,
  placeholder,
  currentModel,
  onModelChange,
  onOpenSettings,
}: ChatInputProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  const handleSend = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || disabled || isStreaming) return;
    onSend(trimmed);
    setValue('');
    // Reset height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [value, disabled, isStreaming, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  return (
    <div className="border-t border-zinc-800/60 p-2">
      <div className="rounded-lg border border-zinc-700/50 bg-surface-1 focus-within:border-blue-500/40">
        {/* Input area */}
        <div className="flex items-end gap-1.5 px-2 py-1.5">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={placeholder}
            rows={1}
            className="min-h-[24px] max-h-[120px] flex-1 resize-none bg-transparent text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />

          {isStreaming ? (
            <button
              onClick={onStop}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-red-500/20 text-red-400 transition-colors hover:bg-red-500/30"
              title="Stop generating"
            >
              <Square size={10} fill="currentColor" />
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!value.trim() || disabled}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-500/20 text-blue-400 transition-colors hover:bg-blue-500/30 disabled:cursor-not-allowed disabled:opacity-30"
              title="Send (Enter)"
            >
              <Send size={11} />
            </button>
          )}
        </div>

        {/* Bottom toolbar — ModelSelector + Settings */}
        <div className="flex items-center justify-between border-t border-zinc-800/30 px-2 py-1">
          <ModelSelector value={currentModel} onChange={onModelChange} />
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded p-0.5 text-zinc-600 transition hover:text-zinc-400"
            title="Settings"
          >
            <Settings size={11} />
          </button>
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between px-1">
        <span className="text-[8px] text-zinc-700">
          Enter to send · Shift+Enter for new line
        </span>
      </div>
    </div>
  );
}
