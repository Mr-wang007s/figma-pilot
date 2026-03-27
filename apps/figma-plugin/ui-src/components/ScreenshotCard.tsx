import { useState } from 'react';
import { Camera, AlertTriangle, X, ZoomIn } from 'lucide-react';
import type { LayoutProblem } from '@vibe-design/shared';

interface ScreenshotCardProps {
  base64: string;
  nodeId: string;
  analysis?: string;
  layoutProblems?: LayoutProblem[];
}

/**
 * ScreenshotCard — displays verification screenshots in the Chat UI.
 *
 * Features:
 * - Thumbnail preview with click-to-enlarge lightbox
 * - Layout problems list (if any)
 * - Agent analysis text
 */
export function ScreenshotCard({ base64, nodeId, analysis, layoutProblems }: ScreenshotCardProps) {
  const [isEnlarged, setIsEnlarged] = useState(false);
  const hasProblems = layoutProblems && layoutProblems.length > 0;

  const imageSrc = base64.startsWith('data:') ? base64 : `data:image/png;base64,${base64}`;

  return (
    <>
      <div className="my-1.5 ml-2 overflow-hidden rounded-lg border border-zinc-800/50 bg-zinc-800/30">
        {/* Header */}
        <div className="flex items-center gap-1.5 border-b border-zinc-800/50 px-2.5 py-1.5">
          <Camera size={11} className="shrink-0 text-violet-400" />
          <span className="text-[10px] font-medium text-zinc-300">Verification Screenshot</span>
          <span className="ml-auto font-mono text-[9px] text-zinc-600">{nodeId}</span>
        </div>

        {/* Thumbnail */}
        <div className="relative p-2">
          <button
            onClick={() => setIsEnlarged(true)}
            className="group relative block w-full overflow-hidden rounded-md border border-zinc-700/40"
          >
            <img
              src={imageSrc}
              alt={`Screenshot of node ${nodeId}`}
              className="w-full object-contain"
              style={{ maxHeight: 160 }}
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/30 group-hover:opacity-100">
              <ZoomIn size={18} className="text-white" />
            </div>
          </button>
        </div>

        {/* Layout problems */}
        {hasProblems && (
          <div className="border-t border-zinc-800/50 px-2.5 py-2">
            <div className="mb-1.5 flex items-center gap-1">
              <AlertTriangle size={10} className="text-amber-400" />
              <span className="text-[9px] font-medium text-amber-400">
                {layoutProblems.length} Layout Problem{layoutProblems.length > 1 ? 's' : ''}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              {layoutProblems.map((problem, idx) => (
                <div
                  key={idx}
                  className="rounded bg-amber-500/5 px-2 py-1 text-[9px] text-zinc-400"
                >
                  <span className="font-medium text-amber-300/80">{problem.type}</span>
                  {' — '}
                  <span className="text-zinc-500">{problem.nodeName}</span>
                  {': '}
                  {problem.details}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Analysis text */}
        {analysis && (
          <div className="border-t border-zinc-800/50 px-2.5 py-1.5">
            <p className="text-[9px] leading-relaxed text-zinc-500">{analysis}</p>
          </div>
        )}
      </div>

      {/* Lightbox overlay */}
      {isEnlarged && (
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
            alt={`Full-size screenshot of node ${nodeId}`}
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
