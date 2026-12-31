/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      screens: {
        xs: '420px',
      },
      colors: {
        crvper: {
          bg: '#070a0f',
          canvas: '#070a0f',
          card: '#0e141f',
          surface: '#0e141f',
          elevated: '#161f2f',
          border: 'rgba(148, 163, 184, 0.16)',
          accent: '#f0ca6c',
          coral: '#ff5a5f',
          rose: '#fb7185',
          violet: '#8b5cf6',
          neon: '#10b981',
          green: '#10b981',
          emerald: '#10b981',
          red: '#ef4444',
          gold: '#f0ca6c',
          dark: '#070a0f',
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'card': '0 12px 32px -14px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        'coral': '0 8px 20px -6px rgba(239, 68, 68, 0.42)',
        'glow-blue': '0 8px 20px -8px rgba(240, 202, 108, 0.32)',
        'glow-violet': '0 10px 24px -8px rgba(139, 92, 246, 0.38)',
        'glow-emerald': '0 10px 24px -8px rgba(16, 185, 129, 0.38)',
      },
      animation: {
        'pulse-fast': 'pulse 1.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow': 'glow 2.4s ease-in-out infinite alternate',
        'fade-in': 'fadeIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-up': 'fadeInUp 0.26s cubic-bezier(0.22, 1, 0.36, 1) both',
        'modal-in': 'modalIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
        'drawer-in': 'drawerIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-up': 'slideUp 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
      keyframes: {
        glow: {
          '0%': { boxShadow: '0 0 8px rgba(59, 130, 246, 0.22)' },
          '100%': { boxShadow: '0 0 22px rgba(139, 92, 246, 0.38)' },
        },
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        fadeInUp: {
          from: { opacity: '0', transform: 'translate3d(0, 10px, 0)' },
          to: { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        modalIn: {
          from: { opacity: '0', transform: 'scale(0.96) translate3d(0, 8px, 0)' },
          to: { opacity: '1', transform: 'scale(1) translate3d(0, 0, 0)' },
        },
        drawerIn: {
          from: { transform: 'translate3d(-100%, 0, 0)' },
          to: { transform: 'translate3d(0, 0, 0)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translate3d(0, 28px, 0)' },
          to: { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        }
      }
    },
  },
  plugins: [],
}
