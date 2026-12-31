import React, { useState, useEffect, useMemo } from 'react';
import { History, ArrowDownLeft, ArrowUpRight, Gift, RefreshCw, Search } from 'lucide-react';
import { storage } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { formatCurrency, formatDateTime } from '../services/formatters';
import { StatusBadge, EmptyState } from './ui/DesignSystem';
import SkeletonCard from './motion/SkeletonCard';

export default function ActivityView() {
  const { user } = useAuth();
  const [filterTab, setFilterTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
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

  const q = searchQuery.trim().toLowerCase();
  const matchesStatus = (s) => {
    if (statusFilter === 'ALL') return true;
    const up = String(s || '').toUpperCase();
    if (statusFilter === 'CONFIRMED') return ['APPROVED', 'CONFIRMED', 'COMPLETED', 'SUCCESSFUL'].includes(up);
    return up === statusFilter;
  };

  const filteredDeposits = useMemo(() => deposits.filter((d) => {
    if (!matchesStatus(d.status)) return false;
    if (!q) return true;
    return String(d.utr || '').toLowerCase().includes(q) || String(d.amount || '').includes(q);
  }), [deposits, statusFilter, q]);

  const filteredWithdrawals = useMemo(() => withdrawals.filter((w) => {
    if (!matchesStatus(w.status)) return false;
    if (!q) return true;
    return String(w.upiId || '').toLowerCase().includes(q) || String(w.amount || '').includes(q);
  }), [withdrawals, statusFilter, q]);

  const filteredTransactions = useMemo(() => transactions.filter((t) => {
    if (!matchesStatus(t.status)) return false;
    if (!q) return true;
    return (
      String(t.description || '').toLowerCase().includes(q) ||
      String(t.type || '').toLowerCase().includes(q) ||
      String(t.amount || '').includes(q)
    );
  }), [transactions, statusFilter, q]);

  return (
    <div className="w-full max-w-lg mx-auto p-3.5 sm:p-4 select-none animate-fade-up">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2 tracking-tight">
            <span className="w-8 h-8 rounded-xl bg-[#f0ca6c]/15 border border-[#f0ca6c]/30 flex items-center justify-center text-[#f0ca6c]">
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
          className="p-2 rounded-xl bg-[#0e141f] border border-white/10 hover:border-[#f0ca6c]/40 text-slate-300 hover:text-[#f0ca6c] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c]/60"
          title="Refresh activity"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing || loading ? 'animate-spin text-[#f0ca6c]' : ''}`} />
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-3 gap-1.5 obsidian-card p-1.5 rounded-2xl mb-3.5">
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
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all duration-150 ${
              filterTab === tab.id
                ? 'bg-gradient-to-r from-[#f0ca6c] to-[#d4a546] text-[#0b0e14] shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Status Filters */}
      <div className="mb-3.5 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search activity by UTR, description, UPI ID, or amount"
            placeholder="Search UTR, UPI ID, amount, or type..."
            className="fintech-input pl-9 py-2 text-xs"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {['ALL', 'PENDING', 'CONFIRMED', 'REJECTED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0 transition border ${
                statusFilter === st
                  ? 'bg-[#f0ca6c]/15 text-[#f0ca6c] border-[#f0ca6c]/40'
                  : 'bg-[#0e141f] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && transactions.length === 0 && (
        <SkeletonCard variant="activity" rows={4} />
      )}

      {/* Deposits Tab */}
      {!loading && filterTab === 'deposits' && (
        <div className="space-y-2.5">
          {filteredDeposits.length === 0 ? (
            <EmptyState icon={ArrowDownLeft} title="No matching deposits" description="Your deposit requests and confirmations will appear here." />
          ) : (
            filteredDeposits.map((dep) => (
              <div
                key={dep.id}
                className="obsidian-card rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-[#f0ca6c]/30 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-extrabold text-white tabular-nums block">
                      {formatCurrency(dep.amount)}
                    </span>
                    <span className="text-[11px] text-slate-400 block tabular-nums truncate">
                      UTR: {dep.utr || 'N/A'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(dep.createdAt)}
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
          {filteredWithdrawals.length === 0 ? (
            <EmptyState icon={ArrowUpRight} title="No matching withdrawals" description="Submit a withdrawal to track its live status here." />
          ) : (
            filteredWithdrawals.map((wth) => (
              <div
                key={wth.id}
                className="obsidian-card rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-[#f0ca6c]/30 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-extrabold text-white tabular-nums block">
                      {formatCurrency(wth.amount)}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums block truncate">
                      To: {wth.upiId}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(wth.createdAt)}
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
          {filteredTransactions.length === 0 ? (
            <EmptyState icon={History} title="No matching transactions" description="Start playing or make a deposit to see your ledger." />
          ) : (
            filteredTransactions.map((tx) => {
              const isPositive = tx.type === 'BONUS' || tx.type === 'DEPOSIT' || tx.type === 'REFUND' || tx.type === 'WIN' || tx.type === 'GAME_WIN';
              return (
                <div
                  key={tx.id}
                  className="obsidian-card rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-[#f0ca6c]/30 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                        tx.type === 'BONUS'
                          ? 'bg-violet-500/15 border-violet-500/30 text-violet-400'
                          : isPositive
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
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
                      <span className="text-xs font-bold text-white block truncate">{tx.description}</span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(tx.timestamp)}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`text-xs tabular-nums font-extrabold block ${isPositive ? 'text-emerald-400' : 'text-slate-300'}`}>
                      {isPositive ? '+' : '-'}{formatCurrency(tx.amount)}
                    </span>
                    <div className="mt-0.5">
                      <StatusBadge status={tx.status} showIcon={false} className="text-[10px] px-1.5 py-0" />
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
