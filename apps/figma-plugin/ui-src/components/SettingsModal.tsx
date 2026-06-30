import { useEffect, useCallback } from 'react';
import { X, Wifi, WifiOff } from 'lucide-react';
import { PROVIDER_PRESETS } from '@vibe-design/shared';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isConnected: boolean;
  currentModel: string;
  onModelChange: (model: string) => void;
}

const models = PROVIDER_PRESETS[0].models;

/**
 * Settings modal — overlay dialog for model selection and connection status.
 */
export function SettingsModal({ isOpen, onClose, isConnected, currentModel, onModelChange }: SettingsModalProps) {
  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleModelSelect = useCallback((modelId: string) => {
    onModelChange(modelId);
    try {
      localStorage.setItem('vibe-design-agent-model', modelId);
    } catch {
      // Figma sandbox may block localStorage
    }
  }, [onModelChange]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-4 w-full max-w-sm rounded-xl border border-zinc-700/50 bg-zinc-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800/60 px-4 py-3">
          <h2 className="text-[13px] font-medium text-zinc-200">设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-0.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-300"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          {/* Model Selection */}
          <div className="mb-4">
            <label className="mb-2 block text-[11px] font-medium text-zinc-400">模型</label>
            <div className="space-y-1">
              {models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModelSelect(m.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition ${
                    m.id === currentModel
                      ? 'border border-blue-500/30 bg-blue-500/10 text-blue-300'
                      : 'border border-transparent text-zinc-400 hover:bg-zinc-800/60'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${m.id === currentModel ? 'bg-blue-400' : 'bg-zinc-700'}`} />
                  <span className="text-[12px]">{m.displayName}</span>
                  {m.isDefault && (
                    <span className="ml-auto rounded-full bg-zinc-800 px-1.5 py-0.5 text-[8px] text-zinc-500">默认</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Connection Status */}
          <div>
            <label className="mb-2 block text-[11px] font-medium text-zinc-400">连接状态</label>
            <div className="flex items-center gap-2 rounded-lg border border-zinc-800/50 bg-zinc-800/20 px-3 py-2.5">
              {isConnected ? (
                <Wifi size={12} className="text-green-400" />
              ) : (
                <WifiOff size={12} className="text-red-400" />
              )}
              <span className={`text-[11px] ${isConnected ? 'text-green-400' : 'text-red-400'}`}>
                {isConnected ? 'Connected to Figma' : 'Offline — Connect via Figma Plugin'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
