import { useState, useRef, useEffect } from 'react';
import { ChevronRight, ChevronDown, Brain } from 'lucide-react';

interface ThinkingBlockProps {
  content: string;
  isThinking: boolean;
  duration?: number;
}

/**
 * AI thinking process visualization component.
 *
 * Two states:
 * - Thinking in progress: expanded, shows streaming thinking content + typing cursor
 * - Thinking complete: collapsed, shows "🧠 Thought for Xs", click to expand
 */
export function ThinkingBlock({ content, isThinking, duration }: ThinkingBlockProps) {
  const [isExpanded, setIsExpanded] = useState(isThinking);
  const contentRef = useRef<HTMLDivElement>(null);

  // Auto-expand when thinking starts, auto-collapse when done
  useEffect(() => {
    if (isThinking) {
      setIsExpanded(true);
    } else if (content) {
      setIsExpanded(false);
    }
  }, [isThinking, content]);

  // Auto-scroll content div while streaming
  useEffect(() => {
    if (isThinking && contentRef.current) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  }, [isThinking, content]);

  if (!content && !isThinking) return null;

  const durationText = duration ? `${(duration / 1000).toFixed(1)}s` : '';

  return (
    <div className="mb-1.5 rounded-lg border border-zinc-800/50 bg-zinc-900/40">
      {/* Header — clickable toggle */}
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left"
      >
        {isExpanded ? (
          <ChevronDown size={10} className="shrink-0 text-zinc-500" />
        ) : (
          <ChevronRight size={10} className="shrink-0 text-zinc-500" />
        )}
        <Brain size={10} className={`shrink-0 ${isThinking ? 'text-violet-400 animate-pulse' : 'text-zinc-500'}`} />
        <span className="text-[10px] text-zinc-400">
          {isThinking ? '正在思考...' : `思考了 ${durationText}`}
        </span>
      </button>

      {/* Content — expandable */}
      <div
        className="overflow-hidden transition-all duration-200"
        style={{ maxHeight: isExpanded ? '160px' : '0' }}
      >
        <div
          ref={contentRef}
          className="max-h-40 overflow-y-auto border-t border-zinc-800/30 px-2.5 py-2"
        >
          <p className="whitespace-pre-wrap text-[10px] leading-relaxed text-zinc-500">
            {content}
            {isThinking && <span className="inline-block animate-pulse text-violet-400">▌</span>}
          </p>
        </div>
      </div>
    </div>
  );
}
