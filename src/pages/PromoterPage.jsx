import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Users, Share2, Copy, Check, DollarSign, ArrowUpRight, TrendingUp,
  ArrowLeft, LogOut, Sparkles, Clock, CheckCircle2, XCircle, RefreshCw, ArrowDownLeft,
  Loader2, ChevronDown, ChevronUp, MessageSquareText, Wallet
} from 'lucide-react';
import { storage, normalizePayoutStatus } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';

const STATUS_META = {
  PENDING: {
    label: 'Pending',
    description: 'Request submitted and waiting for admin review.',
    badgeClass: 'bg-amber-950/90 text-amber-300 border border-amber-500/40',
    icon: Clock
  },
  PROCESSING: {
    label: 'Processing',
    description: 'Admin is reviewing or processing your payment.',
    badgeClass: 'bg-sky-950/90 text-sky-300 border border-sky-500/40',
    icon: Loader2
  },
  REJECTED: {
    label: 'Rejected',
    description: 'Request rejected. Amount returned to your available commission.',
    badgeClass: 'bg-rose-950/90 text-rose-300 border border-rose-500/40',
    icon: XCircle
  },
  SUCCESSFUL: {
    label: 'Successful',
    description: 'Payment has been completed and confirmed.',
    badgeClass: 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/40',
    icon: CheckCircle2
  }
};

function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 6) return phone || 'Player';
  return `+91 ${digits.slice(0, 2)}****${digits.slice(-4)}`;
}

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

