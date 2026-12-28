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
          bg: '#FFF5F5',
          canvas: '#FFF1F2',
          card: '#FFFFFF',
          surface: '#FFF8F8',
          elevated: '#FFFFFF',
          border: '#F7DADA',
          accent: '#EF4444',
          coral: '#FF5A5F',
          rose: '#FB7185',
          violet: '#8B5CF6',
          neon: '#10B981',
          green: '#10B981',
          emerald: '#10B981',
          red: '#EF4444',
          gold: '#F59E0B',
          dark: '#0B0D12',
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 4px 18px -6px rgba(239, 68, 68, 0.12), 0 1px 3px rgba(15, 23, 42, 0.06)',
        'coral': '0 8px 20px -6px rgba(239, 68, 68, 0.42)',
        'glow-blue': '0 8px 20px -8px rgba(239, 68, 68, 0.35)',
        'glow-violet': '0 10px 24px -8px rgba(139, 92, 246, 0.38)',
        'glow-emerald': '0 10px 24px -8px rgba(16, 185, 129, 0.38)',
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
