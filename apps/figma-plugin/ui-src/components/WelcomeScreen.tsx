import { DesignPilotLogo } from './DesignPilotLogo';

interface WelcomeScreenProps {
  isConnected: boolean;
}

/**
 * Welcome screen — branded landing page shown when no messages.
 * Logo + title + feature cards + connection badge.
 */
export function WelcomeScreen({ isConnected }: WelcomeScreenProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4">
      {/* Logo */}
      <DesignPilotLogo size={48} />

      {/* Title */}
      <div className="flex flex-col items-center gap-1">
        <h1 className="text-[16px] font-semibold text-zinc-200">Design Pilot</h1>
        <p className="max-w-[260px] text-center text-[12px] leading-relaxed text-zinc-500">
          描述你的设计意图，我来帮你在 Figma 中实现
        </p>
      </div>

      {/* Feature card */}
      <div className="w-full max-w-[280px] rounded-xl border border-zinc-800/50 bg-white/[0.02] px-4 py-3">
        <p className="mb-2 text-[11px] font-medium text-zinc-300">✨ 我能做什么</p>
        <ul className="space-y-1.5">
          <FeatureItem text="自动生成 Figma 设计组件" />
          <FeatureItem text="根据截图智能调整布局" />
          <FeatureItem text="设计一致性自动验证" />
        </ul>
      </div>

      {/* Connection badge */}
      <div className="flex items-center gap-1.5">
        <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400'}`} />
        <span className={`text-[10px] ${isConnected ? 'text-green-400/80' : 'text-red-400/80'}`}>
          {isConnected ? 'Connected' : 'Offline'}
        </span>
      </div>
    </div>
  );
}

function FeatureItem({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-1.5 text-[10px] leading-relaxed text-zinc-500">
      <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-blue-400/60" />
      {text}
    </li>
  );
}
