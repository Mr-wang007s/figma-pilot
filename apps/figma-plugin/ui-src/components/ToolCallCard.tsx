import { useState } from 'react';
import { ChevronDown, ChevronUp, CheckCircle, XCircle, Loader, Clock, ZoomIn, X } from 'lucide-react';
import type { ToolCallStatus } from '@vibe-design/shared';

interface ToolCallCardProps {
  name: string;
  arguments: unknown;
  status: ToolCallStatus;
  duration?: number;
  result?: string;
  error?: string;
  screenshotBase64?: string;
}

const statusConfig: Record<ToolCallStatus, {
  icon: typeof CheckCircle;
  color: string;
  bgColor: string;
  label: string;
}> = {
  pending: { icon: Clock, color: 'text-zinc-500', bgColor: 'bg-zinc-800/60', label: 'Pending' },
  running: { icon: Loader, color: 'text-blue-400', bgColor: 'bg-blue-500/10', label: 'Running' },
  success: { icon: CheckCircle, color: 'text-emerald-400', bgColor: 'bg-emerald-500/10', label: 'Done' },
  error: { icon: XCircle, color: 'text-red-400', bgColor: 'bg-red-500/10', label: 'Error' },
};

export function ToolCallCard({ name, arguments: args, status, duration, result, error, screenshotBase64 }: ToolCallCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEnlarged, setIsEnlarged] = useState(false);
  const config = statusConfig[status];
  const Icon = config.icon;

  // Build a brief arguments summary
  const argSummary = (() => {
    if (!args) return '';
    try {
      const obj = typeof args === 'string' ? JSON.parse(args) : args;
      const keys = Object.keys(obj as Record<string, unknown>);
      return keys.slice(0, 3).join(', ') + (keys.length > 3 ? `… +${keys.length - 3}` : '');
    } catch {
      return String(args).substring(0, 50);
    }
  })();

  const imageSrc = screenshotBase64
    ? (screenshotBase64.startsWith('data:') ? screenshotBase64 : `data:image/png;base64,${screenshotBase64}`)
    : undefined;

  return (
    <>
      <div className={`my-1 ml-2 rounded-lg border border-zinc-800/50 ${config.bgColor} overflow-hidden`}>
        {/* Header */}
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left"
        >
          <Icon
            size={12}
            className={`shrink-0 ${config.color} ${status === 'running' ? 'animate-spin' : ''}`}
          />
          <span className="flex-1 truncate font-mono text-[10px] font-medium text-zinc-300">
            {name}
          </span>
          {duration !== undefined && (
            <span className="shrink-0 font-mono text-[9px] text-zinc-600">
              {duration}ms
            </span>
          )}
          {argSummary && !isExpanded && (
            <span className="max-w-[100px] truncate text-[9px] text-zinc-600">
              {argSummary}
            </span>
          )}
          {isExpanded ? (
            <ChevronUp size={10} className="shrink-0 text-zinc-600" />
          ) : (
            <ChevronDown size={10} className="shrink-0 text-zinc-600" />
          )}
        </button>

        {/* Screenshot preview (always visible when available) */}
        {imageSrc && (
          <div className="px-2 pb-2">
            <button
              onClick={() => setIsEnlarged(true)}
              className="group relative block w-full overflow-hidden rounded-md border border-zinc-700/40"
            >
              <img
                src={imageSrc}
                alt={`Screenshot from ${name}`}
                className="w-full object-contain"
                style={{ maxHeight: 160 }}
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/30 group-hover:opacity-100">
                <ZoomIn size={18} className="text-white" />
              </div>
            </button>
          </div>
        )}

        {/* Expanded details */}
        {isExpanded && (
          <div className="border-t border-zinc-800/50 px-2.5 py-2">
            {/* Arguments */}
            {args && (
              <div className="mb-2">
                <span className="text-[9px] font-medium uppercase tracking-wider text-zinc-600">
                  Arguments
                </span>
                <pre className="custom-scroll mt-1 max-h-[120px] overflow-auto rounded bg-zinc-900/60 p-2 font-mono text-[9px] text-zinc-400">
                  {typeof args === 'string' ? args : JSON.stringify(args, null, 2)}
                </pre>
              </div>
            )}

            {/* Result */}
            {result && (
              <div>
                <span className="text-[9px] font-medium uppercase tracking-wider text-zinc-600">
                  Result
                </span>
                <pre className="custom-scroll mt-1 max-h-[80px] overflow-auto rounded bg-zinc-900/60 p-2 font-mono text-[9px] text-emerald-400/80">
                  {result}
                </pre>
              </div>
            )}

            {/* Error */}
            {error && (
              <div>
                <span className="text-[9px] font-medium uppercase tracking-wider text-zinc-600">
                  Error
                </span>
                <pre className="custom-scroll mt-1 max-h-[80px] overflow-auto rounded bg-zinc-900/60 p-2 font-mono text-[9px] text-red-400/80">
                  {error}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lightbox overlay */}
      {isEnlarged && imageSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
          onClick={() => setIsEnlarged(false)}
        >
          <button
            onClick={() => setIsEnlarged(false)}
            className="absolute right-3 top-3 rounded-full bg-zinc-800 p-1.5 text-zinc-400 hover:text-white"
          >
            <X size={14} />
          </button>
          <img
            src={imageSrc}
            alt={`Full-size screenshot from ${name}`}
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
