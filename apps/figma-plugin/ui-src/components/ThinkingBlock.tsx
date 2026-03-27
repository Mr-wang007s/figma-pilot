import { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronRight, ChevronDown, Sparkles } from 'lucide-react';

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
 * - Thinking complete: collapsed, shows "Thought for Xs", click to expand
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

  // Elapsed timer for live thinking
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!isThinking) {
      setElapsed(0);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isThinking]);

  const durationText = useMemo(() => {
    if (isThinking) return elapsed > 0 ? `${elapsed}s` : '';
    if (duration) return `${(duration / 1000).toFixed(1)}s`;
    return '';
  }, [isThinking, elapsed, duration]);

  if (!content && !isThinking) return null;

  return (
    <div className="mb-2">
      {/* Header — clickable toggle */}
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        className="group flex items-center gap-1.5 px-1 py-1 text-left transition-colors hover:opacity-80"
      >
        {isExpanded ? (
          <ChevronDown size={12} className="shrink-0 text-zinc-500" />
        ) : (
          <ChevronRight size={12} className="shrink-0 text-zinc-500" />
        )}
        <Sparkles
          size={12}
          className={`shrink-0 ${isThinking ? 'text-violet-400 animate-pulse' : 'text-zinc-500'}`}
        />
        <span className="text-[11px] text-zinc-400">
          {isThinking ? (
            <>
              正在思考
              {durationText && <span className="ml-1 text-zinc-500">({durationText})</span>}
              <span className="ml-0.5 inline-block animate-pulse text-violet-400">...</span>
            </>
          ) : (
            <>
              思考了 {durationText}
            </>
          )}
        </span>
      </button>

      {/* Content — expandable with left border accent */}
      {isExpanded && (
        <div
          ref={contentRef}
          className="custom-scroll ml-3 max-h-48 overflow-y-auto border-l-2 border-zinc-700/60 pl-3 py-1.5"
        >
          <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-500">
            {content}
            {isThinking && (
              <span className="inline-block animate-pulse text-violet-400">▌</span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
