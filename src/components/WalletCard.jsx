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
    <div className="w-full max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-3 select-none animate-fade-up">
      <div className="fintech-card rounded-2xl p-4 sm:p-5 relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          {/* Left: Balance & Breakdown */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onWalletClick) onWalletClick();
                }}
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-[#EF4444] flex items-center gap-1.5 transition"
                title="Open Wallet Dashboard"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Wallet Balance</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setHideBalance(!hideBalance);
                  }}
                  aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                  title={hideBalance ? 'Show Balance' : 'Hide Balance'}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#EF4444] hover:bg-rose-50 transition"
                >
                  {hideBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleRefresh}
                  aria-label="Refresh wallet balance"
                  title="Refresh balance"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#EF4444] hover:bg-rose-50 transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${spinning ? 'animate-spin text-[#EF4444]' : ''}`} />
                </button>
              </div>
            </div>

            <div className="mt-1 flex items-center flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onWalletClick) onWalletClick();
                }}
                className="text-2xl sm:text-3xl font-extrabold text-slate-900 hover:text-[#EF4444] tracking-tight text-left transition tabular-nums"
              >
                {hideBalance ? (
                  <span className="tabular-nums-mono tracking-widest text-slate-400">₹ ••••••</span>
                ) : (
                  <AnimatedNumber value={balance} prefix="₹" decimals={2} />
                )}
              </button>

              {walletFlash && (
                <span
                  className={`text-xs tabular-nums-mono font-bold px-2 py-0.5 rounded-full border animate-fade-in ${
                    walletFlash.type === 'up'
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : 'text-rose-700 bg-rose-50 border-rose-200'
                  }`}
                >
                  {walletFlash.amount}
                </span>
              )}
            </div>

            {/* 4-Card Vault Breakdown */}
            <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2.5">
              <div className="fintech-subcard rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-slate-500 uppercase font-bold block truncate">Deposit</span>
                <span className="text-xs font-extrabold text-slate-800 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.depositBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
              <div className="fintech-subcard rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-violet-600 uppercase font-bold block truncate">Bonus</span>
                <span className="text-xs font-extrabold text-violet-700 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.bonusBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
              <div className="fintech-subcard rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-rose-600 uppercase font-bold block truncate">Wins</span>
                <span className="text-xs font-extrabold text-rose-700 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.winningsBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-emerald-700 uppercase font-bold block truncate">Ready</span>
                <span className="text-xs font-extrabold text-emerald-700 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.withdrawableBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
            </div>

            {/* Compact status pill */}
            <div className="mt-2.5">
              {user && !eligibility.hasDeposited && (
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" />
                  <span>Deposit ₹100 to unlock withdrawals</span>
                </div>
              )}
              {user && eligibility.hasDeposited && !eligibility.hasMetWagering && (
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                  <Clock className="w-3 h-3" />
                  <span className="tabular-nums">₹{eligibility.wageringRemaining.toFixed(2)} wagering remaining</span>
                </div>
              )}
              {user && eligibility.hasDeposited && eligibility.hasMetWagering && (
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span className="tabular-nums">Ready to withdraw ₹{eligibility.withdrawableBalance.toFixed(2)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Dual Actions */}
          <div className="flex sm:flex-col items-stretch gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sounds.playDeposit();
                onDepositClick();
              }}
              className="btn-primary flex-1 sm:flex-none px-5 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-1"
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
              className="btn-success flex-1 sm:flex-none px-5 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-1"
            >
              <ArrowUpRight className="w-4 h-4 stroke-[2.25]" />
              <span>Withdraw</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
