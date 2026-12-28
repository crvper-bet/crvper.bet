import React from 'react';

/**
 * Unified minimal Crvper.bet brand mark & wordmark.
 * Variants:
 * - "light": crisp coral emblem + dark charcoal wordmark (Auth, light surfaces)
 * - "onCoral": crisp white emblem + white wordmark (Navbar coral header)
 * - "dark": glowing coral emblem + white wordmark (Admin, Aviator dark shell)
 */
export default function BrandLogo({
  variant = 'light',
  size = 'md',
  showWordmark = true,
  className = ''
}) {
  const sizes = {
    sm: { box: 'w-8 h-8 rounded-[10px]', svg: 'w-[18px] h-[18px]', text: 'text-[17px]', dot: 'text-[13px]' },
    md: { box: 'w-10 h-10 rounded-xl', svg: 'w-[22px] h-[22px]', text: 'text-xl', dot: 'text-[15px]' },
    lg: { box: 'w-12 h-12 rounded-2xl', svg: 'w-[26px] h-[26px]', text: 'text-[26px]', dot: 'text-[18px]' }
  };
  const s = sizes[size] || sizes.md;

  const isOnCoral = variant === 'onCoral';
  const isDark = variant === 'dark';

  const boxClass = isOnCoral
    ? 'bg-white text-[#EF4444] shadow-[0_4px_12px_-3px_rgba(127,29,29,0.3)]'
    : isDark
    ? 'bg-gradient-to-br from-[#FF5A5F] to-[#E11D48] text-white shadow-[0_6px_20px_-6px_rgba(239,68,68,0.65)] ring-1 ring-white/15'
    : 'bg-gradient-to-br from-[#FF5A5F] to-[#E11D48] text-white shadow-[0_8px_18px_-6px_rgba(239,68,68,0.5)]';

  const mainTextClass = isOnCoral || isDark ? 'text-white' : 'text-slate-900';
  const suffixClass = isOnCoral
    ? 'text-rose-100'
    : isDark
    ? 'text-[#FF6B70]'
    : 'text-[#EF4444]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        aria-hidden="true"
        className={`${s.box} ${boxClass} inline-flex items-center justify-center shrink-0 transition-transform duration-200`}
      >
        {/* Minimal faceted angular C + precision diamond core */}
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={s.svg}
        >
          <path
            d="M19.8 8.3A8.2 8.2 0 1 0 19.8 19.7"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M16.2 14L19.4 10.8L22.6 14L19.4 17.2L16.2 14Z"
            fill="currentColor"
          />
        </svg>
      </span>

      {showWordmark && (
        <span className={`font-extrabold tracking-[-0.03em] leading-none flex items-baseline ${s.text}`}>
          <span className={mainTextClass}>Crvper</span>
          <span className={`${suffixClass} font-bold tracking-[-0.01em] ${s.dot}`}>.bet</span>
        </span>
      )}
    </span>
  );
}
