import React, { useState, useEffect, useRef, useCallback, useId } from 'react';
import { X } from 'lucide-react';

export type ResultVariant = 'green' | 'slate-blue';

export interface GameResultNotificationTag {
  label: string;
  tone?: 'accent' | 'muted' | 'surface';
}

export interface GameResultNotificationProps {
  open: boolean;
  variant: ResultVariant;
  title: string; // e.g., "Congratulations" | "Sorry"
  periodLabel: string; // e.g., "Period: WinGo 30sec • 20261229..."
  tags?: GameResultNotificationTag[];
  betAmount?: number; // e.g., 10
  multiplier?: number; // e.g., 2
  payoutAmount?: number; // exact final win amount to display (e.g., 20)
  summary?: string; // optional secondary note
  durationMs?: number; // default 3500
  onClose: () => void;
}

export type GameResultNotificationPayload = Omit<GameResultNotificationProps, 'open' | 'onClose'>;

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function formatInrExact(amount: number): string {
  return INR_FORMATTER.format(amount);
}

function formatMultiplier(mult: number): string {
  const clean = Number.isInteger(mult) ? String(mult) : String(Number(mult.toFixed(4)));
  return `${clean}x`;
}

interface VariantTokens {
  chassisBg: string;
  chassisBorder: string;
  chassisShadow: string;
  rimHighlight: string;
  wellBg: string;
  wellBorder: string;
  ribbonBg: string;
  ribbonTail: string;
  ribbonBorder: string;
  ribbonGlow: string;
  slotBg: string;
  slotShadow: string;
  slipBg: string;
  slipEdgeShadow: string;
  slipInk: string;
  slipHeroInk: string;
  slipMutedInk: string;
  slipDivider: string;
  progressTrack: string;
  progressFill: string;
  closeBtn: string;
  tags: Record<'accent' | 'muted' | 'surface', string>;
  svg: {
    wingLight: string;
    wingMid: string;
    wingDark: string;
    medallionTop: string;
    medallionBottom: string;
    medallionRim: string;
    rocketTop: string;
    rocketBottom: string;
    rocketFin: string;
    plumeCore: string;
    plumeOuter: string;
  };
}

