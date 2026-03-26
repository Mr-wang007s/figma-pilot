import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronDown } from 'lucide-react';
import { PROVIDER_PRESETS } from '@vibe-design/shared';

interface ModelSelectorProps {
  value: string;
  onChange: (model: string) => void;
}

const allModels = PROVIDER_PRESETS.flatMap((p) =>
  p.models.map((m) => ({ ...m, providerName: p.name, providerId: p.id }))
);

/**
 * Compact pill-shaped model selector for the ChatInput toolbar.
 * Shows current model name, click to expand dropdown.
 */
export function ModelSelector({ value, onChange }: ModelSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentModel = allModels.find((m) => m.id === value) ?? allModels.find((m) => m.isDefault) ?? allModels[0];

  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [isOpen]);

  const handleSelect = useCallback((modelId: string) => {
    onChange(modelId);
    setIsOpen(false);
    try {
      localStorage.setItem('vibe-design-agent-model', modelId);
      // Also persist the provider so AgentService uses the right one
      const selected = allModels.find((m) => m.id === modelId);
      if (selected) localStorage.setItem('vibe-design-agent-provider', selected.providerId);
    } catch {
      // Figma sandbox may block localStorage
    }
  }, [onChange]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex items-center gap-1 rounded-full border border-zinc-700/50 bg-zinc-800/40 px-2 py-0.5 text-[9px] text-zinc-400 transition hover:border-zinc-600/50 hover:text-zinc-300"
      >
        <span className="text-[10px]">🤖</span>
        <span className="max-w-[120px] truncate">{currentModel.displayName}</span>
        <ChevronDown size={8} className={`transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute bottom-full left-0 mb-1 w-52 rounded-lg border border-zinc-700/50 bg-zinc-900 py-1 shadow-xl">
          {PROVIDER_PRESETS.map((provider) => (
            <div key={provider.id}>
              <div className="px-3 py-1 text-[8px] font-medium uppercase tracking-wider text-zinc-600">
                {provider.name}
              </div>
              {provider.models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelect(m.id)}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[10px] transition hover:bg-zinc-800/60 ${
                    m.id === value ? 'text-blue-400' : 'text-zinc-400'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${m.id === value ? 'bg-blue-400' : 'bg-transparent'}`} />
                  {m.displayName}
                  {m.isDefault && <span className="ml-auto text-[8px] text-zinc-600">默认</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
