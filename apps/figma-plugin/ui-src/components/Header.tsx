import { useState } from 'react';
import { Hexagon, X } from 'lucide-react';
import type { ConnectionStatus } from '../hooks/use-plugin-store';
import { StatusChip } from './StatusChip';
import { changelog } from '../changelog';

interface HeaderProps {
  status: ConnectionStatus;
}

export function Header({ status }: HeaderProps) {
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);

  return (
    <>
      <header className="flex items-center justify-between pb-1">
        <div className="flex items-center gap-2.5">
          {/* Logo */}
          <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-[0_2px_8px_rgba(59,130,246,0.25),inset_0_1px_0_rgba(255,255,255,0.15)]">
            <Hexagon size={16} strokeWidth={1.8} />
          </div>
          {/* Title */}
          <div className="flex items-baseline gap-1.5">
            <h1 className="text-[15px] font-bold leading-none tracking-tight text-zinc-100">
              Design Pilot
            </h1>
            <button
              onClick={() => setIsChangelogOpen(true)}
              className="rounded bg-zinc-800/60 px-1.5 py-0.5 font-mono text-[9px] text-zinc-500 transition-colors duration-150 hover:bg-zinc-700/60 hover:text-zinc-400"
              title="View changelog"
            >
              v{__APP_VERSION__}
            </button>
          </div>
        </div>

        <StatusChip status={status} />
      </header>

      {/* Changelog modal */}
      {isChangelogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setIsChangelogOpen(false)}
        >
          <div
            className="custom-scroll relative mx-3 max-h-[80vh] w-full max-w-sm overflow-y-auto rounded-xl border border-zinc-700/50 bg-zinc-900 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal header */}
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
                Changelog
              </h2>
              <button
                onClick={() => setIsChangelogOpen(false)}
                className="rounded p-0.5 text-zinc-600 transition-colors hover:bg-zinc-800 hover:text-zinc-400"
              >
                <X size={14} />
              </button>
            </div>

            {/* Changelog entries */}
            <div className="flex flex-col gap-3">
              {changelog.map((entry) => (
                <div key={entry.version} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[11px] font-bold text-blue-400">
                      v{entry.version}
                    </span>
                    <span className="text-[9px] text-zinc-600">
                      {entry.date}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-0.5 pl-2">
                    {entry.changes.map((change, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-1.5 text-[10px] leading-relaxed text-zinc-500"
                      >
                        <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-zinc-700" />
                        {change}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
