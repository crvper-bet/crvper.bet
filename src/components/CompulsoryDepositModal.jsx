import React from 'react';
import { ArrowRight, ShieldAlert, Sparkles, X } from 'lucide-react';
import { AccessibleModal } from './ui/DesignSystem';

export default function CompulsoryDepositModal({ isOpen, onClose, onGoToDeposit }) {
  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="compulsory-deposit-title"
      backdropClassName="bg-black/80 backdrop-blur-md"
      containerClassName="coral-page w-full max-w-sm fintech-card border-amber-400/50 rounded-3xl p-6 relative text-center animate-modal-in"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close deposit requirement dialog"
        className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800/70 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-400">
        <ShieldAlert className="w-7 h-7" />
      </div>

      <h3 id="compulsory-deposit-title" className="text-lg font-extrabold text-white tracking-tight">
        Verification Deposit Required
      </h3>

      <p className="text-sm text-slate-300 mt-2 leading-relaxed">
        Complete a minimum deposit of <span className="text-amber-300 font-bold tabular-nums-mono">₹100</span> to unlock account withdrawals.
      </p>

      <div className="fintech-subcard border-amber-500/20 rounded-2xl p-3.5 my-4 text-left">
        <div className="flex items-start gap-2 text-xs text-amber-200 font-medium">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>Your current balance and winnings stay 100% protected in your vault.</span>
        </div>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onGoToDeposit();
          }}
          className="btn-primary w-full py-3 px-4 text-sm flex items-center justify-center gap-2"
        >
          <span>Deposit ₹100 Now</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 text-xs font-medium text-slate-400 hover:text-white transition rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
        >
          Continue Playing
        </button>
      </div>
    </AccessibleModal>
  );
}
