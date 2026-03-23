import { ENV_CONFIG } from '../config';

interface EnvSelectorProps {
  currentEnv: string;
  onSwitch: (env: string) => void;
}

const envs = Object.entries(ENV_CONFIG).map(([key, cfg]) => ({
  key,
  label: key === 'production' ? 'Prod' : key === 'development' ? 'Dev' : cfg.label,
}));

function getActiveStyle(key: string): string {
  if (key === 'local') return 'bg-emerald-500 text-white shadow-[0_1px_6px_rgba(16,185,129,0.2)]';
  if (key === 'development') return 'bg-signal-warn text-surface-0 shadow-[0_1px_6px_rgba(251,191,36,0.2)]';
  return 'bg-blue-500 text-white shadow-[0_1px_6px_rgba(59,130,246,0.2)]';
}

export function EnvSelector({ currentEnv, onSwitch }: EnvSelectorProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-subtle bg-surface-3 px-2.5 py-1.5 animate-slide-up">
      <span className="whitespace-nowrap font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-600">
        ENV
      </span>
      <div className="flex flex-1 gap-0.5 rounded-md bg-surface-0 p-0.5">
        {envs.map(({ key, label }) => {
          const isActive = currentEnv === key;
          return (
            <button
              key={key}
              onClick={() => onSwitch(key)}
              className={`flex-1 rounded px-2 py-1 text-center text-[10px] font-semibold tracking-wide transition-all duration-200 ${
                isActive
                  ? getActiveStyle(key)
                  : 'text-zinc-500 hover:bg-surface-2 hover:text-zinc-400'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