const PALETTE: Record<ResultVariant, VariantTokens> = {
  green: {
    chassisBg: 'linear-gradient(166deg, #D1FAE5 0%, #6EE7B7 44%, #10B981 100%)',
    chassisBorder: 'rgba(5, 150, 105, 0.55)',
    chassisShadow:
      '0 28px 54px -14px rgba(6, 78, 59, 0.48), 0 12px 28px -8px rgba(16, 185, 129, 0.42), inset 0 2px 0 rgba(255, 255, 255, 0.88)',
    rimHighlight: 'from-transparent via-white/95 to-transparent',
    wellBg: 'rgba(255, 255, 255, 0.46)',
    wellBorder: 'rgba(5, 150, 105, 0.30)',
    ribbonBg: 'linear-gradient(180deg, #10B981 0%, #059669 50%, #065F46 100%)',
    ribbonTail: '#022C22',
    ribbonBorder: 'rgba(236, 253, 245, 0.72)',
    ribbonGlow: '0 10px 20px -6px rgba(6, 78, 59, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.4)',
    slotBg: '#022C22',
    slotShadow:
      'inset 0 6px 10px rgba(0, 0, 0, 0.72), inset 0 -1px 0 rgba(167, 243, 208, 0.48)',
    slipBg: 'linear-gradient(180deg, #E2F7EC 0%, #FFFDF9 18%, #FFFFFF 82%, #F3FBF6 100%)',
    slipEdgeShadow:
      '0 16px 28px -12px rgba(6, 78, 59, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 10px 0 14px -12px rgba(6, 78, 59, 0.14), inset -10px 0 14px -12px rgba(6, 78, 59, 0.14)',
    slipInk: '#064E3B',
    slipHeroInk: '#047857',
    slipMutedInk: '#065F46',
    slipDivider: 'rgba(5, 150, 105, 0.24)',
    progressTrack: 'rgba(5, 150, 105, 0.16)',
    progressFill: '#059669',
    closeBtn: 'bg-emerald-950/15 hover:bg-emerald-950/25 text-emerald-950 border-emerald-900/15',
    tags: {
      accent: 'bg-emerald-700 text-white border-emerald-800/40 shadow-sm',
      surface: 'bg-white/95 text-emerald-950 border-emerald-300/80 shadow-sm',
      muted: 'bg-emerald-950/10 text-emerald-950 border-emerald-800/20'
    },
    svg: {
      wingLight: '#ECFDF5',
      wingMid: '#6EE7B7',
      wingDark: '#047857',
      medallionTop: '#34D399',
      medallionBottom: '#065F46',
      medallionRim: '#D1FAE5',
      rocketTop: '#FFFFFF',
      rocketBottom: '#A7F3D0',
      rocketFin: '#064E3B',
      plumeCore: '#FEF9C3',
      plumeOuter: '#10B981'
    }
  },
  'slate-blue': {
    chassisBg: 'linear-gradient(166deg, #F8FAFC 0%, #DBEAFE 44%, #94A3B8 100%)',
    chassisBorder: 'rgba(100, 116, 139, 0.45)',
    chassisShadow:
      '0 28px 54px -14px rgba(15, 23, 42, 0.46), 0 12px 28px -8px rgba(100, 116, 139, 0.34), inset 0 2px 0 rgba(255, 255, 255, 0.92)',
    rimHighlight: 'from-transparent via-white/95 to-transparent',
    wellBg: 'rgba(255, 255, 255, 0.50)',
    wellBorder: 'rgba(100, 116, 139, 0.25)',
    ribbonBg: 'linear-gradient(180deg, #64748B 0%, #475569 52%, #334155 100%)',
    ribbonTail: '#0F172A',
    ribbonBorder: 'rgba(226, 232, 240, 0.58)',
    ribbonGlow: '0 10px 20px -6px rgba(15, 23, 42, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.3)',
    slotBg: '#0F172A',
    slotShadow:
      'inset 0 6px 10px rgba(0, 0, 0, 0.72), inset 0 -1px 0 rgba(203, 213, 225, 0.42)',
    slipBg: 'linear-gradient(180deg, #E2E8F0 0%, #F8FAFC 20%, #FFFFFF 82%, #EFF6FF 100%)',
    slipEdgeShadow:
      '0 16px 28px -12px rgba(15, 23, 42, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 10px 0 14px -12px rgba(30, 41, 59, 0.16), inset -10px 0 14px -12px rgba(30, 41, 59, 0.16)',
    slipInk: '#0F172A',
    slipHeroInk: '#334155',
    slipMutedInk: '#475569',
    slipDivider: 'rgba(71, 85, 105, 0.22)',
    progressTrack: 'rgba(71, 85, 105, 0.16)',
    progressFill: '#475569',
    closeBtn: 'bg-slate-900/10 hover:bg-slate-900/20 text-slate-900 border-slate-900/15',
    tags: {
      accent: 'bg-slate-700 text-white border-slate-800/40 shadow-sm',
      surface: 'bg-white/95 text-slate-900 border-slate-300/80 shadow-sm',
      muted: 'bg-slate-800/10 text-slate-800 border-slate-700/20'
    },
    svg: {
      wingLight: '#F8FAFC',
      wingMid: '#CBD5E1',
      wingDark: '#475569',
      medallionTop: '#94A3B8',
      medallionBottom: '#334155',
      medallionRim: '#E2E8F0',
      rocketTop: '#FFFFFF',
      rocketBottom: '#CBD5E1',
      rocketFin: '#1E293B',
      plumeCore: '#E0F2FE',
      plumeOuter: '#64748B'
    }
  }
};

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function WingedRocketEmblem({
  palette,
  uid,
  active,
  reducedMotion
}: {
  palette: VariantTokens['svg'];
  uid: string;
  active: boolean;
  reducedMotion: boolean;
}) {
  const safeId = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-[156px] h-[72px] -mb-4 z-30 pointer-events-none select-none will-change-[transform,opacity]"
      style={{
        opacity: active ? 1 : 0,
        transform: active ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 10px, 0) scale(0.88)',
        transitionProperty: 'transform, opacity',
        transitionDuration: reducedMotion ? '0ms' : '500ms',
        transitionDelay: active && !reducedMotion ? '50ms' : '0ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1.12, 0.36, 1)'
      }}
    >
      <svg viewBox="0 0 180 86" className="w-full h-full drop-shadow-[0_12px_16px_rgba(15,23,42,0.3)]">
        <defs>
          <linearGradient id={`wing-${safeId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.wingLight} />
            <stop offset="55%" stopColor={palette.wingMid} />
            <stop offset="100%" stopColor={palette.wingDark} />
          </linearGradient>
          <linearGradient id={`med-${safeId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.medallionTop} />
            <stop offset="100%" stopColor={palette.medallionBottom} />
          </linearGradient>
          <linearGradient id={`rbody-${safeId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.rocketTop} />
            <stop offset="100%" stopColor={palette.rocketBottom} />
          </linearGradient>
          <linearGradient id={`sheen-${safeId}`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Symmetrical 3D Swept Wings */}
        <g>
          <path
            d="M72 48 C48 44, 24 28, 10 18 C16 32, 26 42, 42 47 C26 48, 18 46, 14 43 C22 53, 36 58, 52 57 C38 61, 30 60, 26 58 C34 66, 52 67, 72 60 Z"
            fill={`url(#wing-${safeId})`}
            stroke={palette.medallionRim}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M108 48 C132 44, 156 28, 170 18 C164 32, 154 42, 138 47 C154 48, 162 46, 166 43 C158 53, 144 58, 128 57 C142 61, 150 60, 154 58 C146 66, 128 67, 108 60 Z"
            fill={`url(#wing-${safeId})`}
            stroke={palette.medallionRim}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </g>

        {/* Central Bevelled Medallion with Glossy Inner Bevel & Specular Sheen */}
        <circle cx="90" cy="48" r="27.5" fill={palette.medallionBottom} />
        <circle
          cx="90"
          cy="46"
          r="26"
          fill={`url(#med-${safeId})`}
          stroke={palette.medallionRim}
          strokeWidth="2.5"
        />
        <circle cx="90" cy="46" r="22" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.1" />
        <path d="M68 38 A24 24 0 0 1 112 38 A26 22 0 0 0 68 38 Z" fill={`url(#sheen-${safeId})`} />

        {/* Upright 3D Rocket */}
        <g transform="translate(90 45)">
          <path d="M-5 15 Q0 28 5 15 Z" fill={palette.plumeOuter} opacity="0.88" />
          <path d="M-2.5 14 Q0 22 2.5 14 Z" fill={palette.plumeCore} />
          <path d="M-9 5 L-17 15 L-7 13 Z" fill={palette.rocketFin} />
          <path d="M9 5 L17 15 L7 13 Z" fill={palette.rocketFin} />
          <path
            d="M0 -21 C8 -13, 10 -1, 8 12 L-8 12 C-10 -1, -8 -13, 0 -21 Z"
            fill={`url(#rbody-${safeId})`}
            stroke="#FFFFFF"
            strokeOpacity="0.7"
            strokeWidth="1"
          />
          <path d="M-2 -16 C-5 -8, -5 2, -4 9" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" opacity="0.85" />
          <circle cx="0" cy="-3" r="4.4" fill={palette.rocketFin} stroke="#FFFFFF" strokeWidth="1.4" />
          <circle cx="-1.2" cy="-4.2" r="1.3" fill="#FFFFFF" opacity="0.9" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Reusable 3D Game-Result Popup with folded metallic ribbon crown,
 * winged rocket emblem, recessed horizontal slot, and exact-payout receipt slip.
 */
export function GameResultNotification({
  open,
  variant,
  title,
  periodLabel,
  tags = [],
  betAmount,
  multiplier,
  payoutAmount,
  summary,
  durationMs = 3500,
  onClose
}: GameResultNotificationProps) {
  const uid = useId();
  const safeDuration = Math.max(800, Number(durationMs) || 3500);
  const tokens = PALETTE[variant] || PALETTE['slate-blue'];
  const isWin = variant === 'green';

  // Exact payout display — never alter, round down, or deduct hidden fees in the UI layer
  const hasExplicitPayout = typeof payoutAmount === 'number' && Number.isFinite(payoutAmount);
  const hasBetAndMult =
    typeof betAmount === 'number' &&
    Number.isFinite(betAmount) &&
    typeof multiplier === 'number' &&
    Number.isFinite(multiplier);
  const resolvedPayout = hasExplicitPayout
    ? payoutAmount
    : hasBetAndMult
    ? betAmount * multiplier
    : null;
  const hasValidBet = typeof betAmount === 'number' && Number.isFinite(betAmount);
  const hasValidMult = typeof multiplier === 'number' && Number.isFinite(multiplier);

  const cleanPeriodValue = String(periodLabel || '').replace(/^period:\s*/i, '');

  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<'enter' | 'entered' | 'exit'>(open ? 'enter' : 'exit');
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(getPrefersReducedMotion);
  const [runKey, setRunKey] = useState(0);

  const remainingRef = useRef<number>(safeDuration);
  const startRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(open);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const tagsSignature = tags.map((t) => `${t.label}:${t.tone || ''}`).join('|');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  const clearCountdown = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (open) {
      mountedRef.current = true;
      setMounted(true);
      setPaused(false);
      remainingRef.current = safeDuration;
      setRunKey((k) => k + 1);

      if (reducedMotion) {
        setPhase('entered');
      } else {
        setPhase('enter');
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = requestAnimationFrame(() => {
            setPhase('entered');
          });
        });
      }
    } else if (mountedRef.current) {
      clearCountdown();
      if (reducedMotion) {
        mountedRef.current = false;
        setMounted(false);
      } else {
        setPhase('exit');
        exitTimerRef.current = setTimeout(() => {
          mountedRef.current = false;
          setMounted(false);
        }, 260);
      }
    }

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    open,
    variant,
    title,
    periodLabel,
    tagsSignature,
    betAmount,
    multiplier,
    payoutAmount,
    summary,
    safeDuration,
    reducedMotion,
    clearCountdown
  ]);

  // Pause-aware auto-dismiss timer synchronized with progress track
  useEffect(() => {
    clearCountdown();
    if (!open || !mounted || phase === 'exit' || paused) return;

    const waitMs = Math.max(50, remainingRef.current);
    startRef.current = performance.now();
    timerRef.current = setTimeout(() => {
      remainingRef.current = 0;
      onClose();
    }, waitMs);

    return () => {
      if (startRef.current > 0) {
        const elapsed = performance.now() - startRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
        startRef.current = 0;
      }
      clearCountdown();
    };
  }, [open, mounted, phase, paused, runKey, onClose, clearCountdown]);

  // Escape dismissal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      clearCountdown();
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, [clearCountdown]);

  if (!mounted) return null;

  const isVisible = phase === 'entered';
  const cardDuration = reducedMotion ? '0ms' : phase === 'exit' ? '240ms' : '500ms';
  const cardEasing =
    phase === 'exit' ? 'cubic-bezier(0.4, 0, 1, 1)' : 'cubic-bezier(0.22, 1.12, 0.36, 1)';
  const cardTransform = isVisible
    ? 'translate3d(0, 0, 0) scale(1)'
    : phase === 'exit'
    ? 'translate3d(0, 10px, 0) scale(0.94)'
    : 'translate3d(0, 16px, 0) scale(0.92)';

  const slipTransform = isVisible ? 'translate3d(0, 0, 0)' : 'translate3d(0, -34%, 0)';
  const slipEasing =
    phase === 'exit' ? 'cubic-bezier(0.4, 0, 1, 1)' : 'cubic-bezier(0.22, 1.16, 0.36, 1)';

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none px-4 overflow-hidden"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(76px + env(safe-area-inset-bottom, 0px))'
      }}
    >
      <div
        role="status"
        aria-labelledby={`result-title-${uid}`}
        tabIndex={0}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        onTouchCancel={() => setPaused(false)}
        onClick={onClose}
        style={{
          opacity: isVisible ? 1 : 0,
          transform: cardTransform,
          transitionProperty: 'transform, opacity',
          transitionDuration: cardDuration,
          transitionTimingFunction: cardEasing
        }}
        className="pointer-events-auto relative w-full max-w-[320px] sm:max-w-[368px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-[28px] will-change-[transform,opacity]"
      >
        {/* Top Winged Rocket Emblem */}
        <WingedRocketEmblem
          palette={tokens.svg}
          uid={uid}
          active={isVisible}
          reducedMotion={reducedMotion}
        />

        {/* Rounded Vertical 3D Card Chassis */}
        <div
          style={{
            background: tokens.chassisBg,
            border: `1px solid ${tokens.chassisBorder}`,
            boxShadow: tokens.chassisShadow
          }}
          className="relative rounded-[26px] pt-7 pb-4 px-4 select-none"
        >
          {/* Specular Top Rim Highlight */}
          <div
            aria-hidden="true"
            className={`absolute inset-x-4 top-0 h-px bg-gradient-to-r ${tokens.rimHighlight} pointer-events-none`}
          />

          {/* Compact Close Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Dismiss result notification"
            className={`absolute top-2.5 right-2.5 z-30 w-7 h-7 rounded-full border flex items-center justify-center transition active:scale-95 ${tokens.closeBtn}`}
          >
            <X className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>

          {/* Folded 3D Metallic Ribbon Crown */}
          <div className="relative -mx-4 sm:-mx-5 z-20 mb-3">
            <span
              aria-hidden="true"
              style={{
                backgroundColor: tokens.ribbonTail,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%)'
              }}
              className="absolute left-0 -bottom-2 w-2.5 h-2.5 pointer-events-none"
            />
            <span
              aria-hidden="true"
              style={{
                backgroundColor: tokens.ribbonTail,
                clipPath: 'polygon(0 0, 100% 0, 0 100%)'
              }}
              className="absolute right-0 -bottom-2 w-2.5 h-2.5 pointer-events-none"
            />

            <div
              style={{
                background: tokens.ribbonBg,
                borderTop: `1px solid ${tokens.ribbonBorder}`,
                boxShadow: tokens.ribbonGlow
              }}
              className="relative rounded-xl px-5 py-2.5 text-center overflow-hidden"
            >
              {/* Subtle top-down metallic sheen */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent pointer-events-none"
              />
              <h3
                id={`result-title-${uid}`}
                className="relative text-[18px] sm:text-[19px] font-extrabold text-white tracking-[-0.02em] leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.28)]"
              >
                {title}
              </h3>
            </div>
          </div>

          {/* Outcome Tags Well */}
          {tags.length > 0 && (
            <div
              style={{
                backgroundColor: tokens.wellBg,
                borderColor: tokens.wellBorder
              }}
              className="rounded-2xl border px-3 py-2 mb-3 flex items-center justify-center flex-wrap gap-1.5"
            >
              {tags.map((tag, i) => {
                const toneClass = tokens.tags[tag.tone || 'surface'] || tokens.tags.surface;
                return (
                  <span
                    key={`${tag.label}-${i}`}
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold tracking-tight tabular-nums ${toneClass}`}
                  >
                    {tag.label}
                  </span>
                );
              })}
            </div>
          )}

          {/* Inner Recessed Horizontal Slot */}
          <div
            aria-hidden="true"
            style={{
              backgroundColor: tokens.slotBg,
              boxShadow: tokens.slotShadow
            }}
            className="relative z-20 mx-1 h-3.5 rounded-full"
          />

          {/* Sliding Curled Receipt Slip Mask */}
          <div className="relative z-10 mx-2.5 -mt-1.5 overflow-hidden rounded-b-[20px]">
            <div
              key={runKey}
              style={{
                background: tokens.slipBg,
                boxShadow: tokens.slipEdgeShadow,
                transform: slipTransform,
                opacity: isVisible ? 1 : 0,
                transitionProperty: 'transform, opacity',
                transitionDuration: reducedMotion ? '0ms' : phase === 'exit' ? '200ms' : '480ms',
                transitionDelay: isVisible && !reducedMotion ? '110ms' : '0ms',
                transitionTimingFunction: slipEasing
              }}
              className="relative pt-3.5 pb-3 px-4 rounded-b-[20px] will-change-[transform,opacity]"
            >
              {/* Recessed Slot Top Seam Depth Shadow */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-slate-950/20 to-transparent pointer-events-none"
              />

              {isWin && resolvedPayout !== null ? (
                <div className="text-center space-y-0.5">
                  <span
                    style={{ color: tokens.slipMutedInk }}
                    className="block text-[10px] font-extrabold uppercase tracking-[0.12em]"
                  >
                    Payout Credited
                  </span>
                  <div
                    style={{ color: tokens.slipHeroInk, fontVariantNumeric: 'tabular-nums' }}
                    className="text-[28px] sm:text-[31px] font-extrabold tracking-[-0.03em] leading-none py-0.5"
                  >
                    {formatInrExact(resolvedPayout)}
                  </div>
                  {(hasValidBet || summary) && (
                    <p
                      style={{ color: tokens.slipInk, fontVariantNumeric: 'tabular-nums' }}
                      className="text-[12px] font-semibold opacity-90"
                    >
                      {hasValidBet && hasValidMult
                        ? `Bet ${formatInrExact(betAmount)} • ${formatMultiplier(multiplier)}`
                        : hasValidBet
                        ? `Total Bet ${formatInrExact(betAmount)}`
                        : summary}
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-center space-y-0.5">
                  <p
                    style={{ color: tokens.slipInk }}
                    className="text-[13.5px] font-bold leading-snug"
                  >
                    {summary || (isWin ? 'Round matched.' : 'No match this round.')}
                  </p>
                  {hasValidBet && (
                    <p
                      style={{ color: tokens.slipMutedInk, fontVariantNumeric: 'tabular-nums' }}
                      className="text-[11.5px] font-semibold"
                    >
                      Bet {formatInrExact(betAmount)}
                    </p>
                  )}
                </div>
              )}

              <div
                aria-hidden="true"
                style={{ borderColor: tokens.slipDivider }}
                className="my-2.5 border-t border-dashed"
              />

              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span style={{ color: tokens.slipMutedInk }} className="uppercase tracking-wider shrink-0">
                  Period
                </span>
                <span
                  style={{ color: tokens.slipInk, fontVariantNumeric: 'tabular-nums' }}
                  className="font-extrabold truncate text-right"
                >
                  {cleanPeriodValue}
                </span>
              </div>

              {/* Subtle Auto-Dismiss Progress Track */}
              <div
                aria-hidden="true"
                style={{ backgroundColor: tokens.progressTrack }}
                className="mt-2.5 h-[3px] w-full rounded-full overflow-hidden"
              >
                <div
                  key={`prog-${runKey}`}
                  style={
                    {
                      backgroundColor: tokens.progressFill,
                      '--result-duration': `${safeDuration}ms`,
                      animationPlayState: paused || reducedMotion ? 'paused' : 'running'
                    } as React.CSSProperties
                  }
                  className={`h-full w-full rounded-full ${
                    reducedMotion ? '' : 'animate-result-progress'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Single-slot replace/queue hook so rapid consecutive rounds replace cleanly
 * without stacking duplicate result cards.
 */
export function useGameResultNotification() {
  const [state, setState] = useState<{
    open: boolean;
    payload: GameResultNotificationPayload;
  }>({
    open: false,
    payload: {
      variant: 'slate-blue',
      title: '',
      periodLabel: '',
      tags: []
    }
  });

  const notify = useCallback((payload: GameResultNotificationPayload) => {
    setState({ open: true, payload });
  }, []);

  const dismiss = useCallback(() => {
    setState((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  const notificationProps: GameResultNotificationProps = {
    open: state.open,
    ...state.payload,
    onClose: dismiss
  };

  return {
    notificationProps,
    notify,
    dismiss,
    isOpen: state.open
  };
}

export default GameResultNotification;
