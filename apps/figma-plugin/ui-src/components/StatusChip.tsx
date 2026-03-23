import type { ConnectionStatus } from '../hooks/use-plugin-store';

interface StatusChipProps {
  status: ConnectionStatus;
}

const statusConfig: Record<ConnectionStatus, { label: string; dotClass: string; chipClass: string }> = {
  connected: {
    label: 'Online',
    dotClass: 'bg-signal-on shadow-[0_0_8px_rgba(52,211,153,0.4)]',
    chipClass: 'bg-signal-on-soft text-signal-on',
  },
  disconnected: {
    label: 'Offline',
    dotClass: 'bg-signal-off opacity-70',
    chipClass: 'bg-signal-off-soft text-signal-off',
  },
  reconnecting: {
    label: 'Reconnecting',
    dotClass: 'bg-signal-warn animate-dot-blink',
    chipClass: 'bg-signal-warn-soft text-signal-warn',
  },
};

export function StatusChip({ status }: StatusChipProps) {
  const config = statusConfig[status];

  return (
    <div
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider transition-all duration-300 ${config.chipClass}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full transition-all duration-300 ${config.dotClass}`} />
      <span>{config.label}</span>
    </div>
  );
}
