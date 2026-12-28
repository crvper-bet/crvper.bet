import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Flame, ShieldCheck, Sparkles, Headphones } from 'lucide-react';
import { sounds } from '../services/audio';

import aviatorBannerArt from '../assets/banners/banner-aviator.svg';
import upiBannerArt from '../assets/banners/banner-upi.svg';
import partnerBannerArt from '../assets/banners/banner-partner.svg';
import supportBannerArt from '../assets/banners/banner-support.svg';

const SLIDE_DURATION_MS = 5600;
const SWIPE_THRESHOLD_PX = 40;

const BANNERS = [
  {
    id: 1,
    tag: 'Live Crash',
    tagIcon: Flame,
    rewardBadge: 'Dual Bet • Auto Cashout',
    title: 'Aviator Live Multiplier',
    subtitle: 'Instant takeoffs every round with glowing live flight curves & instant cashout.',
    buttonText: 'Play Aviator',
    bgClass: 'from-[#BE123C] via-[#E11D48] to-[#FF5A5F]',
    scrimClass: 'from-[#881337]/92 via-[#BE123C]/72 to-transparent',
    ctaTextClass: 'text-[#BE123C]',
    shadowClass: 'shadow-[0_18px_36px_-14px_rgba(225,29,72,0.52)]',
    artwork: aviatorBannerArt,
    artAlt: '3D glossy red aircraft soaring along a luminous multiplier trail'
  },
  {
    id: 2,
    tag: 'Instant UPI',
    tagIcon: ShieldCheck,
    rewardBadge: '0% Fee • From ₹100',
    title: 'Fast & Verified Deposits',
    subtitle: 'Pay smoothly via GPay, PhonePe, Paytm, or BHIM with dynamic live QR.',
    buttonText: 'Deposit Now',
    bgClass: 'from-[#065F46] via-[#059669] to-[#10B981]',
    scrimClass: 'from-[#022C22]/90 via-[#065F46]/72 to-transparent',
    ctaTextClass: 'text-[#065F46]',
    shadowClass: 'shadow-[0_18px_36px_-14px_rgba(5,150,105,0.48)]',
    artwork: upiBannerArt,
    artAlt: '3D floating emerald vault card with gold coins and security shield'
  },
  {
    id: 3,
    tag: 'Partner Hub',
    tagIcon: Sparkles,
    rewardBadge: '20% Recurring Share',
    title: 'Earn Lifetime Commission',
    subtitle: 'Invite players and track real-time deposits & instant payout requests.',
    buttonText: 'Promotion Hub',
    bgClass: 'from-[#4C1D95] via-[#6D28D9] to-[#8B5CF6]',
    scrimClass: 'from-[#2E1065]/92 via-[#4C1D95]/72 to-transparent',
    ctaTextClass: 'text-[#5B21B6]',
    shadowClass: 'shadow-[0_18px_36px_-14px_rgba(109,40,217,0.48)]',
    artwork: partnerBannerArt,
    artAlt: '3D ascending commission bars, glass trophy, and referral nodes'
  },
  {
    id: 4,
    tag: '24/7 Support',
    tagIcon: Headphones,
    rewardBadge: 'Direct Admin Desk',
    title: 'Priority Player Support',
    subtitle: 'Fast human help for deposits, withdrawals, and account verification.',
    buttonText: 'Open Support',
    bgClass: 'from-[#9F1239] via-[#E11D48] to-[#FB7185]',
    scrimClass: 'from-[#4C0519]/92 via-[#881337]/72 to-transparent',
    ctaTextClass: 'text-[#9F1239]',
    shadowClass: 'shadow-[0_18px_36px_-14px_rgba(190,18,60,0.46)]',
    artwork: supportBannerArt,
    artAlt: '3D glossy concierge headset floating over illuminated chat bubbles'
  }
];

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function BannerCarousel({ onActionClick }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const pointerStartRef = useRef({ x: 0, y: 0, active: false });

  // Track user's prefers-reduced-motion preference dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Preload upcoming & sibling slide artwork for instant zero-CLS switching
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const nextIdx = (currentIndex + 1) % BANNERS.length;
    const img = new Image();
    img.src = BANNERS[nextIdx].artwork;
  }, [currentIndex]);

  const goTo = useCallback((idx) => {
    const normalized = ((idx % BANNERS.length) + BANNERS.length) % BANNERS.length;
    setCurrentIndex(normalized);
  }, []);

  const goNext = useCallback(() => goTo(currentIndex + 1), [currentIndex, goTo]);
  const goPrev = useCallback(() => goTo(currentIndex - 1), [currentIndex, goTo]);

  // Auto-advance (paused on hover, focus, active touch, or reduced motion)
  useEffect(() => {
    if (isPaused || reducedMotion) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % BANNERS.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [isPaused, reducedMotion, currentIndex]);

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
      {/* Fixed-height stacked stage guarantees CLS = 0 across every slide transition */}
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartRef.current.active = false;
          setIsPaused(false);
        }}
        className={`group relative w-full h-[184px] sm:h-[222px] rounded-[22px] overflow-hidden touch-pan-y transition-shadow duration-500 ${BANNERS[currentIndex].shadowClass}`}
      >
        {BANNERS.map((banner, idx) => {
          const isActive = idx === currentIndex;
          const isPrev = idx === (currentIndex - 1 + BANNERS.length) % BANNERS.length;
          const TagIcon = banner.tagIcon;

          const transformClass = isActive
            ? 'opacity-100 translate-x-0 scale-100 z-10 pointer-events-auto'
            : isPrev
            ? 'opacity-0 -translate-x-5 scale-[0.98] z-0 pointer-events-none'
            : 'opacity-0 translate-x-5 scale-[0.98] z-0 pointer-events-none';

          return (
            <article
              key={banner.id}
              aria-hidden={!isActive}
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${BANNERS.length}: ${banner.title}`}
              className={`absolute inset-0 bg-gradient-to-br ${banner.bgClass} text-white will-change-[transform,opacity] ${transformClass}`}
              style={{
                transitionProperty: 'transform, opacity',
                transitionDuration: reducedMotion ? '0ms' : '560ms',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              {/* Glossy Top Rim Highlight */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/65 to-transparent pointer-events-none z-20"
              />

              {/* Subtle 3D Soft Depth Sheen */}
              <div
                aria-hidden="true"
                className="absolute -top-20 -left-16 w-64 h-64 rounded-full bg-white/14 blur-3xl pointer-events-none"
              />

              {/* 3D Stylized Artwork (anchored cleanly right so mobile copy never collides) */}
              <div
                className={`absolute inset-y-0 -right-8 sm:right-0 w-[82%] sm:w-[68%] flex items-center justify-end pointer-events-none overflow-hidden ${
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

              {/* High-Contrast Directional Scrim (keeps headline/CTA razor crisp on mobile & desktop) */}
              <div
                aria-hidden="true"
                className={`absolute inset-0 bg-gradient-to-r ${banner.scrimClass} pointer-events-none z-10`}
              />

              {/* Content Hierarchy */}
              <div className="relative z-20 h-full px-4 sm:pl-12 sm:pr-7 py-4 sm:py-5 flex flex-col justify-between max-w-[80%] sm:max-w-[58%]">
                <div>
                  {/* Layered Glass Badges */}
                  <div className="flex items-center flex-wrap gap-1.5 mb-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md border border-white/35 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                      <TagIcon className="w-3 h-3 shrink-0" />
                      <span>{banner.tag}</span>
                    </span>
                    <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-950/28 backdrop-blur-md border border-white/20 text-[10px] font-bold text-white/95">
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

                {/* Primary High-Contrast CTA */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      sounds.playClick();
                      onActionClick(banner.id);
                    }}
                    className={`min-h-[36px] sm:min-h-[40px] inline-flex items-center gap-1 px-4 sm:px-5 py-1.5 rounded-full bg-white hover:bg-rose-50 ${banner.ctaTextClass} font-extrabold text-xs sm:text-[13px] shadow-[0_8px_20px_-6px_rgba(0,0,0,0.32)] active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white`}
                  >
                    <span>{banner.buttonText}</span>
                    <ChevronRight className="w-3.5 h-3.5 stroke-[2.75]" />
                  </button>
                  <span className="sm:hidden text-[10px] font-bold text-white/90 truncate">
                    {banner.rewardBadge}
                  </span>
                </div>
              </div>
            </article>
          );
        })}

        {/* Subtle Desktop Prev/Next Glass Controls */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sounds.playClick();
            goPrev();
          }}
          aria-label="Previous slide"
          className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-slate-950/25 hover:bg-slate-950/45 backdrop-blur-md border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition active:scale-95"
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
          className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-slate-950/25 hover:bg-slate-950/45 backdrop-blur-md border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Bottom-Right Progress Pill Indicators */}
        <div
          aria-label="Slide pagination"
          className="absolute bottom-3.5 right-4 z-30 flex items-center gap-1.5"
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
                className={`relative h-1.5 rounded-full overflow-hidden transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  active ? 'w-7 bg-white/35' : 'w-1.5 bg-white/45 hover:bg-white/80'
                }`}
              >
                {active && (
                  <span
                    key={`${currentIndex}-${isPaused ? 'p' : 'r'}`}
                    className={`absolute inset-0 rounded-full bg-white ${
                      isPaused || reducedMotion ? '' : 'animate-banner-progress'
                    }`}
                    style={
                      reducedMotion
                        ? { transform: 'scaleX(1)' }
                        : isPaused
                        ? { transform: 'scaleX(1)', opacity: 0.75 }
                        : undefined
                    }
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
