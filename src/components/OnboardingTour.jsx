import React, { useState } from 'react';
import { Wallet, ArrowDownLeft, Flame, ShieldCheck, ArrowRight, ArrowLeft, X } from 'lucide-react';
import { AccessibleModal } from './ui/DesignSystem';
import { sounds } from '../services/audio';

const TOUR_STEPS = [
  {
    icon: Wallet,
    badge: 'Step 1 of 4 • Vault Architecture',
    title: 'Your 4-Bucket Wallet Vault',
    body: 'Track Deposited cash, Bonus credits, Game Winnings, and Withdrawable funds separately in real time.',
    accent: 'text-blue-400 bg-blue-500/15 border-blue-500/30'
  },
  {
    icon: ArrowDownLeft,
    badge: 'Step 2 of 4 • Fast UPI Banking',
    title: 'Guided 3-Step UPI Deposits',
    body: 'Scan the live QR or tap Pay with UPI, save drafts automatically, and upload your screenshot + UTR in seconds.',
    accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
  },
  {
    icon: Flame,
    badge: 'Step 3 of 4 • 6 Provably Fair Games',
    title: 'Aviator, Mines, Win Go & More',
    body: 'Play 6 instant-settlement titles with synchronized countdowns and transparent provable fairness rules.',
    accent: 'text-violet-400 bg-violet-500/15 border-violet-500/30'
  },
  {
    icon: ShieldCheck,
    badge: 'Step 4 of 4 • Shortcuts & Account Safety',
    title: 'Command Palette & Session Security',
    body: 'Press Ctrl/Cmd + K anytime to jump between games, banking, or manage active device sessions inside Account.',
    accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30'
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
      backdropClassName="bg-black/80 backdrop-blur-md"
      containerClassName="coral-page w-full max-w-md fintech-card border-rose-200 rounded-3xl p-6 space-y-5 animate-modal-in relative"
    >
      <button
        type="button"
        onClick={handleFinish}
        aria-label="Skip onboarding tour"
        className="absolute top-4 right-4 p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 transition"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="space-y-3 text-center pt-1">
        <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center mx-auto ${current.accent}`}>
          <Icon className="w-7 h-7" />
        </div>
        <span className="inline-block px-3 py-1 rounded-full bg-[#0b1220] border border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-300">
          {current.badge}
        </span>
        <h3 id="onboarding-tour-title" className="text-lg font-extrabold text-white tracking-tight">
          {current.title}
        </h3>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          {current.body}
        </p>
      </div>

      {/* Step dots */}
      <div className="flex items-center justify-center gap-1.5">
        {TOUR_STEPS.map((_, idx) => (
          <span
            key={idx}
            className={`h-1.5 rounded-full transition-all ${
              idx === step ? 'w-6 bg-blue-400' : 'w-1.5 bg-slate-700'
            }`}
          />
        ))}
      </div>

      <div className="flex items-center gap-2.5">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => { sounds.playClick(); setStep((s) => Math.max(0, s - 1)); }}
            className="btn-ghost px-4 py-2.5 text-xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        ) : (
          <button type="button" onClick={handleFinish} className="btn-ghost px-4 py-2.5 text-xs">
            Skip Tour
          </button>
        )}

        {step < TOUR_STEPS.length - 1 ? (
          <button
            type="button"
            onClick={() => { sounds.playClick(); setStep((s) => s + 1); }}
            className="btn-primary flex-1 py-2.5 text-xs flex items-center justify-center gap-1.5"
          >
            <span>Next</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="btn-success flex-1 py-2.5 text-xs font-bold"
          >
            Get Started
          </button>
        )}
      </div>
    </AccessibleModal>
  );
}
