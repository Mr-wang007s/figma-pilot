import { Hexagon } from 'lucide-react';
import type { ConnectionStatus } from '../hooks/use-plugin-store';
import { StatusChip } from './StatusChip';

interface HeaderProps {
  status: ConnectionStatus;
}

export function Header({ status }: HeaderProps) {
  return (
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
          <span className="rounded bg-zinc-800/60 px-1.5 py-0.5 font-mono text-[9px] text-zinc-500">
            v0.1
          </span>
        </div>
      </div>

      <StatusChip status={status} />
    </header>
  );
}
