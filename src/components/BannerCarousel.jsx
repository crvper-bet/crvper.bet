import React, { useState, useEffect } from 'react';
import { Gift, Zap, Headphones, ChevronRight, ArrowUpRight } from 'lucide-react';
import { sounds } from '../services/audio';

const BANNERS = [
  {
    id: 1,
    tag: 'Hot Crash',
    title: 'Aviator Live Multiplier',
    subtitle: 'Instant takeoff every few seconds with dual bet panels & auto cashout.',
    buttonText: 'Play Aviator',
    gradient: 'from-[#FF5A5F] via-[#EF4444] to-[#FB7185]',
    icon: Zap
  },
  {
    id: 2,
    tag: 'Instant UPI',
    title: 'Zero-Fee Deposits from ₹100',
    subtitle: 'Pay smoothly via GPay, PhonePe, Paytm, or BHIM with live QR.',
    buttonText: 'Deposit Now',
    gradient: 'from-[#059669] via-[#10B981] to-[#34D399]',
    icon: Gift
  },
  {
    id: 3,
    tag: 'Partner Program',
    title: 'Earn 20% Lifetime Commission',
    subtitle: 'Invite friends and track live commissions & instant payout requests.',
    buttonText: 'Promotion Hub',
    gradient: 'from-[#7C3AED] via-[#8B5CF6] to-[#A78BFA]',
    icon: ArrowUpRight
  },
  {
    id: 4,
    tag: '24/7 Concierge',
    title: 'Priority Support Desk',
    subtitle: 'Direct help for deposits, withdrawals, and account verification.',
    buttonText: 'Open Support',
    gradient: 'from-[#E11D48] via-[#F43F5E] to-[#FB7185]',
    icon: Headphones
  }
];

export default function BannerCarousel({ onActionClick }) {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % BANNERS.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  const banner = BANNERS[currentIndex];
  const Icon = banner.icon;

  return (
    <div className="relative w-full max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-3 select-none">
      <div
        key={banner.id}
        className={`relative overflow-hidden rounded-2xl p-4 sm:p-6 bg-gradient-to-br ${banner.gradient} text-white shadow-[0_10px_24px_-10px_rgba(239,68,68,0.4)] animate-fade-in`}
      >
        <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-white/15 blur-2xl pointer-events-none" />
        <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-20 pointer-events-none">
          <Icon className="w-24 h-24 sm:w-32 sm:h-32 text-white stroke-[1.5]" />
        </div>

        <div className="relative z-10 max-w-[82%] sm:max-w-lg">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/22 border border-white/30 text-[10px] font-bold tracking-wider uppercase mb-2">
            {banner.tag}
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight leading-tight">
            {banner.title}
          </h2>
          <p className="text-xs text-white/90 mt-1 leading-snug max-w-md">
            {banner.subtitle}
          </p>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onActionClick(banner.id);
            }}
            className="mt-3 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white text-slate-900 font-bold text-xs shadow-sm hover:bg-rose-50 active:scale-95 transition"
          >
            <span>{banner.buttonText}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Indicator dots */}
        <div className="absolute bottom-3.5 right-4 flex items-center gap-1.5 z-10">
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
                i === currentIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
