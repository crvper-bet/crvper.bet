import React, { useState } from 'react';
import { RefreshCw, Plus, ArrowUpRight, Eye, EyeOff, CheckCircle2, Clock, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { storage } from '../services/storage';
import { AnimatedNumber } from './ui/DesignSystem';

export default function WalletCard({ onDepositClick, onWithdrawClick, onWalletClick }) {
  const { user, walletFlash, refreshUser } = useAuth();
  const [spinning, setSpinning] = useState(false);
  const [hideBalance, setHideBalance] = useState(false);

  const balance = user ? Number(user.walletBalance || 0) : 150;
  const eligibility = storage.getWithdrawalEligibility(user?.id);

  const handleRefresh = (e) => {
    e.stopPropagation();
    sounds.playClick();
    setSpinning(true);
    refreshUser();
    setTimeout(() => setSpinning(false), 600);
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 mt-4 select-none animate-fade-up">
      <div className="fintech-card rounded-3xl p-5 sm:p-6 relative overflow-hidden group transition-all duration-200 hover:border-blue-500/30">
        {/* Subtle blue/violet light accent */}
        <div className="absolute -top-20 -right-16 w-52 h-52 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-16 w-48 h-48 bg-violet-500/8 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Left: Balance & Breakdown */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between sm:justify-start gap-2.5">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onWalletClick) onWalletClick();
                }}
                className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 hover:text-blue-300 flex items-center gap-2 transition rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                title="Open Wallet Dashboard"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Total Account Balance</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setHideBalance(!hideBalance);
                  }}
                  aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                  title={hideBalance ? 'Show Balance' : 'Hide Balance'}
                >
                  {hideBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleRefresh}
                  aria-label="Refresh wallet balance"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-slate-800/60 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                  title="Refresh balance"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${spinning ? 'animate-spin text-blue-400' : ''}`} />
                </button>
              </div>
            </div>

            {/* Primary Balance Display */}
            <div className="mt-2 flex items-center flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onWalletClick) onWalletClick();
                }}
                aria-label="Open full wallet overview"
                className="text-3xl sm:text-4xl font-extrabold text-white hover:text-blue-200 tracking-tight text-left transition rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
              >
                {hideBalance ? (
                  <span className="tabular-nums-mono tracking-widest text-slate-300">₹ ••••••</span>
                ) : (
                  <AnimatedNumber value={balance} prefix="₹" decimals={2} />
                )}
              </button>

              {walletFlash && (
                <span
                  className={`text-xs tabular-nums-mono font-bold px-2.5 py-1 rounded-full border animate-fade-in ${
                    walletFlash.type === 'up'
                      ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                      : 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                  }`}
                >
                  {walletFlash.amount}
                </span>
              )}
            </div>

            {/* 4-Card Vault Breakdown */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="fintech-subcard rounded-2xl px-3 py-2.5">
                <span className="text-[11px] text-slate-400 uppercase font-semibold tracking-wider block">Deposited</span>
                <span className="text-sm font-bold text-slate-100 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.depositBalance} prefix="₹" />}
                </span>
              </div>
              <div className="fintech-subcard rounded-2xl px-3 py-2.5">
                <span className="text-[11px] text-violet-300 uppercase font-semibold tracking-wider block">Bonus</span>
                <span className="text-sm font-bold text-violet-200 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.bonusBalance} prefix="₹" />}
                </span>
              </div>
              <div className="fintech-subcard rounded-2xl px-3 py-2.5">
                <span className="text-[11px] text-blue-300 uppercase font-semibold tracking-wider block">Winnings</span>
                <span className="text-sm font-bold text-blue-200 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.winningsBalance} prefix="₹" />}
                </span>
              </div>
              <div className="fintech-subcard rounded-2xl px-3 py-2.5 border-emerald-500/20">
                <span className="text-[11px] text-emerald-300 uppercase font-semibold tracking-wider block">Withdrawable</span>
                <span className="text-sm font-bold text-emerald-300 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.withdrawableBalance} prefix="₹" />}
                </span>
              </div>
            </div>

            {/* Status Pill */}
            <div className="mt-3">
              {user && !eligibility.hasDeposited && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[11px] font-medium">
                  <Lock className="w-3 h-3" />
                  <span>Deposit ₹100 to unlock withdrawals</span>
                </div>
              )}
              {user && eligibility.hasDeposited && !eligibility.hasMetWagering && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-300 text-[11px] font-medium">
                  <Clock className="w-3 h-3" />
                  <span>₹{eligibility.wageringRemaining.toFixed(2)} wagering remaining</span>
                </div>
              )}
              {user && eligibility.hasDeposited && eligibility.hasMetWagering && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px] font-medium">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Ready to withdraw ₹{eligibility.withdrawableBalance.toFixed(2)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex sm:flex-col items-stretch gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                sounds.playDeposit();
                onDepositClick();
              }}
              className="btn-primary flex-1 sm:flex-none px-6 py-3 text-sm flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Deposit</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playWithdraw();
                onWithdrawClick();
              }}
              className="btn-ghost flex-1 sm:flex-none px-6 py-2.5 text-xs flex items-center justify-center gap-1.5"
            >
              <ArrowUpRight className="w-4 h-4 text-slate-400" />
              <span>Withdraw</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
