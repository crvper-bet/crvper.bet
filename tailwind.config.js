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
          bg: '#0B0E17',
          canvas: '#121726',
          card: '#171D2E',
          surface: '#1D253B',
          elevated: '#232C46',
          border: 'rgba(255, 255, 255, 0.08)',
          accent: '#7C3AED',
          cyan: '#06B6D4',
          violet: '#A855F7',
          neon: '#10B981',
          green: '#10B981',
          emerald: '#10B981',
          red: '#EF4444',
          gold: '#F59E0B',
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'card': '0 10px 30px -12px rgba(2, 6, 23, 0.7), inset 0 1px 0 0 rgba(255,255,255,0.04)',
        'glow-blue': '0 12px 28px -10px rgba(59, 130, 246, 0.45)',
        'glow-violet': '0 12px 28px -10px rgba(139, 92, 246, 0.45)',
        'glow-emerald': '0 12px 28px -10px rgba(16, 185, 129, 0.4)',
      },
      animation: {
        'pulse-fast': 'pulse 1.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow': 'glow 2.4s ease-in-out infinite alternate',
        'fade-in': 'fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-up': 'fadeInUp 0.32s cubic-bezier(0.16, 1, 0.3, 1) both',
        'modal-in': 'modalIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) both',
        'drawer-in': 'drawerIn 0.26s cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-up': 'slideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1) both',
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
