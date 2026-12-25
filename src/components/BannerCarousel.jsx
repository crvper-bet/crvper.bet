import React, { useState, useEffect } from 'react';
import { Gift, Zap, Headphones, ChevronRight, ArrowUpRight } from 'lucide-react';
import { sounds } from '../services/audio';

const BANNERS = [
  {
    id: 1,
    tag: 'Welcome Bonus',
    title: '₹150 Instant Welcome Credit',
    subtitle: 'Automatically credited on signup. Explore all 6 provably fair games with live INR settlements.',
    buttonText: 'Start Playing',
    gradient: 'from-[#0e1a33] via-[#0c1428] to-[#0a1020]',
    accentBorder: 'border-blue-500/25',
    tagStyle: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
    btnStyle: 'btn-primary',
    glow: 'from-blue-500/20 to-violet-500/10',
    icon: Gift
  },
  {
    id: 2,
    tag: 'Instant Banking',
    title: 'Direct Zero-Fee UPI Deposits',
    subtitle: 'Pay securely via PhonePe, GPay, or Paytm starting from ₹100 with fast admin verification.',
    buttonText: 'Add Funds',
    gradient: 'from-[#0c1f29] via-[#0b1526] to-[#09101f]',
    accentBorder: 'border-emerald-500/25',
    tagStyle: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    btnStyle: 'btn-success',
    glow: 'from-emerald-500/18 to-blue-500/10',
    icon: Zap
  },
  {
    id: 3,
    tag: 'Partner Program',
    title: 'Earn 20% Lifetime Commission',
    subtitle: 'Share your referral link and track live commissions, pending payouts, and settlements effortlessly.',
    buttonText: 'Open Promoter Hub',
    gradient: 'from-[#1a1333] via-[#111329] to-[#0a1020]',
    accentBorder: 'border-violet-500/30',
    tagStyle: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    btnStyle: 'btn-violet',
    glow: 'from-violet-500/22 to-blue-500/12',
    icon: ArrowUpRight
  },
  {
    id: 4,
    tag: '24/7 Concierge',
    title: 'Priority Support Desk',
    subtitle: 'Fast verification for deposits, withdrawals, and account queries directly from our admin team.',
    buttonText: 'Open Support',
    gradient: 'from-[#171829] via-[#101424] to-[#0a1020]',
    accentBorder: 'border-amber-500/25',
    tagStyle: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    btnStyle: 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-semibold rounded-xl shadow-[0_10px_24px_-8px_rgba(245,158,11,0.4)] transition-all duration-150 active:scale-[0.98]',
    glow: 'from-amber-500/16 to-violet-500/8',
    icon: Headphones
  }
];

export default function BannerCarousel({ onActionClick }) {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % BANNERS.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const banner = BANNERS[currentIndex];
  const Icon = banner.icon;

  return (
    <div className="relative w-full max-w-5xl mx-auto px-4 mt-4 select-none">
      <div
        key={banner.id}
        className={`relative overflow-hidden rounded-3xl p-5 sm:p-7 bg-gradient-to-br ${banner.gradient} border ${banner.accentBorder} shadow-card animate-fade-in`}
      >
        {/* Subtle ambient gradient orb */}
        <div className={`absolute -right-12 -top-12 w-64 h-64 rounded-full bg-gradient-to-br ${banner.glow} blur-3xl pointer-events-none`} />
        <div className="absolute right-6 top-1/2 -translate-y-1/2 opacity-[0.09] sm:opacity-[0.14] pointer-events-none hidden xs:block">
          <Icon className="w-28 h-28 sm:w-40 sm:h-40 text-white stroke-[1.25]" />
        </div>

        <div className="relative z-10 max-w-full sm:max-w-lg">
          <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[10px] font-bold tracking-wider uppercase mb-3 ${banner.tagStyle}`}>
            {banner.tag}
          </span>
          <h2 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
            {banner.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300/90 mt-2 leading-relaxed max-w-md">
            {banner.subtitle}
          </p>

          <div className="mt-5 flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onActionClick(banner.id);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm ${banner.btnStyle}`}
            >
              <span>{banner.buttonText}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Indicator dots */}
        <div className="absolute bottom-5 right-5 flex items-center gap-1.5 z-10">
          {BANNERS.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => {
                sounds.playClick();
                setCurrentIndex(i);
              }}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === currentIndex
                  ? 'w-6 bg-gradient-to-r from-blue-400 to-violet-400'
                  : 'w-1.5 bg-slate-700 hover:bg-slate-500'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
