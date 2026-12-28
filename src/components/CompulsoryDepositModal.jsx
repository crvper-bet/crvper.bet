import React from 'react';
import { ArrowRight, ShieldAlert, Sparkles, X } from 'lucide-react';
import { AccessibleModal } from './ui/DesignSystem';

export default function CompulsoryDepositModal({ isOpen, onClose, onGoToDeposit }) {
  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="compulsory-deposit-title"
      backdropClassName="bg-slate-950/55 backdrop-blur-sm"
      containerClassName="w-full max-w-sm bg-white border border-amber-200 text-slate-900 rounded-3xl p-6 relative text-center shadow-[0_24px_60px_-20px_rgba(15,23,42,0.3)] animate-modal-in"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close deposit requirement dialog"
        className="absolute top-3.5 right-3.5 w-9 h-9 flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl hover:bg-rose-50 transition"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
        <ShieldAlert className="w-7 h-7" />
      </div>

      <h3 id="compulsory-deposit-title" className="text-lg font-extrabold text-slate-900 tracking-tight">
        Verification Deposit Required
      </h3>

      <p className="text-sm text-slate-600 mt-2 leading-relaxed">
        Complete a minimum deposit of <span className="text-amber-700 font-extrabold tabular-nums">₹100</span> to unlock account withdrawals.
      </p>

      <div className="bg-amber-50/75 border border-amber-200 rounded-2xl p-3.5 my-4 text-left">
        <div className="flex items-start gap-2 text-xs text-amber-900 font-semibold">
          <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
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
          className="btn-primary w-full min-h-[46px] py-3 px-4 text-sm font-bold flex items-center justify-center gap-2"
        >
          <span>Deposit ₹100 Now</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[40px] py-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition rounded-xl hover:bg-rose-50"
        >
          Continue Playing
        </button>
      </div>
    </AccessibleModal>
  );
}
