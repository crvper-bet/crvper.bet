import React, { useState } from 'react';
import { RefreshCw, Plus, ArrowUpRight, Eye, EyeOff, CheckCircle2, Clock, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { storage } from '../services/storage';
import { AnimatedNumber } from './ui/DesignSystem';
import { BalanceTicker } from './motion/BalanceTicker';
import { TactileButton } from './motion/TactileButton';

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
      <div className="fintech-card obsidian-gold-rim rounded-2xl p-4 sm:p-5 relative overflow-hidden">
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
                className="text-[11px] font-bold uppercase tracking-wider text-slate-300 hover:text-[#f0ca6c] flex items-center gap-1.5 transition"
                title="Open Wallet Dashboard"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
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
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#f0ca6c] hover:bg-white/5 transition"
                >
                  {hideBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleRefresh}
                  aria-label="Refresh wallet balance"
                  title="Refresh balance"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#f0ca6c] hover:bg-white/5 transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${spinning ? 'animate-spin text-[#f0ca6c]' : ''}`} />
                </button>
              </div>
            </div>

            <div className="mt-1.5 flex items-center flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onWalletClick) onWalletClick();
                }}
                className="text-left transition hover:opacity-90"
              >
                <BalanceTicker
                  value={balance}
                  decimals={2}
                  hidden={hideBalance}
                  className="text-champagne"
                />
              </button>

              {walletFlash && (
                <span
                  className={`text-xs num-display font-bold px-2 py-0.5 rounded-full border animate-fade-in ${
                    walletFlash.type === 'up'
                      ? 'text-emerald-300 bg-emerald-950/90 border-emerald-400/50'
                      : 'text-rose-300 bg-rose-950/90 border-rose-400/50'
                  }`}
                >
                  {walletFlash.amount}
                </span>
              )}
            </div>

            {/* 4-Card Vault Breakdown */}
            <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2.5">
              <div className="fintech-subcard rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-slate-400 uppercase font-bold block truncate">Deposit</span>
                <span className="text-xs font-extrabold text-slate-100 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.depositBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
              <div className="fintech-subcard rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-violet-300 uppercase font-bold block truncate">Bonus</span>
                <span className="text-xs font-extrabold text-violet-200 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.bonusBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
              <div className="fintech-subcard rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-[#f0ca6c] uppercase font-bold block truncate">Wins</span>
                <span className="text-xs font-extrabold text-amber-100 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.winningsBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
              <div className="bg-emerald-950/70 border border-emerald-500/40 rounded-xl px-2 py-1.5 text-center sm:text-left">
                <span className="text-[10px] text-emerald-300 uppercase font-bold block truncate">Ready</span>
                <span className="text-xs font-extrabold text-emerald-200 block truncate tabular-nums">
                  {hideBalance ? '•••' : <AnimatedNumber value={eligibility.withdrawableBalance} prefix="₹" decimals={0} />}
                </span>
              </div>
            </div>

            {/* Compact status pill */}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {user && !eligibility.hasDeposited && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-300/35 text-amber-200 text-[11px] font-semibold whitespace-nowrap max-w-full">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span className="truncate">Deposit ₹100 to unlock withdrawals</span>
                </div>
              )}
              {user && eligibility.hasDeposited && !eligibility.hasMetWagering && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-200 text-[11px] font-semibold whitespace-nowrap max-w-full">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span className="tabular-nums truncate">₹{eligibility.wageringRemaining.toFixed(2)} wagering remaining</span>
                </div>
              )}
              {user && eligibility.hasDeposited && eligibility.hasMetWagering && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold whitespace-nowrap max-w-full">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span className="tabular-nums truncate">Ready to withdraw ₹{eligibility.withdrawableBalance.toFixed(2)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Dual Tactile Actions */}
          <div className="flex sm:flex-col items-stretch gap-2 shrink-0">
            <TactileButton
              variant="emerald"
              sound="chip"
              onClick={() => {
                sounds.playDeposit();
                onDepositClick();
              }}
              className="flex-1 sm:flex-none px-5 text-xs sm:text-sm"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Deposit</span>
            </TactileButton>

            <TactileButton
              variant="gold"
              sound="click"
              onClick={() => {
                sounds.playWithdraw();
                onWithdrawClick();
              }}
              className="flex-1 sm:flex-none px-5 text-xs sm:text-sm"
            >
              <ArrowUpRight className="w-4 h-4 stroke-[2.25]" />
              <span>Withdraw</span>
            </TactileButton>
          </div>
        </div>
      </div>
    </div>
  );
}
