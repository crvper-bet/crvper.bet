import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, ArrowDownLeft, ArrowUpRight, Eye, EyeOff, ShieldCheck, ShieldAlert,
  Clock, RefreshCw, CreditCard, History
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import { sounds } from '../services/audio';
import { AnimatedNumber, StatusBadge, EmptyState } from '../components/ui/DesignSystem';

const QUICK_TOPUP_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

export default function WalletPage({ onBack, onGoToDeposit, onGoToWithdraw }) {
  const { user } = useAuth();
  const [hideBalance, setHideBalance] = useState(false);
  const [deposits, setDeposits] = useState(() =>
    user?.id ? storage.getDeposits(user.id) : []
  );
  const [withdrawals, setWithdrawals] = useState(() =>
    user?.id ? storage.getWithdrawals(user.id) : []
  );
  const [transactions, setTransactions] = useState(() =>
    user?.id ? storage.getTransactions(user.id) : []
  );
  const [activeTab, setActiveTab] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async (showSpinner = false) => {
    if (!user?.id) return;
    if (showSpinner) setRefreshing(true);
    // Instant cache display
    setDeposits(storage.getDeposits(user.id));
    setWithdrawals(storage.getWithdrawals(user.id));
    setTransactions(storage.getTransactions(user.id));
    try {
      const [depRes, wthRes, txRes] = await Promise.allSettled([
        storage.getDepositsAsync({ userId: user.id, limit: 80 }),
        storage.getWithdrawalsAsync({ userId: user.id, limit: 80 }),
        storage.getTransactionsAsync(user.id, { limit: 80 })
      ]);
      if (depRes.status === 'fulfilled' && Array.isArray(depRes.value)) setDeposits(depRes.value);
      if (wthRes.status === 'fulfilled' && Array.isArray(wthRes.value)) setWithdrawals(wthRes.value);
      if (txRes.status === 'fulfilled' && Array.isArray(txRes.value)) setTransactions(txRes.value);
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(false);
    const onRefresh = () => loadData(false);
    const events = [
      'crvper_deposits_updated',
      'crvper_deposits_changed',
      'crvper_deposit_updated',
      'crvper_withdrawals_updated',
      'crvper_withdrawals_changed',
      'crvper_withdrawal_updated',
      'crvper_transactions_updated',
      'crvper_wallet_delta',
      'crvper_user_updated',
      'focus'
    ];
    events.forEach((evt) => window.addEventListener(evt, onRefresh));
    return () => {
      events.forEach((evt) => window.removeEventListener(evt, onRefresh));
    };
  }, [user?.id]);

  if (!user) return null;

  const eligibility = storage.getWithdrawalEligibility(user.id);
  const balance = Number(user.walletBalance || 0);
  const pendingDeposits = deposits.filter(d => d.status === 'PENDING');
  const pendingWithdrawals = withdrawals.filter(w => w.status === 'PENDING');

  return (
    <div className="min-h-screen bg-[#060b14] text-slate-100 pb-28 selection:bg-blue-500/30 selection:text-white">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-[#060b14]/85 backdrop-blur-xl border-b border-slate-800/70 px-4 py-3.5">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={() => { sounds.playClick(); onBack(); }}
            aria-label="Go back"
            className="p-2 rounded-xl bg-[#0d1424] border border-slate-800 hover:border-slate-700 text-slate-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h1 className="text-sm font-bold text-white tracking-tight">Wallet &amp; Funds</h1>
            <p className="text-[10px] text-blue-400 font-semibold uppercase tracking-wider">INR Vault</p>
          </div>
          <button
            type="button"
            onClick={() => { sounds.playClick(); loadData(true); }}
            className="p-2 rounded-xl bg-[#0d1424] border border-slate-800 hover:border-slate-700 text-slate-300 transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-blue-400' : ''}`} />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto p-4 space-y-4 animate-fade-up">
        {/* Hero Wallet Card */}
        <div className="relative overflow-hidden fintech-card border-blue-500/20 rounded-3xl p-6">
          <div className="absolute -top-16 -right-16 w-48 h-48 bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-44 h-44 bg-violet-500/12 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Active Balance</span>
              </span>
              <button
                type="button"
                onClick={() => { sounds.playClick(); setHideBalance(!hideBalance); }}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800/60 transition"
              >
                {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-2 flex items-baseline gap-2">
              <div className="text-4xl font-extrabold text-white tracking-tight">
                {hideBalance ? '₹ ••••••' : <AnimatedNumber value={balance} prefix="₹" decimals={2} />}
              </div>
              <span className="text-xs font-semibold text-slate-400">INR</span>
            </div>

            {/* 4-tier Vault */}
            <div className="mt-5 pt-4 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="fintech-subcard rounded-xl p-2.5">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Deposited</span>
                <span className="text-sm font-bold text-slate-100 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.depositBalance} prefix="₹" />}
                </span>
              </div>
              <div className="fintech-subcard rounded-xl p-2.5">
                <span className="text-[10px] text-violet-300 uppercase font-semibold block">Bonus</span>
                <span className="text-sm font-bold text-violet-200 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.bonusBalance} prefix="₹" />}
                </span>
              </div>
              <div className="fintech-subcard rounded-xl p-2.5">
                <span className="text-[10px] text-blue-300 uppercase font-semibold block">Winnings</span>
                <span className="text-sm font-bold text-blue-200 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.winningsBalance} prefix="₹" />}
                </span>
              </div>
              <div className="fintech-subcard border-emerald-500/20 rounded-xl p-2.5">
                <span className="text-[10px] text-emerald-300 uppercase font-semibold block">Withdrawable</span>
                <span className="text-sm font-bold text-emerald-300 mt-0.5 block">
                  {hideBalance ? '••••' : <AnimatedNumber value={eligibility.withdrawableBalance} prefix="₹" />}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="grid grid-cols-2 gap-3 mt-5">
              <button
                type="button"
                onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
                className="btn-primary py-3 px-4 text-sm flex items-center justify-center gap-1.5"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Deposit</span>
              </button>
              <button
                type="button"
                onClick={() => { sounds.playWithdraw(); onGoToWithdraw(); }}
                className="btn-ghost py-3 px-4 text-sm flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-4 h-4 text-slate-300" />
                <span>Withdraw</span>
              </button>
            </div>
          </div>
        </div>

        {/* Wagering Tracker */}
        {!eligibility.hasMetWagering && (
          <div className="fintech-card border-blue-500/25 rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
              <span className="text-blue-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Wagering Requirement</span>
              </span>
              <span className="text-slate-300 tabular-nums-mono">
                ₹{eligibility.wageringWagered.toFixed(2)} / ₹{eligibility.wageringRequired.toFixed(2)}
              </span>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Wager ₹{eligibility.wageringRemaining.toFixed(2)} more to unlock full promotional withdrawal.
            </p>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-500 rounded-full"
                style={{
                  width: `${Math.min(100, eligibility.wageringRequired > 0 ? (eligibility.wageringWagered / eligibility.wageringRequired) * 100 : 100)}%`
                }}
              />
            </div>
          </div>
        )}

        {/* Deposit Condition Banner */}
        {!eligibility.hasDeposited && (
          <button
            type="button"
            onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
            className="w-full text-left p-4 fintech-card border-amber-500/30 rounded-2xl flex items-center justify-between gap-3 hover:border-amber-400/50 transition"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-white block">Verification Deposit Required</span>
                <span className="text-[11px] text-amber-200/80 block mt-0.5">Minimum ₹100 deposit unlocks withdrawals.</span>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-300 shrink-0">Deposit →</span>
          </button>
        )}

        {/* Quick Top-Up Chips */}
        <div className="fintech-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-blue-400" />
              <span>Quick UPI Top-Up</span>
            </span>
            <span className="text-[10px] text-slate-400 font-semibold uppercase">Min ₹100</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {QUICK_TOPUP_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
                className="py-2.5 rounded-xl fintech-subcard hover:border-blue-500/40 hover:bg-blue-500/10 text-white tabular-nums-mono font-semibold text-xs transition active:scale-[0.98]"
              >
                +₹{amt.toLocaleString('en-IN')}
              </button>
            ))}
          </div>
        </div>

        {/* Active Processing Queue */}
        {(pendingDeposits.length > 0 || pendingWithdrawals.length > 0) && (
          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 px-1 block">
              Active Processing Queue
            </span>
            {pendingDeposits.map((dep) => (
              <div key={dep.id} className="fintech-card border-amber-500/20 rounded-2xl p-3.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-white block tabular-nums-mono">Deposit ₹{dep.amount}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums-mono">UTR: {dep.utr || 'Pending'}</span>
                </div>
                <StatusBadge status="PENDING" />
              </div>
            ))}
            {pendingWithdrawals.map((wth) => (
              <div key={wth.id} className="fintech-card border-amber-500/20 rounded-2xl p-3.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-white block tabular-nums-mono">Withdrawal ₹{wth.amount}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums-mono">{wth.upiId || 'UPI QR'}</span>
                </div>
                <StatusBadge status="PENDING" />
              </div>
            ))}
          </div>
        )}

        {/* History Section */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-slate-400" />
              <span>Transaction History</span>
            </span>
            <div className="flex gap-1 bg-[#0d1424] p-1 rounded-xl border border-slate-800 text-[10px] font-semibold">
              {[
                { id: 'all', label: 'All' },
                { id: 'deposits', label: 'Deposits' },
                { id: 'withdrawals', label: 'Withdrawals' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    activeTab === t.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {activeTab === 'all' && (
              transactions.length === 0 ? (
                <EmptyState icon={History} title="No transactions yet" description="Deposits, withdrawals, and game activity will appear here." />
              ) : (
                transactions.slice(0, 15).map((tx) => {
                  const isPositive = tx.type === 'BONUS' || tx.type === 'DEPOSIT' || tx.type === 'GAME_WIN' || tx.type === 'REFUND' || tx.type === 'WIN';
                  return (
                    <div key={tx.id} className="fintech-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                          isPositive
                            ? 'bg-emerald-500/12 border-emerald-500/20 text-emerald-400'
                            : 'bg-rose-500/12 border-rose-500/20 text-rose-400'
                        }`}>
                          {isPositive ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-white block truncate">{tx.description}</span>
                          <span className="text-[10px] text-slate-400 tabular-nums-mono">
                            {new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {tx.type}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`text-xs font-bold tabular-nums-mono block ${isPositive ? 'text-emerald-400' : 'text-slate-200'}`}>
                          {isPositive ? '+' : '-'}₹{Number(tx.amount).toFixed(2)}
                        </span>
                        <StatusBadge status={tx.status} showIcon={false} className="text-[9px] px-1.5 py-0 mt-0.5" />
                      </div>
                    </div>
                  );
                })
              )
            )}

            {activeTab === 'deposits' && (
              deposits.length === 0 ? (
                <EmptyState icon={ArrowDownLeft} title="No deposit history" />
              ) : (
                deposits.map((dep) => (
                  <div key={dep.id} className="fintech-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-white block tabular-nums-mono">₹{Number(dep.amount).toFixed(2)}</span>
                      <span className="text-[10px] text-slate-400 tabular-nums-mono">UTR: {dep.utr || 'N/A'}</span>
                    </div>
                    <StatusBadge status={dep.status} />
                  </div>
                ))
              )
            )}

            {activeTab === 'withdrawals' && (
              withdrawals.length === 0 ? (
                <EmptyState icon={ArrowUpRight} title="No withdrawal history" />
              ) : (
                withdrawals.map((wth) => (
                  <div key={wth.id} className="fintech-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-white block tabular-nums-mono">₹{Number(wth.amount).toFixed(2)}</span>
                      <span className="text-[10px] text-slate-400 tabular-nums-mono">{wth.upiId || 'UPI QR'}</span>
                    </div>
                    <StatusBadge status={wth.status} />
                  </div>
                ))
              )
            )}
          </div>
        </div>

        {/* Security Note */}
        <div className="fintech-subcard border-emerald-500/20 rounded-2xl p-3.5 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="text-xs font-semibold text-emerald-300 block">Zero-Fee Instant UPI Protocol</span>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
              All deposits and withdrawals are tracked permanently in the database with 0% platform fee.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
