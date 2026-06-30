/** @type {import('tailwindcss').Config} */
export default {
  content: [
    '../figma-plugin/index.html',
    '../figma-plugin/ui-src/**/*.{ts,tsx,js,jsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Satoshi', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'SF Mono', 'monospace'],
      },
      colors: {
        surface: {
          0: '#09090b',
          1: '#0f0f12',
          2: '#18181b',
          3: '#1e1e22',
          4: '#27272a',
        },
        accent: {
          DEFAULT: '#3b82f6',
          soft: 'rgba(59, 130, 246, 0.12)',
          glow: 'rgba(59, 130, 246, 0.25)',
        },
        signal: {
          on: '#34d399',
          'on-soft': 'rgba(52, 211, 153, 0.10)',
          'on-glow': 'rgba(52, 211, 153, 0.30)',
          off: '#f87171',
          'off-soft': 'rgba(248, 113, 113, 0.10)',
          warn: '#fbbf24',
          'warn-soft': 'rgba(251, 191, 36, 0.10)',
        },
      },
      borderColor: {
        DEFAULT: 'rgba(255, 255, 255, 0.06)',
        subtle: 'rgba(255, 255, 255, 0.08)',
        muted: 'rgba(255, 255, 255, 0.12)',
      },
      keyframes: {
        'glow-breathe': {
          '0%, 100%': { opacity: '0.6', transform: 'translateX(-50%) scale(1)' },
          '50%': { opacity: '1', transform: 'translateX(-50%) scale(1.06)' },
        },
        'glow-pulse': {
          '0%, 100%': { opacity: '0.4' },
          '50%': { opacity: '0.9' },
        },
        'dot-blink': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.2' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'glow-breathe': 'glow-breathe 3s ease-in-out infinite',
        'glow-pulse': 'glow-pulse 1.5s ease-in-out infinite',
        'dot-blink': 'dot-blink 1s ease-in-out infinite',
        'slide-up': 'slide-up 0.35s ease both',
      },
    },
  },
  plugins: [
    require('tailwindcss-animate'),
  ],
};
