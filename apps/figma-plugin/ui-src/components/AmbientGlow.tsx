import type { ConnectionStatus } from '../hooks/use-plugin-store';

interface AmbientGlowProps {
  status: ConnectionStatus;
}

const glowStyles: Record<ConnectionStatus, string> = {
  disconnected: 'w-[200px] h-[120px] opacity-40 bg-[radial-gradient(ellipse,rgba(248,113,113,0.1)_0%,transparent_70%)]',
  connected: 'w-[240px] h-[140px] opacity-100 animate-glow-breathe bg-[radial-gradient(ellipse,rgba(52,211,153,0.25)_0%,transparent_70%)]',
  reconnecting: 'w-[200px] h-[120px] opacity-80 animate-glow-pulse bg-[radial-gradient(ellipse,rgba(251,191,36,0.15)_0%,transparent_70%)]',
};

export function AmbientGlow({ status }: AmbientGlowProps) {
  return (
    <div
      className={`pointer-events-none absolute -top-[60px] left-1/2 -translate-x-1/2 rounded-full blur-[30px] transition-all duration-700 ${glowStyles[status]}`}
    />
  );
}
