import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';

export interface WelcomeBonusModalProps {
  open: boolean;
  amount?: number; // default 150
  currency?: string; // default "₹"
  localeCaption?: string; // optional short secondary line, e.g., "Credited to Wallet"
  onConfirm: () => Promise<void> | void;
}

const ENTER_MS = 550;
const EXIT_MS = 220;

const SPARKLES = [
  { left: '14%', top: '26%', size: 4, delay: '140ms', color: '#FDE8B0' },
  { left: '84%', top: '22%', size: 5, delay: '180ms', color: '#6EE7B7' },
  { left: '22%', top: '44%', size: 3, delay: '260ms', color: '#F5D78A' },
  { left: '78%', top: '40%', size: 4, delay: '220ms', color: '#FDE8B0' },
  { left: '10%', top: '62%', size: 3, delay: '320ms', color: '#34D399' },
  { left: '88%', top: '58%', size: 3, delay: '290ms', color: '#F5D78A' },
  { left: '34%', top: '18%', size: 3, delay: '200ms', color: '#FFF6D6' },
  { left: '66%', top: '16%', size: 4, delay: '240ms', color: '#6EE7B7' },
  { left: '28%', top: '70%', size: 3, delay: '350ms', color: '#FDE8B0' },
  { left: '72%', top: '68%', size: 3, delay: '380ms', color: '#34D399' }
];

function formatHeroAmount(amount: number, currency: string): { symbol: string; figure: string } {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 150;
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  const figure = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0
  }).format(safe);
  return { symbol: currency, figure };
}

