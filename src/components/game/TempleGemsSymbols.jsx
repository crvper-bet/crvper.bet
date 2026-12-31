import React from 'react';

export function TempleGemSymbol({ symbolId, isWinning = false, isWildHighlight = false, isDimmed = false }) {
  const stateClass = isDimmed
    ? 'opacity-40 grayscale-[0.55]'
    : isWinning
    ? 'drop-shadow-[0_0_14px_rgba(34,197,94,0.92)] brightness-110'
    : isWildHighlight
    ? 'drop-shadow-[0_0_12px_rgba(234,179,8,0.75)]'
    : 'drop-shadow-[0_5px_6px_rgba(0,0,0,0.65)]';

  if (symbolId === 'WILD') {
    return (
      <div className={`relative w-full h-full flex flex-col items-center justify-center transition-all duration-300 ${stateClass}`}>
        <svg
          viewBox="0 0 80 80"
          className={`w-[78%] h-[78%] ${!isDimmed ? 'motion-safe:animate-[pulse_3.2s_ease-in-out_infinite]' : ''}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="tg-wild-gold-3d" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="32%" stopColor="#fde047" />
              <stop offset="68%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <linearGradient id="tg-wild-bevel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#92400e" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          {/* Outer extruded base */}
          <path d="M40 9 L70 23 L64 59 L40 76 L16 59 L10 23 Z" fill="#451a03" opacity="0.7" />
          {/* Sculpted mask face */}
          <path
            d="M40 5 L68 19 L62 55 L40 73 L18 55 L12 19 Z"
            fill="url(#tg-wild-gold-3d)"
            stroke="#fef08a"
            strokeWidth="2.6"
          />
          {/* Inner bevel crown & specular ridge */}
          <path d="M20 20 L40 9 L60 20 L40 24 Z" fill="url(#tg-wild-bevel)" />
          <path d="M23 19 L40 11 L57 19" fill="none" stroke="#fffbeb" strokeWidth="2.2" strokeLinecap="round" />
          {/* Glowing emerald eyes */}
          <polygon points="23,33 34,29 34,40 23,40" fill="#07120d" stroke="#fde047" strokeWidth="1" />
          <polygon points="57,33 46,29 46,40 57,40" fill="#07120d" stroke="#fde047" strokeWidth="1" />
          <circle cx="29" cy="35" r="2.7" fill="#22c55e" />
          <circle cx="51" cy="35" r="2.7" fill="#22c55e" />
          <circle cx="28" cy="34" r="0.9" fill="#ecfdf5" />
          <circle cx="50" cy="34" r="0.9" fill="#ecfdf5" />
          {/* Nose ridge + carved mouth */}
          <polygon points="40,34 45,48 35,48" fill="#92400e" />
          <polygon points="40,34 42,48 35,48" fill="#fde68a" opacity="0.35" />
          <rect x="27" y="53" width="26" height="6" rx="3" fill="#07120d" stroke="#fbbf24" strokeWidth="0.8" />
        </svg>
        <span className="absolute bottom-0.5 px-1.5 py-[1px] rounded bg-gradient-to-b from-amber-300 to-amber-500 text-[#140c02] text-[8px] font-black tracking-wider leading-none shadow border border-yellow-100/70">
          WILD
        </span>
      </div>
    );
  }

  if (symbolId === 'RUBY') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[74%] h-[74%] transition-all duration-300 ${stateClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-ruby-3d" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffe4e6" />
            <stop offset="28%" stopColor="#fb7185" />
            <stop offset="62%" stopColor="#e11d48" />
            <stop offset="100%" stopColor="#4c0519" />
          </linearGradient>
        </defs>
        <polygon points="40,10 70,30 58,72 22,72 10,30" fill="#4c0519" opacity="0.55" />
        <polygon points="40,6 68,26 56,68 24,68 12,26" fill="url(#tg-ruby-3d)" stroke="#fecdd3" strokeWidth="2.4" />
        <polygon points="40,6 54,30 40,68 26,30" fill="#fff1f2" opacity="0.26" />
        <polygon points="12,26 40,20 68,26 40,34" fill="#ffe4e6" opacity="0.34" />
        <polygon points="30,17 41,12 37,24" fill="#ffffff" opacity="0.65" />
      </svg>
    );
  }

  if (symbolId === 'SAPPHIRE') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[74%] h-[74%] transition-all duration-300 ${stateClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-sapph-3d" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="30%" stopColor="#38bdf8" />
            <stop offset="68%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#082f49" />
          </linearGradient>
        </defs>
        <polygon points="40,10 68,26 68,58 40,74 12,58 12,26" fill="#082f49" opacity="0.6" />
        <polygon points="40,6 66,22 66,54 40,70 14,54 14,22" fill="url(#tg-sapph-3d)" stroke="#bae6fd" strokeWidth="2.4" />
        <polygon points="40,16 54,26 54,50 40,60 26,50 26,26" fill="#e0f2fe" opacity="0.28" />
        <polygon points="24,18 40,11 45,22 28,25" fill="#ffffff" opacity="0.58" />
      </svg>
    );
  }

  if (symbolId === 'EMERALD') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[76%] h-[76%] transition-all duration-300 ${stateClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-emer-3d" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ecfdf5" />
            <stop offset="28%" stopColor="#4ade80" />
            <stop offset="65%" stopColor="#16a34a" />
            <stop offset="100%" stopColor="#052e16" />
          </linearGradient>
        </defs>
        <polygon points="40,9 72,42 40,75 8,42" fill="#052e16" opacity="0.58" />
        <polygon points="40,5 70,39 40,73 10,39" fill="url(#tg-emer-3d)" stroke="#bbf7d0" strokeWidth="2.4" />
        <polygon points="40,15 58,39 40,63 22,39" fill="#ecfdf5" opacity="0.28" />
        <polygon points="28,24 40,11 45,28 32,33" fill="#ffffff" opacity="0.62" />
      </svg>
    );
  }

  if (symbolId === 'AMETHYST') {
    return (
      <svg viewBox="0 0 80 80" className={`w-[74%] h-[74%] transition-all duration-300 ${stateClass}`} aria-hidden="true">
        <defs>
          <linearGradient id="tg-ameth-3d" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#faf5ff" />
            <stop offset="30%" stopColor="#c084fc" />
            <stop offset="68%" stopColor="#7e22ce" />
            <stop offset="100%" stopColor="#2e1065" />
          </linearGradient>
        </defs>
        <polygon points="24,12 56,12 72,40 56,72 24,72 8,40" fill="#2e1065" opacity="0.55" />
        <polygon points="24,8 56,8 70,36 56,68 24,68 10,36" fill="url(#tg-ameth-3d)" stroke="#e9d5ff" strokeWidth="2.4" />
        <polygon points="28,16 52,16 60,36 52,58 28,58 20,36" fill="#f3e8ff" opacity="0.26" />
        <polygon points="26,18 42,13 38,26 24,28" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  // Extruded Metallic Royal Card Symbols (A, K, Q, J)
  const royalStyle = {
    A: 'text-amber-300 border-amber-400/50 from-[#2c2108] via-[#171207] to-[#080a0f]',
    K: 'text-rose-300 border-rose-400/50 from-[#2d0d17] via-[#170910] to-[#080a0f]',
    Q: 'text-sky-300 border-sky-400/50 from-[#0a2338] via-[#07131f] to-[#080a0f]',
    J: 'text-emerald-300 border-emerald-400/50 from-[#09291b] via-[#06150f] to-[#080a0f]'
  }[symbolId] || 'text-slate-200 border-slate-600/40 from-slate-700/20 to-[#0d141c]';

  return (
    <div
      className={`w-[78%] h-[78%] rounded-xl border bg-gradient-to-b ${royalStyle} flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_8px_rgba(0,0,0,0.5)] transition-all duration-300 ${stateClass}`}
    >
      <span className="text-2xl sm:text-3xl font-black tracking-tight select-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]">
        {symbolId}
      </span>
    </div>
  );
}