export default function PromoterPage({ onExit }) {
  const { promoter, loginPromoter, registerPromoter, logoutPromoter } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [phone, setPhone] = useState('');
  const [socialUsername, setSocialUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Payout form states
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutError, setPayoutError] = useState('');
  const [payoutSuccess, setPayoutSuccess] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);
  const [payoutStatusFilter, setPayoutStatusFilter] = useState('ALL');
  const [expandedPayoutId, setExpandedPayoutId] = useState(null);
  const [copiedPayoutId, setCopiedPayoutId] = useState('');
  const payoutRequestKeyRef = useRef(null);

  // Real-time synced dashboard state
  const [livePromoter, setLivePromoter] = useState(promoter);
  const [allUsers, setAllUsers] = useState(() => storage.getUsers());
  const [allDeposits, setAllDeposits] = useState(() => storage.getDeposits());
  const [payouts, setPayouts] = useState(() =>
    promoter?.id ? storage.getPromoterPayouts(promoter.id) : []
  );
  const [activeTab, setActiveTab] = useState('players'); // 'players' | 'deposits' | 'payouts'
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const syncDashboardData = useCallback(async (showSpinner = false) => {
    const current = storage.getCurrentPromoter();
    if (!current) {
      setLivePromoter(null);
      return;
    }
    if (showSpinner) setSyncing(true);
    try {
      const [freshPromoRes, usersRes, depsRes, payoutsRes] = await Promise.allSettled([
        storage.refreshCurrentPromoterFromSupabase(),
        storage.getUsersAsync(),
        storage.getDepositsAsync(),
        storage.getPromoterPayoutsAsync(current.id)
      ]);

      const latestPromo =
        freshPromoRes.status === 'fulfilled' && freshPromoRes.value
          ? freshPromoRes.value
          : storage.getCurrentPromoter();
      setLivePromoter(latestPromo);

      if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value)) {
        setAllUsers(usersRes.value);
      } else {
        setAllUsers(storage.getUsers());
      }

      if (depsRes.status === 'fulfilled' && Array.isArray(depsRes.value)) {
        setAllDeposits(depsRes.value);
      } else {
        setAllDeposits(storage.getDeposits());
      }

      if (payoutsRes.status === 'fulfilled' && Array.isArray(payoutsRes.value)) {
        setPayouts(payoutsRes.value);
      } else {
        setPayouts(storage.getPromoterPayouts(current.id));
      }

      setLastSyncedAt(new Date());
    } catch (e) {
      console.warn('[PromoterPage] sync error:', e?.message);
    } finally {
      if (showSpinner) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const curr = storage.getCurrentPromoter();
    setLivePromoter(curr);
    if (!curr) return;

    syncDashboardData(false);

    // 5-second live polling for deposits, invites, commissions, and payout approvals
    const poll = setInterval(() => {
      syncDashboardData(false);
    }, 5000);

    const handleQuickLocalRefresh = () => {
      const latest = storage.getCurrentPromoter();
      setLivePromoter(latest);
      setAllUsers(storage.getUsers());
      setAllDeposits(storage.getDeposits());
      if (latest?.id) setPayouts(storage.getPromoterPayouts(latest.id));
      syncDashboardData(false);
    };

    window.addEventListener('crvper_promoter_updated', handleQuickLocalRefresh);
    window.addEventListener('crvper_promoter_payouts_updated', handleQuickLocalRefresh);
    window.addEventListener('crvper_user_updated', handleQuickLocalRefresh);
    window.addEventListener('crvper_deposits_changed', handleQuickLocalRefresh);
    window.addEventListener('crvper_deposits_updated', handleQuickLocalRefresh);
    window.addEventListener('crvper_settings_updated', handleQuickLocalRefresh);
    window.addEventListener('focus', handleQuickLocalRefresh);

    return () => {
      clearInterval(poll);
      window.removeEventListener('crvper_promoter_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_promoter_payouts_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_user_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_deposits_changed', handleQuickLocalRefresh);
      window.removeEventListener('crvper_deposits_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_settings_updated', handleQuickLocalRefresh);
      window.removeEventListener('focus', handleQuickLocalRefresh);
    };
  }, [promoter?.id, syncDashboardData]);

  // Real-time reconciled referral analytics
  const analytics = useMemo(() => {
    if (!livePromoter?.code) {
      return {
        referredUsers: [],
        referredDeposits: [],
        totalInvited: 0,
        depositVolume: 0,
        pendingDepositVolume: 0,
        totalCommissionEarned: 0,
        availableCommission: 0,
        pendingPayoutTotal: 0,
        completedPayoutTotal: 0
      };
    }

    const codeUpper = String(livePromoter.code).toUpperCase();

    const referredUsersRaw = allUsers.filter(
      (u) => String(u.referredBy || '').trim().toUpperCase() === codeUpper
    );
    const referredUserIds = new Set(referredUsersRaw.map((u) => u.id));

    const referredDeposits = allDeposits
      .filter(
        (d) =>
          String(d.promoterCode || '').trim().toUpperCase() === codeUpper ||
          referredUserIds.has(d.userId)
      )
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    // Enrich each referred player with real deposit & commission totals from actual ledger
    const referredUsers = referredUsersRaw
      .map((u) => {
        const userDeps = referredDeposits.filter((d) => d.userId === u.id);
        const approvedSum = userDeps
          .filter((d) => d.status === 'APPROVED')
          .reduce((sum, d) => sum + Number(d.amount || 0), 0);
        const pendingSum = userDeps
          .filter((d) => d.status === 'PENDING')
          .reduce((sum, d) => sum + Number(d.amount || 0), 0);
        const effectiveDeposited = Math.max(approvedSum, Number(u.totalDeposited || 0));
        return {
          ...u,
          approvedDepositTotal: Number(effectiveDeposited.toFixed(2)),
          pendingDepositTotal: Number(pendingSum.toFixed(2)),
          commissionGenerated: Number((effectiveDeposited * 0.20).toFixed(2)),
          depositCount: userDeps.filter((d) => d.status === 'APPROVED').length
        };
      })
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    const approvedDepositVolume = Number(
      referredDeposits
        .filter((d) => d.status === 'APPROVED')
        .reduce((sum, d) => sum + Number(d.amount || 0), 0)
        .toFixed(2)
    );
    const pendingDepositVolume = Number(
      referredDeposits
        .filter((d) => d.status === 'PENDING')
        .reduce((sum, d) => sum + Number(d.amount || 0), 0)
        .toFixed(2)
    );

    const totalInvited = Math.max(referredUsers.length, Number(livePromoter.totalInvited || 0));
    const depositVolume = Math.max(
      approvedDepositVolume,
      Number(livePromoter.totalDepositsFromInvited || 0)
    );
    const totalCommissionEarned = Number((depositVolume * 0.20).toFixed(2));
    const availableCommission = Number((Number(livePromoter.commissionBalance) || 0).toFixed(2));

    const normalizedPayouts = payouts.map((p) => ({
      ...p,
      status: normalizePayoutStatus(p.status)
    }));

    const pendingOnlyTotal = Number(
      normalizedPayouts
        .filter((p) => p.status === 'PENDING')
        .reduce((s, p) => s + Number(p.amount || 0), 0)
        .toFixed(2)
    );
    const processingOnlyTotal = Number(
      normalizedPayouts
        .filter((p) => p.status === 'PROCESSING')
        .reduce((s, p) => s + Number(p.amount || 0), 0)
        .toFixed(2)
    );
    const pendingPayoutTotal = Number((pendingOnlyTotal + processingOnlyTotal).toFixed(2));
    const completedPayoutTotal = Number(
      normalizedPayouts
        .filter((p) => p.status === 'SUCCESSFUL')
        .reduce((s, p) => s + Number(p.amount || 0), 0)
        .toFixed(2)
    );
    const rejectedPayoutTotal = Number(
      normalizedPayouts
        .filter((p) => p.status === 'REJECTED')
        .reduce((s, p) => s + Number(p.amount || 0), 0)
        .toFixed(2)
    );
    const activePayoutCount = normalizedPayouts.filter(
      (p) => p.status === 'PENDING' || p.status === 'PROCESSING'
    ).length;

    return {
      referredUsers,
      referredDeposits,
      totalInvited,
      depositVolume,
      pendingDepositVolume,
      totalCommissionEarned,
      availableCommission,
      pendingOnlyTotal,
      processingOnlyTotal,
      pendingPayoutTotal,
      completedPayoutTotal,
      rejectedPayoutTotal,
      activePayoutCount
    };
  }, [livePromoter, allUsers, allDeposits, payouts]);

  const filteredPayouts = useMemo(() => {
    const normalized = payouts.map((p) => ({
      ...p,
      status: normalizePayoutStatus(p.status)
    }));
    if (payoutStatusFilter === 'ALL') return normalized;
    return normalized.filter((p) => p.status === payoutStatusFilter);
  }, [payouts, payoutStatusFilter]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    sounds.playClick();

    const cleanPhone = phone.replace(/\D/g, '').trim();
    if (!cleanPhone || cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (!password) {
      setError('Password is required.');
      return;
    }

    if (isRegister) {
      if (!socialUsername.trim()) {
        setError('Please enter your social media handle / channel name.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setAuthLoading(true);
    try {
      if (isRegister) {
        await registerPromoter(cleanPhone, socialUsername.trim(), password);
      } else {
        await loginPromoter(cleanPhone, password);
      }
      sounds.playWin();
      await syncDashboardData(false);
    } catch (err) {
      setError(err.message || (isRegister ? 'Registration failed' : 'Invalid promoter credentials'));
    } finally {
      setAuthLoading(false);
    }
  };

  const inviteLink = livePromoter
    ? `${window.location.origin}/?ref=${livePromoter.code}`
    : '';

  const copyTextSafe = (text) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
    }
  };

  const handleCopyLink = () => {
    copyTextSafe(inviteLink);
    setCopiedLink(true);
    sounds.playClick();
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    copyTextSafe(livePromoter.code);
    setCopiedCode(true);
    sounds.playClick();
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleRequestPayout = async (e) => {
    e.preventDefault();
    if (submittingPayout) return;
    setPayoutError('');
    setPayoutSuccess('');
    sounds.playClick();

    if (!livePromoter) return;

    const rawAmount = payoutAmount !== '' ? payoutAmount : String(analytics.availableCommission);
    const reqAmt = Number(Number(rawAmount).toFixed(2));
    if (!Number.isFinite(reqAmt) || reqAmt < 100) {
      setPayoutError('Minimum promoter commission withdrawal is ₹100.');
      return;
    }
    if (reqAmt > analytics.availableCommission) {
      setPayoutError(`Amount exceeds available commission wallet (₹${analytics.availableCommission.toFixed(2)}).`);
      return;
    }
    if (!payoutUpi.trim() || payoutUpi.trim().length < 4) {
      setPayoutError('Please enter valid UPI ID or Bank account details for payout.');
      return;
    }

    if (!payoutRequestKeyRef.current) {
      payoutRequestKeyRef.current = `req_${livePromoter.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }

    setSubmittingPayout(true);
    try {
      const req = await storage.createPromoterPayoutRequest({
        promoterId: livePromoter.id,
        amount: reqAmt,
        paymentDetails: payoutUpi.trim(),
        requestKey: payoutRequestKeyRef.current
      });
      payoutRequestKeyRef.current = null;
      sounds.playWithdraw();
      setPayoutAmount('');
      setPayoutSuccess(
        `Withdrawal request ${req.id} for ₹${Number(req.amount).toFixed(2)} submitted! Amount moved to Pending Withdrawal.`
      );
      setActiveTab('payouts');
      setPayoutStatusFilter('ALL');
      setExpandedPayoutId(req.id);
      await syncDashboardData(false);
    } catch (err) {
      payoutRequestKeyRef.current = null;
      setPayoutError(err.message || 'Failed to submit commission withdrawal request.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  const handleCopyWithdrawalId = (id) => {
    copyTextSafe(id);
    setCopiedPayoutId(id);
    sounds.playClick();
    setTimeout(() => setCopiedPayoutId(''), 1800);
  };

  if (!livePromoter) {
    return (
      <div className="min-h-screen bg-[#090e17] flex flex-col items-center justify-center p-4 selection:bg-purple-500 selection:text-white">
        <div className="w-full max-w-sm bg-[#0f1826] border border-slate-800 rounded-3xl p-6 shadow-2xl relative">
          <div className="text-center mb-5">
            <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 mx-auto mb-3 shadow-lg shadow-purple-500/20">
              <Sparkles className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-black text-white tracking-wide">
              {isRegister ? 'Become a CRVPER Promoter' : 'Promoter / Influencer Portal'}
            </h2>
            <p className="text-xs text-purple-300 font-semibold mt-1">
              Earn 20% Recurring Commission on Every Deposit!
            </p>
          </div>

          {/* Segmented Switcher for Sign In / Create Account */}
          <div className="grid grid-cols-2 gap-1 bg-[#131f33] p-1 rounded-2xl mb-4 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setIsRegister(false);
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-black transition ${
                !isRegister ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegister(true);
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-black transition ${
                isRegister ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-300 text-xs text-center font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-3.5">
            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                className="w-full bg-[#131f33] border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white font-mono placeholder-slate-600 focus:outline-none focus:border-purple-500"
                required
              />
            </div>

            {isRegister && (
              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  Social Username (IG / YouTube / Telegram)
                </label>
                <input
                  type="text"
                  value={socialUsername}
                  onChange={(e) => setSocialUsername(e.target.value)}
                  placeholder="@crvper_creator"
                  className="w-full bg-[#131f33] border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-purple-500"
                  required
                />
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#131f33] border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-purple-500"
                required
              />
            </div>

            {isRegister && (
              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#131f33] border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-purple-500"
                  required
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full mt-2 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white font-black rounded-xl text-sm transition transform active:scale-95 shadow-lg shadow-purple-500/25 disabled:opacity-50"
            >
              {authLoading
                ? 'Connecting...'
                : isRegister
                ? 'Join & Generate Invite Link'
                : 'Log In to Promoter Dashboard'}
            </button>
          </form>

          <button
            onClick={onExit}
            className="w-full mt-4 text-xs text-slate-500 hover:text-slate-300 transition text-center"
          >
            ← Return to CRVPER Game Platform
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090e17] text-slate-100 p-3 sm:p-4 pb-20 selection:bg-purple-500 selection:text-white">
      <div className="max-w-2xl mx-auto space-y-4 sm:space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#0f1826] border border-slate-800 rounded-2xl p-3">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <button
              onClick={onExit}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-black text-white flex items-center space-x-2">
                <span>Promoter Dashboard</span>
                <span className="text-[10px] bg-purple-950 text-purple-400 border border-purple-500/40 px-2 py-0.5 rounded-full font-bold">
                  20% Commission
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">
                {livePromoter.socialUsername} ({livePromoter.phone})
                {lastSyncedAt && (
                  <span className="ml-2 text-emerald-400/80 font-mono">
                    • Live {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => syncDashboardData(true)}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition"
              title="Refresh live data"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin text-purple-400' : ''}`} />
            </button>
            <button
              onClick={logoutPromoter}
              className="p-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-400 border border-rose-800 transition"
              title="Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 20% Commission Wallet Card */}
        <div className="bg-gradient-to-r from-purple-950/80 via-indigo-950/80 to-[#0f1826] border border-purple-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden">
          <div className="absolute right-[-20px] top-[-20px] w-40 h-40 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-purple-300 uppercase tracking-wider block">
                Available Commission Balance
              </span>
              <div className="text-3xl sm:text-4xl font-black font-mono text-white mt-1">
                ₹{analytics.availableCommission.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <p className="text-[11px] text-purple-200/80 mt-1">
                20% automatic cut on every approved deposit by your referred players.
              </p>
            </div>

            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400 shrink-0">
              <DollarSign className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
          </div>

          {/* Clear Commission Balance Breakdown (Available / Pending / Paid / Earned) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
            <div className="bg-[#0b0f19]/70 border border-purple-500/30 rounded-2xl p-2.5">
              <span className="text-[10px] font-bold text-purple-300 uppercase block">Available</span>
              <span className="text-sm font-black font-mono text-white">
                ₹{analytics.availableCommission.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="bg-[#0b0f19]/70 border border-amber-500/30 rounded-2xl p-2.5">
              <span className="text-[10px] font-bold text-amber-300 uppercase block">Pending Withdrawal</span>
              <span className="text-sm font-black font-mono text-amber-300">
                ₹{analytics.pendingPayoutTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              {analytics.processingOnlyTotal > 0 && (
                <span className="text-[9px] text-sky-300 block font-mono">
                  ₹{analytics.processingOnlyTotal.toFixed(2)} processing
                </span>
              )}
            </div>
            <div className="bg-[#0b0f19]/70 border border-emerald-500/30 rounded-2xl p-2.5">
              <span className="text-[10px] font-bold text-emerald-300 uppercase block">Total Paid Out</span>
              <span className="text-sm font-black font-mono text-emerald-300">
                ₹{analytics.completedPayoutTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="bg-[#0b0f19]/70 border border-slate-700/80 rounded-2xl p-2.5">
              <span className="text-[10px] font-bold text-slate-300 uppercase block">Total Earned</span>
              <span className="text-sm font-black font-mono text-slate-100">
                ₹{analytics.totalCommissionEarned.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {analytics.pendingPayoutTotal > 0 && (
            <div className="mt-3 p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  <strong>₹{analytics.pendingPayoutTotal.toFixed(2)}</strong> is held in {analytics.activePayoutCount} active withdrawal request{analytics.activePayoutCount === 1 ? '' : 's'}. Track live status in the Withdrawals tab.
                </span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('payouts')}
                className="text-[10px] font-black uppercase text-amber-300 hover:text-amber-100 underline shrink-0"
              >
                Track
              </button>
            </div>
          )}

          {/* Withdraw Commission form */}
          <form onSubmit={handleRequestPayout} className="mt-4 pt-4 border-t border-purple-500/20 space-y-2.5">
            {payoutError && (
              <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-start gap-1.5">
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{payoutError}</span>
              </div>
            )}
            {payoutSuccess && (
              <div className="p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-start space-x-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{payoutSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-4 relative flex items-center bg-[#0b0f19]/80 border border-purple-500/40 rounded-xl px-3 py-2">
                <span className="text-xs font-mono font-bold text-purple-400 mr-1.5">₹</span>
                <input
                  type="number"
                  min="100"
                  step="0.01"
                  value={payoutAmount}
                  onChange={(e) => {
                    setPayoutAmount(e.target.value);
                    payoutRequestKeyRef.current = null;
                  }}
                  placeholder="Amount (Min ₹100)"
                  className="w-full bg-transparent text-xs text-white font-mono placeholder-slate-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPayoutAmount(String(analytics.availableCommission));
                    payoutRequestKeyRef.current = null;
                  }}
                  className="ml-1 px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px] font-bold hover:bg-purple-500/30"
                >
                  MAX
                </button>
              </div>

              <input
                type="text"
                value={payoutUpi}
                onChange={(e) => {
                  setPayoutUpi(e.target.value);
                  payoutRequestKeyRef.current = null;
                }}
                placeholder="Your UPI ID or Bank Account / IFSC"
                className="sm:col-span-5 w-full bg-[#0b0f19]/80 border border-purple-500/40 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
              />

              <button
                type="submit"
                disabled={submittingPayout || analytics.availableCommission < 100}
                className="sm:col-span-3 w-full px-4 py-2.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-black font-black text-xs transition transform active:scale-95 shadow-md flex items-center justify-center space-x-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submittingPayout ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <span>Withdraw</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
            <p className="text-[10px] text-slate-400">
              Submitted withdrawals move from Available Commission to Pending Withdrawal immediately and are permanently tracked below. Rejected requests are refunded automatically.
            </p>
          </form>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="bg-[#0f1826] border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center space-x-2 text-slate-400 mb-1">
              <Users className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold">Total Invited</span>
            </div>
            <span className="text-2xl font-black font-mono text-white">
              {analytics.totalInvited}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              {analytics.referredUsers.filter((u) => u.approvedDepositTotal > 0).length} active depositors
            </span>
          </div>

          <div className="bg-[#0f1826] border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center space-x-2 text-slate-400 mb-1">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold">Approved Deposits</span>
            </div>
            <span className="text-2xl font-black font-mono text-emerald-400">
              ₹{analytics.depositVolume.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            {analytics.pendingDepositVolume > 0 && (
              <span className="block text-[10px] text-amber-400 font-mono mt-0.5">
                +₹{analytics.pendingDepositVolume.toFixed(2)} pending
              </span>
            )}
          </div>

          <div className="col-span-2 sm:col-span-1 bg-[#0f1826] border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center space-x-2 text-slate-400 mb-1">
              <DollarSign className="w-4 h-4 text-purple-400" />
              <span className="text-xs font-bold">20% Earned Total</span>
            </div>
            <span className="text-2xl font-black font-mono text-purple-300">
              ₹{analytics.totalCommissionEarned.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              Lifetime commission
            </span>
          </div>
        </div>

        {/* Live Movements Tabs: Invited Players / Deposits / Commission Payouts */}
        <div className="bg-[#0f1826] border border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xl space-y-4">
          <div className="grid grid-cols-3 gap-1.5 bg-[#131f33] p-1 rounded-2xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('players')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-black transition ${
                activeTab === 'players'
                  ? 'bg-purple-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Players ({analytics.referredUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('deposits')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-black transition ${
                activeTab === 'deposits'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Deposits ({analytics.referredDeposits.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payouts')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-black transition ${
                activeTab === 'payouts'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Withdrawals ({payouts.length})
            </button>
          </div>

          {/* Tab 1: Invited Players Movements */}
          {activeTab === 'players' && (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {analytics.referredUsers.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No referred players yet. Share your link or code below to start earning 20% commission!
                </p>
              ) : (
                analytics.referredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between p-3 bg-[#131f33] border border-slate-800/80 rounded-2xl text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-mono font-bold text-white">{maskPhone(u.phone)}</span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                            u.approvedDepositTotal > 0
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {u.approvedDepositTotal > 0 ? 'Depositor ✓' : 'Joined'}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        Joined: {formatDateTime(u.createdAt)} • Wallet: ₹{Number(u.walletBalance || 0).toFixed(2)}
                      </span>
                    </div>

                    <div className="text-right font-mono">
                      <span className="text-xs font-black text-emerald-400 block">
                        Dep: ₹{u.approvedDepositTotal.toFixed(2)}
                      </span>
                      <span className="text-[10px] font-bold text-purple-300 block">
                        +₹{u.commissionGenerated.toFixed(2)} (20%)
                      </span>
                      {u.pendingDepositTotal > 0 && (
                        <span className="text-[9px] text-amber-400 block">
                          Pending: ₹{u.pendingDepositTotal.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 2: Referred Players Deposits Feed */}
          {activeTab === 'deposits' && (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {analytics.referredDeposits.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No deposits recorded from your invited players yet.
                </p>
              ) : (
                analytics.referredDeposits.map((d) => {
                  const comm = Number((Number(d.amount || 0) * 0.20).toFixed(2));
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between p-3 bg-[#131f33] border border-slate-800/80 rounded-2xl text-xs"
                    >
                      <div className="flex items-center space-x-2.5">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            d.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : d.status === 'REJECTED'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          <ArrowDownLeft className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-mono font-bold text-white block">
                            {maskPhone(d.userPhone)} • ₹{Number(d.amount || 0).toFixed(2)}
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            {formatDateTime(d.createdAt)} • UTR: {d.utr || 'N/A'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-block ${
                            d.status === 'APPROVED'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                              : d.status === 'REJECTED'
                              ? 'bg-rose-950 text-rose-400 border border-rose-500/40'
                              : 'bg-amber-950 text-amber-400 border border-amber-500/40'
                          }`}
                        >
                          {d.status}
                        </span>
                        <span
                          className={`block text-[10px] font-mono font-bold mt-1 ${
                            d.status === 'APPROVED'
                              ? 'text-purple-300'
                              : d.status === 'REJECTED'
                              ? 'text-slate-500 line-through'
                              : 'text-amber-300'
                          }`}
                        >
                          {d.status === 'APPROVED'
                            ? `+₹${comm.toFixed(2)} Credited`
                            : d.status === 'PENDING'
                            ? `Pending +₹${comm.toFixed(2)}`
                            : `₹${comm.toFixed(2)} Void`}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 3: Commission Withdrawals History */}
          {activeTab === 'payouts' && (
            <div className="space-y-3">
              {/* Status filter pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {[
                  { id: 'ALL', label: `All (${payouts.length})` },
                  { id: 'PENDING', label: `Pending (${payouts.filter(p => normalizePayoutStatus(p.status) === 'PENDING').length})` },
                  { id: 'PROCESSING', label: `Processing (${payouts.filter(p => normalizePayoutStatus(p.status) === 'PROCESSING').length})` },
                  { id: 'SUCCESSFUL', label: `Successful (${payouts.filter(p => normalizePayoutStatus(p.status) === 'SUCCESSFUL').length})` },
                  { id: 'REJECTED', label: `Rejected (${payouts.filter(p => normalizePayoutStatus(p.status) === 'REJECTED').length})` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPayoutStatusFilter(f.id)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide shrink-0 transition border ${
                      payoutStatusFilter === f.id
                        ? 'bg-indigo-600 text-white border-indigo-400/60'
                        : 'bg-[#131f33] text-slate-400 border-slate-700/70 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 max-h-[28rem] overflow-y-auto pr-1">
                {filteredPayouts.length === 0 ? (
                  <div className="text-center py-8 bg-[#131f33]/40 border border-slate-800/70 rounded-2xl">
                    <Wallet className="w-6 h-6 text-slate-600 mx-auto mb-2" />
                    <p className="text-xs text-slate-400 font-semibold">
                      {payouts.length === 0
                        ? 'No commission withdrawal requests yet. Minimum payout is ₹100.'
                        : `No ${payoutStatusFilter.toLowerCase()} withdrawal requests found.`}
                    </p>
                  </div>
                ) : (
                  filteredPayouts.map((p) => {
                    const meta = STATUS_META[p.status] || STATUS_META.PENDING;
                    const StatusIcon = meta.icon;
                    const isExpanded = expandedPayoutId === p.id;
                    const history = Array.isArray(p.statusHistory) ? p.statusHistory : [];

                    return (
                      <div
                        key={p.id}
                        className="p-3.5 bg-[#131f33] border border-slate-800/90 rounded-2xl text-xs space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="font-mono font-black text-white text-sm">
                                ₹{Number(p.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyWithdrawalId(p.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[10px] font-mono text-indigo-300 hover:text-white transition"
                                title="Copy Withdrawal ID"
                              >
                                <span>{p.id}</span>
                                {copiedPayoutId === p.id ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            <span className="text-[10px] text-slate-400 block">
                              {meta.description}
                            </span>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-1 rounded-full shrink-0 ${meta.badgeClass}`}
                          >
                            <StatusIcon className={`w-3 h-3 ${p.status === 'PROCESSING' ? 'animate-spin' : ''}`} />
                            <span>{meta.label}</span>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/70 text-[10px]">
                          <div>
                            <span className="text-slate-500 uppercase font-bold block">Payment Details</span>
                            <span className="font-mono text-slate-200 break-all">{p.paymentDetails || p.upiId || '—'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 uppercase font-bold block">Requested</span>
                            <span className="font-mono text-slate-300">{formatDateTime(p.createdAt)}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 uppercase font-bold block">Last Updated</span>
                            <span className="font-mono text-slate-300">{formatDateTime(p.updatedAt || p.createdAt)}</span>
                          </div>
                        </div>

                        {(p.adminRemarks || (p.status === 'REJECTED' && p.rejectionReason)) && (
                          <div
                            className={`p-2 rounded-xl border text-[11px] flex items-start gap-1.5 ${
                              p.status === 'REJECTED'
                                ? 'bg-rose-950/40 border-rose-500/30 text-rose-200'
                                : p.status === 'SUCCESSFUL'
                                ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                                : 'bg-slate-900/70 border-slate-700/80 text-slate-200'
                            }`}
                          >
                            <MessageSquareText className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
                            <div>
                              <span className="font-bold block text-[10px] uppercase opacity-80">
                                Admin Remarks {p.status === 'REJECTED' ? '• Refunded to Available Balance' : ''}
                              </span>
                              <span>{p.adminRemarks || p.rejectionReason}</span>
                            </div>
                          </div>
                        )}

                        {history.length > 0 && (
                          <div>
                            <button
                              type="button"
                              onClick={() => setExpandedPayoutId(isExpanded ? null : p.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-300 hover:text-indigo-200 transition"
                            >
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              <span>{isExpanded ? 'Hide status timeline' : `View status timeline (${history.length})`}</span>
                            </button>

                            {isExpanded && (
                              <div className="mt-2 ml-1.5 pl-3 border-l border-slate-700 space-y-2">
                                {history.map((step, i) => {
                                  const sm = STATUS_META[normalizePayoutStatus(step.status)] || STATUS_META.PENDING;
                                  return (
                                    <div key={i} className="text-[10px]">
                                      <div className="flex items-center gap-2">
                                        <span className={`px-1.5 py-0.5 rounded font-black uppercase ${sm.badgeClass}`}>
                                          {sm.label}
                                        </span>
                                        <span className="font-mono text-slate-400">{formatDateTime(step.at)}</span>
                                      </div>
                                      {step.remarks && (
                                        <p className="text-slate-300 mt-0.5">{step.remarks}</p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Unique Invite Link & Promo Code Share */}
        <div className="bg-[#0f1826] border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
          <h3 className="text-sm font-black text-white flex items-center space-x-2">
            <Share2 className="w-4 h-4 text-purple-400" />
            <span>Your Unique Referral Link</span>
          </h3>

          <div className="bg-[#131f33] border border-slate-700/80 rounded-2xl p-3 flex items-center justify-between">
            <span className="text-xs font-mono text-purple-300 truncate mr-2">
              {inviteLink}
            </span>
            <button
              onClick={handleCopyLink}
              className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center space-x-1 transition shrink-0"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
            </button>
          </div>

          <div>
            <span className="text-[11px] font-bold text-slate-400 block mb-1">
              Your Referral Code
            </span>
            <div className="flex items-center space-x-2">
              <span className="px-4 py-2 rounded-xl bg-purple-950/60 border border-purple-500/40 font-mono font-black text-lg text-purple-300 tracking-wider">
                {livePromoter.code}
              </span>
              <button
                onClick={handleCopyCode}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs text-slate-300 font-bold transition"
              >
                {copiedCode ? 'Copied ✓' : 'Copy Code'}
              </button>
            </div>
          </div>

          <div className="bg-purple-950/20 border border-purple-500/20 rounded-2xl p-3.5 text-xs text-purple-200/80 space-y-1">
            <p className="font-bold text-white">How You Get Paid:</p>
            <p>1. Share your link or code on YouTube, Instagram bio, Telegram, or WhatsApp.</p>
            <p>2. When users click and register, they get ₹150 pre-deposit bonus instantly.</p>
            <p>3. Every time they make a deposit (Min ₹100), <strong>20% of the deposit</strong> is automatically added to your Commission Wallet.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
