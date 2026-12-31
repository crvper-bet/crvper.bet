import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Flame, ShieldCheck, Crown, Headphones } from 'lucide-react';
import { sounds } from '../services/audio';

import heroArenaImg from '../assets/banners/hero-arena.jpg';
import heroPlinkoImg from '../assets/banners/hero-plinko.jpg';
import heroClimbImg from '../assets/banners/hero-climb.jpg';
import heroCitadelImg from '../assets/banners/hero-citadel.jpg';

const SLIDE_DURATION_MS = 6200;
const TRANSITION_MS = 720;
const TRANSITION_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';
const SWIPE_THRESHOLD_PX = 36;

const BANNERS = [
  {
    id: 1,
    tag: 'Live Arena',
    tagIcon: Flame,
    metaBadge: 'Instant Settlement',
    title: 'WinGo Color Trading & Aviator',
    subtitle: 'Live colour prediction rounds, crash multipliers, and real-time balance updates.',
    buttonText: 'Enter Live Arena',
    image: heroArenaImg,
    imageAlt: 'Glossy ruby, emerald, and violet glass spheres floating over black veined marble with warm rim light',
    objectPosition: 'object-[68%_50%] sm:object-[64%_50%]',
    scrimStyle:
      'linear-gradient(95deg, rgba(10, 12, 18, 0.94) 0%, rgba(12, 14, 22, 0.80) 40%, rgba(12, 14, 22, 0.24) 72%, rgba(12, 14, 22, 0.08) 100%)',
    accentDot: 'bg-[#FF5A5F]',
    ctaClass: 'bg-white text-slate-950 hover:bg-rose-50',
    accentBorder: 'border-rose-400/35',
    shadowClass: 'shadow-[0_22px_48px_-18px_rgba(15,23,42,0.58)]',
    bokehColor: 'rgba(255, 90, 95, 0.45)',
    fallbackBg: '#0B0D12'
  },
  {
    id: 2,
    tag: 'Instant UPI',
    tagIcon: ShieldCheck,
    metaBadge: '0% Fee • From ₹100',
    title: 'Instant UPI Deposits & Withdrawals',
    subtitle: 'Fast, verified QR UPI gaming via GPay, PhonePe, Paytm, or BHIM.',
    buttonText: 'Deposit Now',
    image: heroPlinkoImg,
    imageAlt: 'Illuminated royal plum 3D Plinko pyramid with chrome pegs and glowing gold spheres',
    objectPosition: 'object-[56%_52%] sm:object-[55%_54%]',
    scrimStyle:
      'linear-gradient(95deg, rgba(22, 9, 36, 0.95) 0%, rgba(30, 12, 48, 0.82) 42%, rgba(30, 12, 48, 0.28) 74%, rgba(22, 9, 36, 0.12) 100%)',
    accentDot: 'bg-amber-400',
    ctaClass: 'bg-gradient-to-r from-amber-300 to-amber-400 text-slate-950 hover:brightness-105',
    accentBorder: 'border-amber-300/40',
    shadowClass: 'shadow-[0_22px_48px_-18px_rgba(76,29,149,0.56)]',
    bokehColor: 'rgba(251, 191, 36, 0.42)',
    fallbackBg: '#160924'
  },
  {
    id: 3,
    tag: 'Partner Program',
    tagIcon: Crown,
    metaBadge: '20% Recurring Share',
    title: 'Earn Lifetime Commission',
    subtitle: 'Invite players and track approved deposits & payouts live.',
    buttonText: 'Promotion Hub',
    image: heroClimbImg,
    imageAlt: 'Golden sunlit staircase ascending through volumetric clouds with glowing emerald steps',
    objectPosition: 'object-[70%_46%] sm:object-[64%_46%]',
    scrimStyle:
      'linear-gradient(95deg, rgba(24, 15, 7, 0.94) 0%, rgba(36, 22, 10, 0.78) 42%, rgba(36, 22, 10, 0.22) 74%, rgba(24, 15, 7, 0.08) 100%)',
    accentDot: 'bg-emerald-400',
    ctaClass: 'bg-white text-amber-950 hover:bg-amber-50',
    accentBorder: 'border-amber-300/40',
    shadowClass: 'shadow-[0_22px_48px_-18px_rgba(120,53,15,0.5)]',
    bokehColor: 'rgba(252, 211, 77, 0.42)',
    fallbackBg: '#1C1308'
  },
  {
    id: 4,
    tag: '24/7 Concierge',
    tagIcon: Headphones,
    metaBadge: 'Direct Admin Desk',
    title: 'Priority Player Support',
    subtitle: 'Official assistance for deposits, payouts & account safety.',
    buttonText: 'Open Support',
    image: heroCitadelImg,
    imageAlt: 'Illuminated sapphire and cyan glass tower rising through glowing twilight clouds',
    objectPosition: 'object-[56%_36%] sm:object-[54%_38%]',
    scrimStyle:
      'linear-gradient(95deg, rgba(6, 17, 32, 0.94) 0%, rgba(8, 24, 44, 0.78) 42%, rgba(8, 24, 44, 0.26) 74%, rgba(6, 17, 32, 0.1) 100%)',
    accentDot: 'bg-cyan-300',
    ctaClass: 'bg-white text-slate-950 hover:bg-cyan-50',
    accentBorder: 'border-cyan-300/35',
    shadowClass: 'shadow-[0_22px_48px_-18px_rgba(12,74,110,0.58)]',
    bokehColor: 'rgba(56, 189, 248, 0.45)',
    fallbackBg: '#061120'
  }
];

function getPrefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function BannerCarousel({ onActionClick }) {
  const [slideState, setSlideState] = useState({ index: 0, prevIndex: null, direction: 1, epoch: 0 });
  const [loadedMap, setLoadedMap] = useState({});
  const [isPaused, setIsPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(() => (typeof document !== 'undefined' ? document.hidden : false));
  const [reducedMotion, setReducedMotion] = useState(getPrefersReducedMotion);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0 });
  const [dragOffset, setDragOffset] = useState(0);

  const stageRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, active: false });

  const { index: currentIndex, prevIndex, direction, epoch } = slideState;
  const paused = isPaused || isTabHidden;

  // Dynamic reduced-motion listener
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Pause auto-rotation cleanly while tab is backgrounded
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Eagerly preload adjacent slides so crossfades never flash or stall
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const ids = [(currentIndex + 1) % BANNERS.length, (currentIndex - 1 + BANNERS.length) % BANNERS.length];
    ids.forEach((i) => {
      const b = BANNERS[i];
      if (!loadedMap[b.id]) {
        const img = new Image();
        img.src = b.image;
        img.onload = () => setLoadedMap((m) => (m[b.id] ? m : { ...m, [b.id]: true }));
      }
    });
  }, [currentIndex, loadedMap]);

  const goTo = useCallback((targetIdx, forcedDir = null) => {
    setSlideState((prev) => {
      const normalized = ((targetIdx % BANNERS.length) + BANNERS.length) % BANNERS.length;
      if (normalized === prev.index) return prev;
      return {
        index: normalized,
        prevIndex: prev.index,
        direction: forcedDir !== null ? forcedDir : normalized > prev.index ? 1 : -1,
        epoch: prev.epoch + 1
      };
    });
  }, []);

  const goNext = useCallback(() => goTo(currentIndex + 1, 1), [currentIndex, goTo]);
  const goPrev = useCallback(() => goTo(currentIndex - 1, -1), [currentIndex, goTo]);

  // Smooth auto-rotation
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

  // Subtle GPU 3D perspective parallax on desktop pointer hover
  const handleMouseMove = (e) => {
    if (reducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({
      rx: -ny * 3.2,
      ry: nx * 3.8,
      px: nx * -10,
      py: ny * -6
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0, px: 0, py: 0 });
  };

  // Touch / pointer swipe with tactile micro drag offset
  const handlePointerDown = (e) => {
    pointerRef.current = { x: e.clientX, y: e.clientY, active: true };
    setIsPaused(true);
  };

  const handlePointerMove = (e) => {
    if (!pointerRef.current.active || reducedMotion) return;
    const dx = e.clientX - pointerRef.current.x;
    const dy = e.clientY - pointerRef.current.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDragOffset(Math.max(-36, Math.min(36, dx * 0.35)));
    }
  };

  const handlePointerEnd = (e) => {
    if (!pointerRef.current.active) return;
    const dx = e.clientX - pointerRef.current.x;
    const dy = e.clientY - pointerRef.current.y;
    pointerRef.current.active = false;
    setDragOffset(0);
    setIsPaused(false);

    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.15) {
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
      onMouseLeave={() => {
        setIsPaused(false);
        resetTilt();
      }}
      onMouseMove={handleMouseMove}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      style={{ perspective: '1200px' }}
      className="relative w-full max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-3 pb-1 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c]/80 rounded-[24px]"
    >
      {/* Fixed-height 3D stage (CLS = 0) */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={() => {
          pointerRef.current.active = false;
          setDragOffset(0);
          setIsPaused(false);
        }}
        style={{
          transform: reducedMotion
            ? 'none'
            : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translate3d(${dragOffset}px, 0, 0)`,
          transition: pointerRef.current.active
            ? 'transform 120ms ease-out'
            : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className={`group relative w-full h-[208px] sm:h-[264px] md:h-[296px] rounded-[24px] overflow-hidden touch-pan-y ring-1 ring-white/25 will-change-transform ${activeBanner.shadowClass}`}
      >
        {BANNERS.map((banner, idx) => {
          const isActive = idx === currentIndex;
          const isExiting = idx === prevIndex && prevIndex !== currentIndex;
          const isLoaded = Boolean(loadedMap[banner.id]);
          const TagIcon = banner.tagIcon;

          const tx = isActive
            ? '0px'
            : isExiting
            ? `${direction > 0 ? '-28px' : '28px'}`
            : `${direction > 0 ? '28px' : '-28px'}`;
          const scale = isActive ? 1 : 1.035;

          return (
            <article
              key={banner.id}
              aria-hidden={!isActive}
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${BANNERS.length}: ${banner.title}`}
              style={{
                backgroundColor: banner.fallbackBg,
                opacity: isActive ? 1 : 0,
                transform: `translate3d(${tx}, 0, 0) scale(${scale})`,
                transitionProperty: 'opacity, transform',
                transitionDuration: reducedMotion ? '0ms' : `${TRANSITION_MS}ms`,
                transitionTimingFunction: TRANSITION_EASING
              }}
              className={`absolute inset-0 will-change-[transform,opacity] ${
                isActive ? 'z-20 pointer-events-auto' : isExiting ? 'z-10 pointer-events-none' : 'z-0 pointer-events-none'
              }`}
            >
              {/* Shimmer loading backdrop before image finishes decoding */}
              {!isLoaded && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 animate-pulse"
                />
              )}

              {/* Full-bleed 3D artwork layer with Ken Burns drift & subtle counter-parallax */}
              <div
                className="absolute inset-[-3%] will-change-transform"
                style={{
                  transform: reducedMotion
                    ? 'none'
                    : `translate3d(${tilt.px}px, ${tilt.py}px, 0)`,
                  transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)'
                }}
              >
                <img
                  key={isActive ? `kb-${epoch}` : `idle-${banner.id}`}
                  src={banner.image}
                  alt={banner.imageAlt}
                  width={1280}
                  height={480}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  onLoad={() => setLoadedMap((m) => (m[banner.id] ? m : { ...m, [banner.id]: true }))}
                  className={`w-full h-full object-cover ${banner.objectPosition} ${
                    isActive && !reducedMotion && !paused ? 'animate-hero-kenburns' : ''
                  }`}
                />
              </div>

              {/* Left-side editorial scrim (preserves full artwork richness on right!) */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none z-10"
                style={{ background: banner.scrimStyle }}
              />
              {/* Soft bottom edge grounding */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent pointer-events-none z-10"
              />

              {/* Subtle floating ambient bokeh particles (separate depth plane) */}
              {isActive && !reducedMotion && (
                <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
                  <span
                    className="absolute top-[22%] right-[16%] w-16 h-16 rounded-full blur-2xl animate-hero-drift-a"
                    style={{ backgroundColor: banner.bokehColor }}
                  />
                  <span
                    className="absolute bottom-[18%] right-[34%] w-12 h-12 rounded-full blur-xl animate-hero-drift-b"
                    style={{ backgroundColor: banner.bokehColor }}
                  />
                </div>
              )}

              {/* Subtle one-shot glossy diagonal sheen pass on slide enter */}
              {isActive && !reducedMotion && (
                <div
                  key={`sheen-${epoch}`}
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none z-20 animate-hero-sheen"
                />
              )}

              {/* Crisp specular top rim highlight */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent pointer-events-none z-30"
              />

              {/* Foreground Editorial Copy & CTA (counter-layered depth) */}
              <div
                className="relative z-20 h-full px-5 sm:pl-12 sm:pr-8 py-4 sm:py-6 md:py-7 flex flex-col justify-between max-w-[82%] sm:max-w-[54%] will-change-transform"
                style={{
                  transform: reducedMotion
                    ? 'none'
                    : `translate3d(${tilt.px * -0.35}px, ${tilt.py * -0.35}px, 0)`,
                  transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)'
                }}
              >
                <div className="space-y-1.5 sm:space-y-2.5">
                  {/* Layered Eyebrow & Reward Pill */}
                  <div
                    className="flex items-center flex-wrap gap-1.5"
                    style={{
                      opacity: isActive ? 1 : 0,
                      transform: isActive ? 'translate3d(0,0,0)' : 'translate3d(0,10px,0)',
                      transition: reducedMotion ? 'none' : `opacity 480ms ${TRANSITION_EASING} 70ms, transform 480ms ${TRANSITION_EASING} 70ms`
                    }}
                  >
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/35 backdrop-blur-md border ${banner.accentBorder} text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.08em] text-white shadow-sm`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${banner.accentDot}`} />
                      <TagIcon className="w-3 h-3 shrink-0 opacity-90" />
                      <span>{banner.tag}</span>
                    </span>
                    <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[10px] font-bold text-white/95">
                      {banner.metaBadge}
                    </span>
                  </div>

                  {/* Display Headline */}
                  <h2
                    className="text-[20px] sm:text-[28px] md:text-[32px] font-extrabold text-white tracking-[-0.028em] leading-[1.08] drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]"
                    style={{
                      opacity: isActive ? 1 : 0,
                      transform: isActive ? 'translate3d(0,0,0)' : 'translate3d(0,14px,0)',
                      transition: reducedMotion ? 'none' : `opacity 540ms ${TRANSITION_EASING} 130ms, transform 540ms ${TRANSITION_EASING} 130ms`
                    }}
                  >
                    {banner.title}
                  </h2>

                  {/* Subtitle */}
                  <p
                    className="text-[12px] sm:text-[14px] text-white/90 font-medium leading-[1.4] max-w-sm line-clamp-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.48)]"
                    style={{
                      color: 'rgba(255, 255, 255, 0.92)',
                      opacity: isActive ? 1 : 0,
                      transform: isActive ? 'translate3d(0,0,0)' : 'translate3d(0,14px,0)',
                      transition: reducedMotion ? 'none' : `opacity 540ms ${TRANSITION_EASING} 190ms, transform 540ms ${TRANSITION_EASING} 190ms`
                    }}
                  >
                    {banner.subtitle}
                  </p>
                </div>

                {/* High-Contrast Primary CTA */}
                <div
                  className="pt-1 flex items-center gap-3"
                  style={{
                    opacity: isActive ? 1 : 0,
                    transform: isActive ? 'translate3d(0,0,0)' : 'translate3d(0,12px,0)',
                    transition: reducedMotion ? 'none' : `opacity 540ms ${TRANSITION_EASING} 240ms, transform 540ms ${TRANSITION_EASING} 240ms`
                  }}
                >
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      sounds.playClick();
                      onActionClick(banner.id);
                    }}
                    className={`group/cta min-h-[38px] sm:min-h-[42px] inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full font-extrabold text-xs sm:text-[13px] shadow-[0_12px_26px_-8px_rgba(0,0,0,0.52)] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${banner.ctaClass}`}
                  >
                    <span>{banner.buttonText}</span>
                    <ChevronRight className="w-3.5 h-3.5 stroke-[2.75] transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        {/* Desktop Glass Navigation Arrows */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sounds.playClick();
            goPrev();
          }}
          aria-label="Previous slide"
          className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition active:scale-95"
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
          className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Bottom-Right Frosted Progress Pill Indicators */}
        <div
          aria-label="Slide pagination"
          className="absolute bottom-2.5 right-3 sm:bottom-3.5 sm:right-5 z-30 flex items-center px-2 py-0.5 rounded-full bg-black/30 backdrop-blur-md border border-white/15"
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
                className="py-1.5 px-1 flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span
                  className={`relative block h-1.5 rounded-full overflow-hidden transition-all duration-300 ${
                    active ? 'w-7 bg-white/30' : 'w-1.5 bg-white/50 hover:bg-white/85'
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
