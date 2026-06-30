interface DesignPilotLogoProps {
  size?: number;
  animate?: boolean;
}

/**
 * Design Pilot SVG Logo — two overlapping rounded rectangles + center star.
 * Gradient: blue-500 → violet-500, Figma layer-overlap style.
 */
export function DesignPilotLogo({ size = 48, animate = false }: DesignPilotLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={animate ? 'animate-pulse-slow' : undefined}
    >
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="logo-fg" x1="12" y1="12" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {/* Background layer — offset top-left */}
      <rect x="2" y="2" width="32" height="32" rx="8" fill="url(#logo-bg)" />
      {/* Foreground layer — offset bottom-right */}
      <rect x="14" y="14" width="32" height="32" rx="8" fill="url(#logo-fg)" />
      {/* Center star */}
      <circle cx="24" cy="24" r="3" fill="#60a5fa" />
      <circle cx="24" cy="24" r="1.2" fill="#c4b5fd" />
    </svg>
  );
}