function VaultGiftCrestSVG({ uid }: { uid: string }) {
  const rimId = `wb-rim-${uid}`;
  const coinFaceId = `wb-face-${uid}`;
  const sheenId = `wb-sheen-${uid}`;
  const emeraldCoreId = `wb-core-${uid}`;
  const goldRibbonId = `wb-ribbon-${uid}`;

  return (
    <svg
      viewBox="0 0 112 112"
      className="w-[92px] h-[92px] sm:w-[98px] sm:h-[98px] overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={rimId} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#FFF6D6" />
          <stop offset="28%" stopColor="#F0CA6C" />
          <stop offset="58%" stopColor="#A97926" />
          <stop offset="84%" stopColor="#F6DC92" />
          <stop offset="100%" stopColor="#7A5416" />
        </linearGradient>

        <linearGradient id={coinFaceId} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#26211B" />
          <stop offset="48%" stopColor="#121412" />
          <stop offset="100%" stopColor="#09130F" />
        </linearGradient>

        <radialGradient id={emeraldCoreId} cx="0.38" cy="0.28" r="0.72">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.92" />
          <stop offset="42%" stopColor="#059669" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#064E3B" stopOpacity="1" />
        </radialGradient>

        <linearGradient id={goldRibbonId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF8DF" />
          <stop offset="42%" stopColor="#F2CE74" />
          <stop offset="100%" stopColor="#B8862D" />
        </linearGradient>

        <linearGradient id={sheenId} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.58" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer subtle gold coin edge */}
      <circle cx="56" cy="59" r="45" fill="#4A320C" opacity="0.55" />
      <circle cx="56" cy="56" r="45" fill={`url(#${rimId})`} />

      {/* Precision inner dark bezel ring */}
      <circle cx="56" cy="56" r="39.5" fill={`url(#${coinFaceId})`} />
      <circle
        cx="56"
        cy="56"
        r="36"
        fill={`url(#${emeraldCoreId})`}
        stroke="#F6DC92"
        strokeWidth="1.2"
        strokeOpacity="0.6"
      />

      {/* Fine radial coin ticks */}
      <g stroke="#FDE8B0" strokeOpacity="0.28" strokeWidth="1" strokeLinecap="round">
        <line x1="56" y1="22.5" x2="56" y2="25.5" />
        <line x1="56" y1="86.5" x2="56" y2="89.5" />
        <line x1="22.5" y1="56" x2="25.5" y2="56" />
        <line x1="86.5" y1="56" x2="89.5" y2="56" />
      </g>

      {/* Sculpted 3D Gift Vault Icon inside medal */}
      <g transform="translate(0, 1)">
        {/* Vault box base shadow */}
        <rect x="36" y="54" width="40" height="22" rx="4.5" fill="#03261C" opacity="0.55" />
        {/* Vault box body */}
        <rect x="36" y="51" width="40" height="22" rx="4.5" fill="#FBF7EE" />
        {/* Vault box lower shading */}
        <path d="M36 63h40v5.5a4.5 4.5 0 0 1-4.5 4.5h-31a4.5 4.5 0 0 1-4.5-4.5V63Z" fill="#E7DFCD" />

        {/* Vertical champagne-gold ribbon */}
        <rect x="52" y="42" width="8" height="31" fill={`url(#${goldRibbonId})`} />

        {/* Vault lid */}
        <rect x="33" y="41" width="46" height="11" rx="3.8" fill="#FFFDF8" />
        <rect x="33" y="48.5" width="46" height="3.5" rx="1.5" fill="#DFD5BF" />
        <rect x="52" y="41" width="8" height="11" fill={`url(#${goldRibbonId})`} />

        {/* Sculpted ribbon bow loops */}
        <path
          d="M56 41C51 31 40 31.5 41.5 38.5C42.5 42.5 51 42 56 41Z"
          fill={`url(#${goldRibbonId})`}
          stroke="#FFF8DF"
          strokeWidth="0.9"
          strokeOpacity="0.85"
        />
        <path
          d="M56 41C61 31 72 31.5 70.5 38.5C69.5 42.5 61 42 56 41Z"
          fill={`url(#${goldRibbonId})`}
          stroke="#FFF8DF"
          strokeWidth="0.9"
          strokeOpacity="0.85"
        />
        <circle cx="56" cy="40.5" r="3.6" fill="#FFF6D6" stroke="#B8862D" strokeWidth="1" />
      </g>

      {/* Top-down specular glass crescent sheen */}
      <path
        d="M24 47C27 31 40 20 56 20C68 20 79 26 84.5 36C72 32 50 31 24 47Z"
        fill={`url(#${sheenId})`}
      />

      {/* Crisp top star glint */}
      <g transform="translate(81, 25)">
        <path
          d="M0 -6.5L1.4 -1.4L6.5 0L1.4 1.4L0 6.5L-1.4 1.4L-6.5 0L-1.4 -1.4Z"
          fill="#FFF8DF"
        />
      </g>
    </svg>
  );
}

export default function WelcomeBonusModal({
  open,
  amount = 150,
  currency = '₹',
  localeCaption = 'Credited to Wallet',
  onConfirm
}: WelcomeBonusModalProps) {
  const reactId = useId();
  const titleId = `welcome-bonus-title-${reactId}`;
  const descId = `welcome-bonus-desc-${reactId}`;

  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<'entering' | 'open' | 'exiting'>('entering');
  const [confirming, setConfirming] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const okButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closingRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  const { symbol, figure } = formatHeroAmount(amount, currency);

  // Sync mount & GPU transition lifecycle
  useEffect(() => {
    if (open) {
      closingRef.current = false;
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (typeof document !== 'undefined') {
        previousFocusRef.current = document.activeElement as HTMLElement | null;
      }
      setMounted(true);
      setPhase('entering');

      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => setPhase('open'));
        (dialogRef.current as any).__raf2 = raf2;
      });
      const focusTimer = window.setTimeout(() => {
        okButtonRef.current?.focus({ preventScroll: true });
      }, 80);

      return () => {
        cancelAnimationFrame(raf1);
        if ((dialogRef.current as any)?.__raf2) {
          cancelAnimationFrame((dialogRef.current as any).__raf2);
        }
        window.clearTimeout(focusTimer);
      };
    }

    if (mounted) {
      setPhase('exiting');
      exitTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        setConfirming(false);
        previousFocusRef.current?.focus?.({ preventScroll: true });
      }, EXIT_MS);
      return () => {
        if (exitTimerRef.current) {
          window.clearTimeout(exitTimerRef.current);
          exitTimerRef.current = null;
        }
      };
    }
  }, [open]);

  const handleDismiss = async () => {
    if (closingRef.current || confirming) return;
    closingRef.current = true;
    setConfirming(true);
    try {
      await onConfirm?.();
    } finally {
      setConfirming(false);
    }
  };

  // Escape dismissal & strict focus trap inside modal
  useEffect(() => {
    if (!mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleDismiss();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mounted, confirming]);

  if (!mounted || typeof document === 'undefined') return null;

  const isVisible = phase === 'open';
  const isExiting = phase === 'exiting';

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, env(safe-area-inset-right))'
      }}
    >
      {/* Vignette Backdrop with blur */}
      <div
        aria-hidden="true"
        onClick={handleDismiss}
        className="absolute inset-0 cursor-pointer"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(16, 185, 129, 0.16) 0%, rgba(212, 175, 55, 0.10) 26%, rgba(5, 7, 10, 0.82) 70%)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          opacity: isVisible ? 1 : 0,
          transition: isExiting
            ? `opacity ${EXIT_MS}ms ease-in`
            : 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      />

      {/* Ambient radial gold & emerald aura behind modal */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[320px] h-[320px] sm:w-[390px] sm:h-[390px] rounded-full blur-[64px]"
        style={{
          background:
            'radial-gradient(circle at 50% 34%, rgba(245, 215, 138, 0.28) 0%, rgba(16, 185, 129, 0.20) 48%, rgba(0, 0, 0, 0) 76%)',
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? 'scale(1)' : 'scale(0.84)',
          transition: `opacity ${isExiting ? EXIT_MS : ENTER_MS}ms ease-out, transform ${isExiting ? EXIT_MS : ENTER_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
        }}
      />

      {/* Modal Container — GPU transform + opacity choreography */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="relative w-full max-w-[344px] sm:max-w-[376px] pt-11"
        style={{
          opacity: isVisible ? 1 : 0,
          transform: isVisible
            ? 'translate3d(0, 0, 0) scale(1)'
            : isExiting
            ? 'translate3d(0, 10px, 0) scale(0.94)'
            : 'translate3d(0, 20px, 0) scale(0.92)',
          transition: isExiting
            ? `transform ${EXIT_MS}ms cubic-bezier(0.4, 0, 1, 1), opacity ${EXIT_MS}ms ease-in`
            : `transform ${ENTER_MS}ms cubic-bezier(0.18, 1.12, 0.32, 1), opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)`,
          willChange: 'transform, opacity'
        }}
      >
        {/* 3D Floating Centerpiece Coin-Vault Crest */}
        <div
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-20"
          style={{
            filter:
              'drop-shadow(0 16px 26px rgba(0, 0, 0, 0.68)) drop-shadow(0 6px 18px rgba(212, 175, 55, 0.28)) drop-shadow(0 2px 10px rgba(16, 185, 129, 0.24))'
          }}
        >
          <div className={isVisible ? 'animate-wb-float' : ''}>
            <VaultGiftCrestSVG uid={reactId.replace(/:/g, '')} />
          </div>
        </div>

        {/* 1px Champagne-Gold / Emerald-Foil Gradient Border Frame */}
        <div
          className="p-[1px] rounded-[30px]"
          style={{
            background:
              'conic-gradient(from 135deg, #F6DC92 0deg, #B5872E 62deg, #10B981 138deg, rgba(16, 185, 129, 0.22) 185deg, rgba(246, 220, 146, 0.14) 245deg, #FDE8B0 305deg, #D4AF37 360deg)',
            boxShadow:
              '0 34px 72px -18px rgba(0, 0, 0, 0.85), 0 18px 40px -16px rgba(212, 175, 55, 0.22), 0 12px 34px -18px rgba(16, 185, 129, 0.25)'
          }}
        >
          {/* Deep Obsidian / Espresso-Charcoal Glass Card */}
          <div
            className="relative overflow-hidden rounded-[29px] px-6 pt-16 pb-6 text-center"
            style={{
              background:
                'linear-gradient(168deg, rgba(28, 24, 19, 0.96) 0%, rgba(14, 15, 14, 0.98) 54%, rgba(9, 19, 16, 0.98) 100%)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              boxShadow: 'inset 0 1px 0 rgba(253, 232, 176, 0.30), inset 0 -1px 0 rgba(16, 185, 129, 0.14)'
            }}
          >
            {/* Subtle top radial wash inside glass */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-[260px] h-[140px] rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(246, 220, 146, 0.20) 0%, rgba(16, 185, 129, 0.10) 50%, transparent 78%)'
              }}
            />

            {/* Confined micro-sparkle particles */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              {SPARKLES.map((sp, i) => (
                <span
                  key={i}
                  className={isVisible ? 'animate-wb-sparkle absolute rounded-full' : 'absolute rounded-full opacity-0'}
                  style={{
                    left: sp.left,
                    top: sp.top,
                    width: sp.size,
                    height: sp.size,
                    backgroundColor: sp.color,
                    boxShadow: `0 0 8px ${sp.color}`,
                    animationDelay: sp.delay
                  }}
                />
              ))}
            </div>

            {/* Subtle top-right close button */}
            <button
              type="button"
              onClick={handleDismiss}
              disabled={confirming}
              aria-label="Close welcome bonus popup"
              className="absolute top-2.5 right-2.5 z-10 w-11 h-11 rounded-full flex items-center justify-center text-stone-400 hover:text-amber-100 bg-white/5 hover:bg-white/10 border border-white/10 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
            </button>

            {/* Micro-pill */}
            <div className="relative z-10 flex justify-center">
              <span
                className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.2em]"
                style={{
                  color: '#F6DC92',
                  background: 'rgba(246, 220, 146, 0.08)',
                  border: '1px solid rgba(246, 220, 146, 0.28)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 248, 223, 0.14)'
                }}
              >
                First-Time Gift
              </span>
            </div>

            {/* Hero Figure: Metallic Gold-to-Ivory ₹150 + Single Diagonal Sheen Sweep */}
            <div className="relative z-10 mt-5 mb-2 flex justify-center">
              <div className="relative inline-flex items-baseline justify-center overflow-hidden px-3 py-1 rounded-2xl">
                <h2
                  id={titleId}
                  className="text-[62px] sm:text-[68px] font-extrabold leading-none tracking-[-0.03em] tabular-nums select-none"
                  style={{
                    backgroundImage:
                      'linear-gradient(180deg, #FFF9E6 0%, #F7DF9B 34%, #D4A441 72%, #F5D98A 100%)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                    filter: 'drop-shadow(0 6px 18px rgba(212, 175, 55, 0.26))'
                  }}
                >
                  <span className="text-[0.68em] align-top mr-1 font-bold">{symbol}</span>
                  <span>{figure}</span>
                </h2>

                {/* Single diagonal luxury light sweep across ₹150 */}
                {isVisible && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 animate-wb-sheen"
                    style={{
                      background:
                        'linear-gradient(105deg, transparent 0%, rgba(255, 250, 232, 0.52) 50%, transparent 100%)'
                    }}
                  />
                )}
              </div>
            </div>

            {/* Ultra-short single confirmation line */}
            <p
              id={descId}
              className="relative z-10 text-[15px] font-semibold tracking-tight"
              style={{ color: '#F3EFE6' }}
            >
              {localeCaption}
            </p>

            {/* Refined single receipt-style status strip */}
            <div className="relative z-10 mt-5 mb-6 flex justify-center">
              <div
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-medium tracking-wide"
                style={{
                  color: '#D6D0C4',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(246, 220, 146, 0.16)'
                }}
              >
                <span className="w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 text-emerald-300 stroke-[3]" />
                </span>
                <span>Instant</span>
                <span className="text-amber-300/60" aria-hidden="true">•</span>
                <span>One-Time Gift</span>
              </div>
            </div>

            {/* Single tactile champagne-gold primary CTA */}
            <button
              ref={okButtonRef}
              type="button"
              onClick={handleDismiss}
              disabled={confirming}
              className="relative z-10 w-full min-h-[50px] rounded-2xl text-[15px] font-extrabold tracking-[0.04em] transition-transform duration-150 active:scale-[0.975] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E0F0E] disabled:opacity-70 overflow-hidden"
              style={{
                color: '#171209',
                background:
                  'linear-gradient(180deg, #FAE4A4 0%, #E2B857 52%, #BC8A2E 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(255, 255, 255, 0.72), inset 0 -1px 0 rgba(102, 68, 12, 0.45), 0 12px 26px -10px rgba(212, 175, 55, 0.65), 0 4px 12px -4px rgba(16, 185, 129, 0.25)'
              }}
            >
              {confirming ? 'Opening...' : 'OK'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
