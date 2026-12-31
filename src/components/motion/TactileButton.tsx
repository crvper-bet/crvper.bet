import React from 'react';
import { useSoundFx, type SoundFxKind } from '../../hooks/useSoundFx';

export type TactileButtonVariant = 'emerald' | 'gold' | 'crimson' | 'violet' | 'ghost';

export interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: TactileButtonVariant;
  loading?: boolean;
  sound?: SoundFxKind | 'none';
  glow?: boolean;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<TactileButtonVariant, string> = {
  emerald:
    'bg-gradient-to-b from-[#34d399] via-[#10b981] to-[#059669] text-[#04140e] border border-emerald-300/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_24px_-10px_rgba(16,185,129,0.62)]',
  gold:
    'bg-gradient-to-b from-[#fae4a4] via-[#e2b857] to-[#b8862d] text-[#171209] border border-amber-200/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_10px_24px_-10px_rgba(240,202,108,0.6)]',
  crimson:
    'bg-gradient-to-b from-[#ff6b70] via-[#ef4444] to-[#b91c1c] text-white border border-rose-300/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_10px_24px_-10px_rgba(239,68,68,0.58)]',
  violet:
    'bg-gradient-to-b from-[#a78bfa] via-[#8b5cf6] to-[#6d28d9] text-white border border-violet-300/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_10px_24px_-10px_rgba(139,92,246,0.58)]',
  ghost:
    'bg-[#121a2a] hover:bg-[#1a253b] text-slate-100 border border-slate-600/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
};

export function TactileButton({
  variant = 'emerald',
  loading = false,
  disabled = false,
  sound = 'click',
  glow = false,
  className = '',
  onClick,
  type = 'button',
  children,
  ...rest
}: TactileButtonProps) {
  const { play } = useSoundFx();
  const isInactive = disabled || loading;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isInactive) return;
    if (sound !== 'none') {
      play(sound);
    }
    onClick?.(e);
  };

  return (
    <button
      type={type}
      disabled={isInactive}
      aria-busy={loading || undefined}
      onClick={handleClick}
      className={[
        'relative inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-2xl font-extrabold text-sm tracking-tight whitespace-nowrap select-none',
        'transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]',
        'active:scale-[0.96] disabled:opacity-55 disabled:cursor-not-allowed disabled:active:scale-100',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a0f]',
        VARIANT_CLASSES[variant],
        glow && !isInactive ? 'animate-cashout-pulse' : '',
        className
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading && (
        <svg
          className="w-4 h-4 animate-spin shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeWidth="3"
            strokeOpacity="0.28"
          />
          <path
            d="M21 12a9 9 0 0 0-9-9"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      )}
      {children}
    </button>
  );
}

export default TactileButton;
