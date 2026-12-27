import React, { useState, useEffect } from 'react';
import { History, ArrowDownLeft, ArrowUpRight, Gift, RefreshCw } from 'lucide-react';
import { storage } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { StatusBadge, EmptyState, Skeleton } from './ui/DesignSystem';

export default function ActivityView() {
  const { user } = useAuth();
  const [filterTab, setFilterTab] = useState('all');
  // Instant cache-first hydration so Activity opens in 0ms on mobile
  const [transactions, setTransactions] = useState(() =>
    user?.id ? storage.getTransactions(user.id) : []
  );
  const [deposits, setDeposits] = useState(() =>
    user?.id ? storage.getDeposits(user.id) : []
  );
  const [withdrawals, setWithdrawals] = useState(() =>
    user?.id ? storage.getWithdrawals(user.id) : []
  );
  const [loading, setLoading] = useState(() => {
    if (!user?.id) return false;
    return (
      storage.getTransactions(user.id).length === 0 &&
      storage.getDeposits(user.id).length === 0 &&
      storage.getWithdrawals(user.id).length === 0
    );
  });
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async (showSpinner = false) => {
    if (!user?.id) return;
    if (showSpinner) setRefreshing(true);
    // Sync immediate local cache first
    setTransactions(storage.getTransactions(user.id));
    setDeposits(storage.getDeposits(user.id));
    setWithdrawals(storage.getWithdrawals(user.id));
    try {
      const [txRes, depRes, wthRes] = await Promise.allSettled([
        storage.getTransactionsAsync(user.id, { limit: 80 }),
        storage.getDepositsAsync({ userId: user.id, limit: 80 }),
        storage.getWithdrawalsAsync({ userId: user.id, limit: 80 })
      ]);
      if (txRes.status === 'fulfilled' && Array.isArray(txRes.value)) setTransactions(txRes.value);
      if (depRes.status === 'fulfilled' && Array.isArray(depRes.value)) setDeposits(depRes.value);
      if (wthRes.status === 'fulfilled' && Array.isArray(wthRes.value)) setWithdrawals(wthRes.value);
    } finally {
      setLoading(false);
      if (showSpinner) setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(false);
    const onRefresh = () => loadData(false);
    const events = [
      'crvper_wallet_delta',
      'crvper_user_updated',
      'crvper_transactions_updated',
      'crvper_deposits_updated',
      'crvper_deposits_changed',
      'crvper_deposit_updated',
      'crvper_withdrawals_updated',
      'crvper_withdrawals_changed',
      'crvper_withdrawal_updated',
      'focus'
    ];
    events.forEach((evt) => window.addEventListener(evt, onRefresh));
    return () => {
      events.forEach((evt) => window.removeEventListener(evt, onRefresh));
    };
  }, [user?.id]);

  const handleRefresh = () => {
    sounds.playClick();
    loadData(true);
  };

  return (
    <div className="w-full max-w-lg mx-auto p-4 pb-28 select-none animate-fade-up">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2 tracking-tight">
            <span className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400">
              <History className="w-4 h-4" />
            </span>
            <span>Activity &amp; Orders</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">Deposits, withdrawals, and account ledger</p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          aria-label="Refresh activity history"
          className="p-2 rounded-xl bg-[#0d1424] border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          title="Refresh activity"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing || loading ? 'animate-spin text-blue-400' : ''}`} />
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-3 gap-1.5 fintech-card p-1.5 rounded-2xl mb-4">
        {[
          { id: 'all', label: 'All History' },
          { id: 'deposits', label: `Deposits (${deposits.length})` },
          { id: 'withdrawals', label: `Withdrawals (${withdrawals.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              sounds.playClick();
              setFilterTab(tab.id);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all duration-150 ${
              filterTab === tab.id
                ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-glow-blue'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Loading Skeleton */}
      {loading && transactions.length === 0 && (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="fintech-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1">
                <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-2.5 w-1/3" />
                </div>
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      )}

      {/* Deposits Tab */}
      {!loading && filterTab === 'deposits' && (
        <div className="space-y-2.5">
          {deposits.length === 0 ? (
            <EmptyState icon={ArrowDownLeft} title="No deposits yet" description="Your deposit requests and confirmations will appear here." />
          ) : (
            deposits.map((dep) => (
              <div
                key={dep.id}
                className="fintech-card rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-slate-700/80 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-bold text-white tabular-nums-mono block">
                      ₹{Number(dep.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] text-slate-400 block tabular-nums-mono truncate">
                      UTR: {dep.utr || 'N/A'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(dep.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                <StatusBadge status={dep.status} />
              </div>
            ))
          )}
        </div>
      )}

      {/* Withdrawals Tab */}
      {!loading && filterTab === 'withdrawals' && (
        <div className="space-y-2.5">
          {withdrawals.length === 0 ? (
            <EmptyState icon={ArrowUpRight} title="No withdrawals yet" description="Submit a withdrawal to track its live status here." />
          ) : (
            withdrawals.map((wth) => (
              <div
                key={wth.id}
                className="fintech-card rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-slate-700/80 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/12 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-bold text-white tabular-nums-mono block">
                      ₹{Number(wth.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums-mono block truncate">
                      To: {wth.upiId}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(wth.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                <StatusBadge status={wth.status} />
              </div>
            ))
          )}
        </div>
      )}

      {/* All History Tab */}
      {!loading && filterTab === 'all' && (
        <div className="space-y-2">
          {transactions.length === 0 ? (
            <EmptyState icon={History} title="No transactions yet" description="Start playing or make a deposit to see your ledger." />
          ) : (
            transactions.map((tx) => {
              const isPositive = tx.type === 'BONUS' || tx.type === 'DEPOSIT' || tx.type === 'REFUND' || tx.type === 'WIN';
              return (
                <div
                  key={tx.id}
                  className="fintech-card rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-slate-700/80 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                        tx.type === 'BONUS'
                          ? 'bg-violet-500/12 border-violet-500/20 text-violet-400'
                          : isPositive
                          ? 'bg-emerald-500/12 border-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/12 border-rose-500/20 text-rose-400'
                      }`}
                    >
                      {tx.type === 'BONUS' ? (
                        <Gift className="w-4 h-4" />
                      ) : isPositive ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-white block truncate">{tx.description}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(tx.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`text-xs tabular-nums-mono font-bold block ${isPositive ? 'text-emerald-400' : 'text-slate-200'}`}>
                      {isPositive ? '+' : '-'}₹{Number(tx.amount).toFixed(2)}
                    </span>
                    <div className="mt-0.5">
                      <StatusBadge status={tx.status} showIcon={false} className="text-[9px] px-1.5 py-0" />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
