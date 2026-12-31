import React, { useState } from 'react';
import { Wallet, ArrowDownLeft, Flame, ShieldCheck, ArrowRight, ArrowLeft, X } from 'lucide-react';
import { AccessibleModal } from './ui/DesignSystem';
import { sounds } from '../services/audio';

const TOUR_STEPS = [
  {
    icon: Wallet,
    badge: 'Step 1 of 4 • Wallet Vault',
    title: 'Your 4-Bucket Wallet Vault',
    body: 'Track Deposited cash, Bonus credits, Game Winnings, and Withdrawable funds separately in real time.',
    accent: 'text-[#f0ca6c] bg-[#f0ca6c]/15 border-[#f0ca6c]/35'
  },
  {
    icon: ArrowDownLeft,
    badge: 'Step 2 of 4 • Fast UPI Banking',
    title: 'Guided 3-Step UPI Deposits',
    body: 'Scan the live QR or tap Pay with UPI, save drafts automatically, and upload your screenshot + UTR in seconds.',
    accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/35'
  },
  {
    icon: Flame,
    badge: 'Step 3 of 4 • Provably Fair Games',
    title: 'Win Go, Aviator, Mines & Plinko',
    body: 'Play instant-settlement titles with synchronized countdowns and transparent provable fairness rules.',
    accent: 'text-violet-400 bg-violet-500/15 border-violet-500/35'
  },
  {
    icon: ShieldCheck,
    badge: 'Step 4 of 4 • Account Safety',
    title: 'Quick Search & Session Security',
    body: 'Press Ctrl/Cmd + K anytime to jump between games, banking, or manage active device sessions inside Account.',
    accent: 'text-amber-400 bg-amber-500/15 border-amber-500/35'
  }
];

export default function OnboardingTour({ isOpen, onClose }) {
  const [step, setStep] = useState(0);
  const current = TOUR_STEPS[step] || TOUR_STEPS[0];
  const Icon = current.icon;

  const handleFinish = () => {
    sounds.playClick();
    setStep(0);
    onClose();
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={handleFinish}
      labelledBy="onboarding-tour-title"
      backdropClassName="bg-slate-950/75 backdrop-blur-sm"
      containerClassName="w-full max-w-md obsidian-gold-rim text-slate-100 rounded-3xl p-6 space-y-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] animate-modal-in relative"
    >
      <button
        type="button"
        onClick={handleFinish}
        aria-label="Skip onboarding tour"
        className="absolute top-3.5 right-3.5 w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
      >
        <X className="w-4 h-4" />
      </button>

      <div key={step} className="space-y-3 text-center pt-1 animate-fade-in">
        <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center mx-auto shadow-sm ${current.accent}`}>
          <Icon className="w-7 h-7" />
        </div>
        <span className="inline-block px-3 py-1 rounded-full bg-[#f0ca6c]/15 border border-[#f0ca6c]/30 text-[11px] font-bold uppercase tracking-wider text-[#f0ca6c]">
          {current.badge}
        </span>
        <h3 id="onboarding-tour-title" className="text-lg font-extrabold text-white tracking-tight">
          {current.title}
        </h3>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xs mx-auto">
          {current.body}
        </p>
      </div>

      {/* Step dots */}
      <div className="flex items-center justify-center gap-1.5">
        {TOUR_STEPS.map((_, idx) => (
          <span
            key={idx}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              idx === step ? 'w-6 bg-[#f0ca6c]' : 'w-1.5 bg-white/20'
            }`}
          />
        ))}
      </div>

      <div className="flex items-center gap-2.5">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => { sounds.playClick(); setStep((s) => Math.max(0, s - 1)); }}
            className="btn-ghost min-h-[44px] px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="btn-ghost min-h-[44px] px-4 py-2.5 text-xs font-bold"
          >
            Skip Tour
          </button>
        )}

        {step < TOUR_STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => { sounds.playClick(); setStep((s) => s + 1); }}
            className="btn-primary min-h-[44px] flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <span>Next</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="btn-success min-h-[44px] flex-1 py-2.5 text-xs font-bold"
          >
            Get Started
          </button>
        )}
      </div>
    </AccessibleModal>
  );
}
