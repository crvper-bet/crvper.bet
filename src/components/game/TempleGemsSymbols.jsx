import React from 'react';

export function TempleGemSymbol({ symbolId, isWinning = false, isWildHighlight = false }) {
  const glowClass = isWinning
    ? 'drop-shadow-[0_0_12px_rgba(34,197,94,0.85)]'
    : isWildHighlight
    ? 'drop-shadow-[0_0_10px_rgba(234,179,8,0.65)]'
    : '';

  if (symbolId === 'WILD') {
    return (
      <div className={`relative w-full h-full flex flex-col items-center justify-center ${glowClass}`}>
        <svg viewBox="0 0 80 80" className="w-[74%] h-[74%]" aria-hidden="true">
          <defs>
            <linearGradient id="tg-wild-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="45%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <path
            d="M40 6 L68 20 L62 56 L40 74 L18 56 L12 20 Z"
            fill="url(#tg-wild-gold)"
            stroke="#fef08a"
            strokeWidth="3"
          />
          <path d="M22 18 L40 10 L58 18" fill="none" stroke="#fffbeb" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="24,33 34,29 34,40 24,40" fill="#0c1512" />
          <polygon points="56,33 46,29 46,40 56,40" fill="#0c1512" />
          <circle cx="29" cy="35" r="2.2" fill="#22c55e" />
          <circle cx="51" cy="35" r="2.2" fill="#22c55e" />
          <polygon points="40,36 45,48 35,48" fill="#78350f" />
          <rect x="28" y="54" width="24" height="5.5" rx="2.5" fill="#0c1512" />
        </svg>
        <span className="absolute bottom-0.5 px-1.5 py-[1px] rounded bg-amber-500 text-[#120b02] text-[9px] font-black tracking-wider leading-none shadow">
          WILD
        </span>
      </div>
    );
  }

  if (symbolId === 'RUBY') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[72%] h-[72%] ${glowClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-ruby" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fecdd3" />
            <stop offset="45%" stopColor="#e11d48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
        </defs>
        <polygon points="40,8 68,28 56,70 24,70 12,28" fill="url(#tg-ruby)" stroke="#fda4af" strokeWidth="2.5" />
        <polygon points="40,8 52,32 40,70 28,32" fill="#ffe4e6" opacity="0.28" />
        <polygon points="12,28 40,22 68,28" fill="#fff1f2" opacity="0.22" />
      </svg>
    );
  }

  if (symbolId === 'SAPPHIRE') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[72%] h-[72%] ${glowClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-sapph" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="45%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0c4a6e" />
          </linearGradient>
        </defs>
        <polygon points="40,8 66,24 66,56 40,72 14,56 14,24" fill="url(#tg-sapph)" stroke="#7dd3fc" strokeWidth="2.5" />
        <polygon points="40,18 54,28 54,52 40,62 26,52 26,28" fill="#bae6fd" opacity="0.25" />
      </svg>
    );
  }

  if (symbolId === 'EMERALD') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[74%] h-[74%] ${glowClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-emer" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#bbf7d0" />
            <stop offset="45%" stopColor="#16a34a" />
            <stop offset="100%" stopColor="#052e16" />
          </linearGradient>
        </defs>
        <polygon points="40,6 70,40 40,74 10,40" fill="url(#tg-emer)" stroke="#86efac" strokeWidth="2.5" />
        <polygon points="40,16 58,40 40,64 22,40" fill="#ecfdf5" opacity="0.26" />
      </svg>
    );
  }

  if (symbolId === 'AMETHYST') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[72%] h-[72%] ${glowClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-ameth" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f3e8ff" />
            <stop offset="45%" stopColor="#9333ea" />
            <stop offset="100%" stopColor="#3b0764" />
          </linearGradient>
        </defs>
        <polygon points="24,10 56,10 70,38 56,70 24,70 10,38" fill="url(#tg-ameth)" stroke="#d8b4fe" strokeWidth="2.5" />
        <polygon points="28,18 52,18 60,38 52,60 28,60 20,38" fill="#fae8ff" opacity="0.24" />
      </svg>
    );
  }

  // Royal Card Symbols (A, K, Q, J)
  const royalStyle = {
    A: 'text-amber-300 border-amber-400/35 from-amber-500/20 to-[#0d141c]',
    K: 'text-rose-300 border-rose-400/35 from-rose-500/20 to-[#0d141c]',
    Q: 'text-sky-300 border-sky-400/35 from-sky-500/20 to-[#0d141c]',
    J: 'text-emerald-300 border-emerald-400/35 from-emerald-500/20 to-[#0d141c]'
  }[symbolId] || 'text-slate-200 border-slate-600/40 from-slate-700/20 to-[#0d141c]';

  return (
    <div
      className={`w-[76%] h-[76%] rounded-xl border bg-gradient-to-b ${royalStyle} flex items-center justify-center shadow-inner ${glowClass}`}
    >
      <span className="text-2xl sm:text-3xl font-black tracking-tight select-none">{symbolId}</span>
    </div>
  );
}
