import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Flame, ShieldCheck, Sparkles, Headphones } from 'lucide-react';
import { sounds } from '../services/audio';

import aviatorBannerArt from '../assets/banners/banner-aviator.svg';
import upiBannerArt from '../assets/banners/banner-upi.svg';
import partnerBannerArt from '../assets/banners/banner-partner.svg';
import supportBannerArt from '../assets/banners/banner-support.svg';

const SLIDE_DURATION_MS = 5600;
const TRANSITION_MS = 540;
const TRANSITION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SWIPE_THRESHOLD_PX = 38;

const BANNERS = [
  {
    id: 1,
    tag: 'Live Crash',
    tagIcon: Flame,
    rewardBadge: 'Dual Bet • Auto Cashout',
    title: 'Aviator Live Multiplier',
    subtitle: 'Real-time flight rounds with smooth live curves and instant cashout.',
    buttonText: 'Play Aviator',
    bgClass: 'from-[#BE123C] via-[#E11D48] to-[#FF5A5F]',
    scrimClass: 'from-[#7A0F2F]/94 via-[#BE123C]/74 to-transparent',
    ctaTextClass: 'text-[#BE123C]',
    glowColor: 'rgba(255, 107, 112, 0.32)',
    shadowClass: 'shadow-[0_18px_38px_-14px_rgba(225,29,72,0.5)]',
    artwork: aviatorBannerArt,
    artAlt: 'Stylized 3D red aircraft ascending along a glowing multiplier trail'
  },
  {
    id: 2,
    tag: 'Instant UPI',
    tagIcon: ShieldCheck,
    rewardBadge: '0% Fee • From ₹100',
    title: 'Fast & Verified Deposits',
    subtitle: 'Pay securely via GPay, PhonePe, Paytm, or BHIM with live dynamic QR.',
    buttonText: 'Deposit Now',
    bgClass: 'from-[#065F46] via-[#059669] to-[#10B981]',
    scrimClass: 'from-[#022C22]/92 via-[#065F46]/74 to-transparent',
    ctaTextClass: 'text-[#065F46]',
    glowColor: 'rgba(52, 211, 153, 0.30)',
    shadowClass: 'shadow-[0_18px_38px_-14px_rgba(5,150,105,0.46)]',
    artwork: upiBannerArt,
    artAlt: 'Stylized 3D emerald vault card with gold coins and verification shield'
  },
  {
    id: 3,
    tag: 'Partner Hub',
    tagIcon: Sparkles,
    rewardBadge: '20% Recurring Share',
    title: 'Earn Lifetime Commission',
    subtitle: 'Invite players and track approved deposits & payouts in real time.',
    buttonText: 'Promotion Hub',
    bgClass: 'from-[#4C1D95] via-[#6D28D9] to-[#8B5CF6]',
    scrimClass: 'from-[#2E1065]/94 via-[#4C1D95]/74 to-transparent',
    ctaTextClass: 'text-[#5B21B6]',
    glowColor: 'rgba(167, 139, 250, 0.30)',
    shadowClass: 'shadow-[0_18px_38px_-14px_rgba(109,40,217,0.46)]',
    artwork: partnerBannerArt,
    artAlt: 'Stylized 3D ascending commission bars, glass trophy, and referral nodes'
  },
  {
    id: 4,
    tag: '24/7 Support',
    tagIcon: Headphones,
    rewardBadge: 'Direct Admin Desk',
    title: 'Priority Player Support',
    subtitle: 'Quick help for deposits, withdrawals, and account verification.',
    buttonText: 'Open Support',
    bgClass: 'from-[#9F1239] via-[#E11D48] to-[#FB7185]',
    scrimClass: 'from-[#4C0519]/94 via-[#881337]/74 to-transparent',
    ctaTextClass: 'text-[#9F1239]',
    glowColor: 'rgba(251, 113, 133, 0.32)',
    shadowClass: 'shadow-[0_18px_38px_-14px_rgba(190,18,60,0.45)]',
    artwork: supportBannerArt,
    artAlt: 'Stylized 3D concierge headset above illuminated chat bubbles'
  }
];

function getPrefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function BannerCarousel({ onActionClick }) {
  // Single atomic slide state ensures directional crossfade never glitches or overlaps wrong way
  const [slideState, setSlideState] = useState({ index: 0, prevIndex: null, direction: 1, epoch: 0 });
  const [isPaused, setIsPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(() => (typeof document !== 'undefined' ? document.hidden : false));
  const [reducedMotion, setReducedMotion] = useState(getPrefersReducedMotion);
  const pointerStartRef = useRef({ x: 0, y: 0, active: false });

  const { index: currentIndex, prevIndex, direction, epoch } = slideState;
  const paused = isPaused || isTabHidden;

  // Respect prefers-reduced-motion dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Pause rotation cleanly when browser tab is backgrounded
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Preload next & previous slide assets eagerly to guarantee zero flash / CLS = 0
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const nextIdx = (currentIndex + 1) % BANNERS.length;
    const prevIdx = (currentIndex - 1 + BANNERS.length) % BANNERS.length;
    [nextIdx, prevIdx].forEach((i) => {
      const img = new Image();
      img.src = BANNERS[i].artwork;
    });
  }, [currentIndex]);

  const goTo = useCallback((targetIdx, forcedDirection = null) => {
    setSlideState((prev) => {
      const normalized = ((targetIdx % BANNERS.length) + BANNERS.length) % BANNERS.length;
      if (normalized === prev.index) return prev;
      const inferredDir =
        forcedDirection !== null
          ? forcedDirection
          : normalized > prev.index
          ? 1
          : -1;
      return {
        index: normalized,
        prevIndex: prev.index,
        direction: inferredDir,
        epoch: prev.epoch + 1
      };
    });
  }, []);

  const goNext = useCallback(() => goTo(currentIndex + 1, 1), [currentIndex, goTo]);
  const goPrev = useCallback(() => goTo(currentIndex - 1, -1), [currentIndex, goTo]);

  // Auto-advance (paused on hover, focus, active touch, background tab, or reduced motion)
  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = setInterval(() => {
      setSlideState((prev) => ({
        index: (prev.index + 1) % BANNERS.length,
        prevIndex: prev.index,
        direction: 1,
        epoch: prev.epoch + 1
      }));
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [paused, reducedMotion, epoch]);

  const handlePointerDown = (e) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY, active: true };
    setIsPaused(true);
  };

  const handlePointerUp = (e) => {
    if (!pointerStartRef.current.active) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    pointerStartRef.current.active = false;
    setIsPaused(false);

    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
      sounds.playClick();
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      sounds.playClick();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      sounds.playClick();
      goPrev();
    }
  };

  const activeBanner = BANNERS[currentIndex];

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured promotions"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="relative w-full max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-3 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 rounded-[24px]"
    >
      {/* Fixed-height GPU-composited stage guarantees CLS = 0 and prevents flickering/jumps */}
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartRef.current.active = false;
          setIsPaused(false);
        }}
        className={`group relative w-full h-[192px] sm:h-[224px] rounded-[22px] overflow-hidden touch-pan-y ring-1 ring-white/40 transition-shadow duration-500 ${activeBanner.shadowClass}`}
      >
        {BANNERS.map((banner, idx) => {
          const isActive = idx === currentIndex;
          const isExiting = idx === prevIndex && prevIndex !== currentIndex;
          const TagIcon = banner.tagIcon;

          // Directional GPU transforms (translate3d + scale + opacity)
          const tx = isActive
            ? '0px'
            : isExiting
            ? `${direction > 0 ? '-24px' : '24px'}`
            : `${direction > 0 ? '24px' : '-24px'}`;
          const scale = isActive ? 1 : 0.985;

          const textDelay = isActive && !reducedMotion ? '80ms' : '0ms';
          const textTx = isActive ? '0px' : '8px';

          return (
            <article
              key={banner.id}
              aria-hidden={!isActive}
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${BANNERS.length}: ${banner.title}`}
              className={`absolute inset-0 bg-gradient-to-br ${banner.bgClass} text-white will-change-[transform,opacity] ${
                isActive ? 'z-20 pointer-events-auto' : isExiting ? 'z-10 pointer-events-none' : 'z-0 pointer-events-none'
              }`}
              style={{
                opacity: isActive ? 1 : 0,
                transform: `translate3d(${tx}, 0, 0) scale(${scale})`,
                transitionProperty: 'transform, opacity',
                transitionDuration: reducedMotion ? '0ms' : `${TRANSITION_MS}ms`,
                transitionTimingFunction: TRANSITION_EASING
              }}
            >
              {/* Glossy Top Rim Highlight */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/75 to-transparent pointer-events-none z-20"
              />

              {/* Subtle Diagonal Glass Sheen & Ambient Depth Glow */}
              <div
                aria-hidden="true"
                className="absolute -top-24 -left-16 w-72 h-72 rounded-full bg-white/14 blur-3xl pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute -bottom-16 right-8 w-64 h-44 rounded-full blur-3xl pointer-events-none"
                style={{ backgroundColor: banner.glowColor }}
              />

              {/* Custom 3D-Shaded Artwork anchored cleanly on the right */}
              <div
                className={`absolute inset-y-0 -right-10 sm:right-2 w-[82%] sm:w-[66%] flex items-center justify-end pointer-events-none overflow-hidden ${
                  isActive && !reducedMotion ? 'animate-hero-float' : ''
                }`}
              >
                <img
                  src={banner.artwork}
                  alt={banner.artAlt}
                  width={640}
                  height={360}
                  loading="eager"
                  decoding="async"
                  draggable={false}
                  className="h-full w-auto max-w-none object-contain object-right opacity-95 drop-shadow-[0_14px_24px_rgba(0,0,0,0.22)]"
                />
              </div>

              {/* High-Contrast Directional Scrim */}
              <div
                aria-hidden="true"
                className={`absolute inset-0 bg-gradient-to-r ${banner.scrimClass} pointer-events-none z-10`}
              />

              {/* Copy & CTA Stack with subtle staggeredGPU settle */}
              <div
                className="relative z-20 h-full px-4 sm:pl-12 sm:pr-7 py-4 sm:py-5 flex flex-col justify-between max-w-[78%] sm:max-w-[56%] will-change-[transform,opacity]"
                style={{
                  opacity: isActive ? 1 : 0,
                  transform: `translate3d(0, ${textTx}, 0)`,
                  transitionProperty: 'transform, opacity',
                  transitionDuration: reducedMotion ? '0ms' : '420ms',
                  transitionDelay: textDelay,
                  transitionTimingFunction: TRANSITION_EASING
                }}
              >
                <div>
                  {/* Layered Frosted Glass Badges */}
                  <div className="flex items-center flex-wrap gap-1.5 mb-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/22 backdrop-blur-md border border-white/35 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                      <TagIcon className="w-3 h-3 shrink-0" />
                      <span>{banner.tag}</span>
                    </span>
                    <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-950/28 backdrop-blur-md border border-white/22 text-[10px] font-bold text-white/95">
                      {banner.rewardBadge}
                    </span>
                  </div>

                  <h2 className="text-[19px] sm:text-[26px] font-extrabold text-white tracking-[-0.02em] leading-[1.12] drop-shadow-[0_2px_6px_rgba(0,0,0,0.22)]">
                    {banner.title}
                  </h2>
                  <p className="text-[11.5px] sm:text-[13px] text-white/92 font-medium mt-1.5 leading-snug line-clamp-2 max-w-md drop-shadow-[0_1px_3px_rgba(0,0,0,0.18)]">
                    {banner.subtitle}
                  </p>
                </div>

                {/* Primary CTA (zero collision with dots on 360px) */}
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      sounds.playClick();
                      onActionClick(banner.id);
                    }}
                    className={`min-h-[38px] sm:min-h-[42px] inline-flex items-center gap-1 px-4 sm:px-5 py-1.5 rounded-full bg-white hover:bg-rose-50 ${banner.ctaTextClass} font-extrabold text-xs sm:text-[13px] shadow-[0_10px_22px_-6px_rgba(0,0,0,0.34)] active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white`}
                  >
                    <span>{banner.buttonText}</span>
                    <ChevronRight className="w-3.5 h-3.5 stroke-[2.75]" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        {/* Hover-Revealed Desktop Glass Arrow Controls */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sounds.playClick();
            goPrev();
          }}
          aria-label="Previous slide"
          className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-slate-950/28 hover:bg-slate-950/48 backdrop-blur-md border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sounds.playClick();
            goNext();
          }}
          aria-label="Next slide"
          className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-slate-950/28 hover:bg-slate-950/48 backdrop-blur-md border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Bottom-Right Accessible Progress Pill Indicators (generous mobile touch targets) */}
        <div
          aria-label="Slide pagination"
          className="absolute bottom-1.5 right-2.5 sm:bottom-2 sm:right-3.5 z-30 flex items-center"
        >
          {BANNERS.map((b, i) => {
            const active = i === currentIndex;
            return (
              <button
                key={b.id}
                type="button"
                aria-label={`Go to slide ${i + 1}: ${b.title}`}
                aria-current={active ? 'true' : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  sounds.playClick();
                  goTo(i);
                }}
                className="py-2 px-1 flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span
                  className={`relative block h-1.5 rounded-full overflow-hidden transition-all duration-300 ${
                    active ? 'w-7 bg-white/35' : 'w-1.5 bg-white/50 hover:bg-white/85'
                  }`}
                >
                  {active && (
                    <span
                      key={epoch}
                      className={`absolute inset-0 rounded-full bg-white ${
                        reducedMotion ? '' : 'animate-banner-progress'
                      }`}
                      style={
                        reducedMotion
                          ? { transform: 'scaleX(1)' }
                          : { animationPlayState: paused ? 'paused' : 'running' }
                      }
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
