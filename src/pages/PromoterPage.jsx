import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Users, Share2, Copy, Check, DollarSign, ArrowUpRight, TrendingUp,
  ArrowLeft, LogOut, Sparkles, Clock, CheckCircle2, XCircle, RefreshCw, ArrowDownLeft,
  Loader2, ChevronDown, ChevronUp, MessageSquareText, Wallet
} from 'lucide-react';
import { storage, normalizePayoutStatus } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { AnimatedNumber, StatusBadge, EmptyState } from '../components/ui/DesignSystem';

const STATUS_META = {
  PENDING: {
    label: 'Pending',
    description: 'Request submitted and waiting for admin review.',
    badgeClass: 'bg-amber-500/12 text-amber-300 border border-amber-500/30',
    icon: Clock
  },
  PROCESSING: {
    label: 'Processing',
    description: 'Admin is reviewing or processing your payment.',
    badgeClass: 'bg-blue-500/15 text-blue-300 border border-blue-500/35',
    icon: Loader2
  },
  REJECTED: {
    label: 'Rejected',
    description: 'Request rejected. Amount returned to your available commission.',
    badgeClass: 'bg-rose-500/12 text-rose-300 border border-rose-500/30',
    icon: XCircle
  },
  SUCCESSFUL: {
    label: 'Successful',
    description: 'Payment has been completed and confirmed.',
    badgeClass: 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/30',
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
    window.addEventListener('crvper_deposit_updated', handleQuickLocalRefresh);
    window.addEventListener('crvper_settings_updated', handleQuickLocalRefresh);
    window.addEventListener('focus', handleQuickLocalRefresh);

    return () => {
      clearInterval(poll);
      window.removeEventListener('crvper_promoter_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_promoter_payouts_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_user_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_deposits_changed', handleQuickLocalRefresh);
      window.removeEventListener('crvper_deposits_updated', handleQuickLocalRefresh);
      window.removeEventListener('crvper_deposit_updated', handleQuickLocalRefresh);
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
      <div className="min-h-screen bg-[#060b14] flex flex-col items-center justify-center p-4 selection:bg-violet-500/30 selection:text-white relative overflow-hidden">
        <div className="absolute -top-32 right-1/4 w-96 h-96 bg-violet-600/12 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 left-1/4 w-96 h-96 bg-blue-600/12 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-sm fintech-card rounded-3xl p-6 sm:p-7 relative z-10 animate-fade-up">
          <div className="text-center mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 border border-violet-500/30 flex items-center justify-center text-violet-300 mx-auto mb-3 shadow-glow-violet">
              <Sparkles className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              {isRegister ? 'Become a Partner' : 'Promoter Portal'}
            </h2>
            <p className="text-xs text-violet-300/90 font-medium mt-1">
              Earn 20% recurring commission on every deposit
            </p>
          </div>

          {/* Segmented Switcher */}
          <div className="grid grid-cols-2 gap-1 bg-[#080e1a] p-1 rounded-2xl mb-4 border border-slate-800/90">
            <button
              type="button"
              onClick={() => { setIsRegister(false); setError(''); }}
              className={`py-2 rounded-xl text-xs font-semibold transition-all ${
                !isRegister ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-glow-violet' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setIsRegister(true); setError(''); }}
              className={`py-2 rounded-xl text-xs font-semibold transition-all ${
                isRegister ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-glow-violet' : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-300 text-xs text-center font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-3.5">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                className="fintech-input tabular-nums-mono"
                required
              />
            </div>

            {isRegister && (
              <div>
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  Social Username
                </label>
                <input
                  type="text"
                  value={socialUsername}
                  onChange={(e) => setSocialUsername(e.target.value)}
                  placeholder="@crvper_creator"
                  className="fintech-input"
                  required
                />
              </div>
            )}

            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="fintech-input"
                required
              />
            </div>

            {isRegister && (
              <div>
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="fintech-input"
                  required
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="btn-violet w-full mt-2 py-3 text-sm"
            >
              {authLoading
                ? 'Connecting...'
                : isRegister
                ? 'Join & Generate Invite Link'
                : 'Sign In to Dashboard'}
            </button>
          </form>

          <button
            type="button"
            onClick={onExit}
            className="w-full mt-4 text-xs text-slate-400 hover:text-white transition text-center"
          >
            ← Back to Platform
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060b14] text-slate-100 p-3 sm:p-5 pb-20 selection:bg-violet-500/30 selection:text-white">
      <div className="max-w-4xl mx-auto space-y-5 animate-fade-up">
        {/* Header */}
        <div className="fintech-card flex items-center justify-between gap-3 rounded-2xl p-3.5 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-xl bg-[#0b1220] border border-slate-800 hover:border-slate-700 text-slate-300 transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-white flex items-center flex-wrap gap-2">
                <span className="truncate">Promoter Dashboard</span>
                <span className="text-[10px] bg-violet-500/15 text-violet-300 border border-violet-500/30 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                  20% Rev Share
                </span>
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                {livePromoter.socialUsername} • <span className="tabular-nums-mono">{livePromoter.phone}</span>
                {lastSyncedAt && (
                  <span className="ml-2 text-emerald-400 tabular-nums-mono">
                    ● {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => syncDashboardData(true)}
              className="p-2 rounded-xl bg-[#0b1220] hover:bg-slate-800 text-slate-300 border border-slate-800 transition"
              title="Refresh live data"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin text-blue-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={logoutPromoter}
              className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 transition"
              title="Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Commission Wallet Hero */}
        <div className="fintech-card border-violet-500/25 rounded-3xl p-5 sm:p-6 relative overflow-hidden">
          <div className="absolute -right-16 -top-16 w-60 h-60 bg-violet-500/14 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -bottom-16 w-52 h-52 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold text-violet-300 uppercase tracking-widest block">
                  Available Commission Balance
                </span>
                <div className="text-3xl sm:text-4xl font-extrabold text-white mt-1.5 tracking-tight">
                  <AnimatedNumber value={analytics.availableCommission} prefix="₹" decimals={2} />
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Automatic 20% commission on every approved deposit by your referred players.
                </p>
              </div>

              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 border border-violet-500/30 flex items-center justify-center text-violet-300 shrink-0">
                <DollarSign className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
            </div>

            {/* Balance Breakdown */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-5">
              <div className="fintech-subcard border-violet-500/25 rounded-2xl p-3">
                <span className="text-[10px] font-semibold text-violet-300 uppercase tracking-wider block">Available</span>
                <span className="text-base font-bold text-white mt-0.5 block">
                  <AnimatedNumber value={analytics.availableCommission} prefix="₹" decimals={2} />
                </span>
              </div>
              <div className="fintech-subcard border-amber-500/25 rounded-2xl p-3">
                <span className="text-[10px] font-semibold text-amber-300 uppercase tracking-wider block">Pending Withdrawal</span>
                <span className="text-base font-bold text-amber-300 mt-0.5 block">
                  <AnimatedNumber value={analytics.pendingPayoutTotal} prefix="₹" decimals={2} />
                </span>
                {analytics.processingOnlyTotal > 0 && (
                  <span className="text-[10px] text-blue-300 block tabular-nums-mono mt-0.5">
                    ₹{analytics.processingOnlyTotal.toFixed(2)} processing
                  </span>
                )}
              </div>
              <div className="fintech-subcard border-emerald-500/25 rounded-2xl p-3">
                <span className="text-[10px] font-semibold text-emerald-300 uppercase tracking-wider block">Successful Paid</span>
                <span className="text-base font-bold text-emerald-300 mt-0.5 block">
                  <AnimatedNumber value={analytics.completedPayoutTotal} prefix="₹" decimals={2} />
                </span>
              </div>
              <div className="fintech-subcard rounded-2xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Lifetime Earned</span>
                <span className="text-base font-bold text-slate-100 mt-0.5 block">
                  <AnimatedNumber value={analytics.totalCommissionEarned} prefix="₹" decimals={2} />
                </span>
              </div>
            </div>

            {analytics.pendingPayoutTotal > 0 && (
              <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    <strong className="tabular-nums-mono">₹{analytics.pendingPayoutTotal.toFixed(2)}</strong> is held in {analytics.activePayoutCount} active withdrawal request{analytics.activePayoutCount === 1 ? '' : 's'}.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('payouts')}
                  className="text-[11px] font-bold text-amber-300 hover:text-amber-100 underline shrink-0"
                >
                  Track
                </button>
              </div>
            )}

            {/* Withdrawal Request Form */}
            <form onSubmit={handleRequestPayout} className="mt-5 pt-4 border-t border-slate-800/80 space-y-2.5">
              {payoutError && (
                <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-start gap-2">
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{payoutError}</span>
                </div>
              )}
              {payoutSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{payoutSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-4 relative flex items-center bg-[#0b1220] border border-slate-700/80 focus-within:border-violet-500 rounded-xl px-3 py-2 transition">
                  <span className="text-xs tabular-nums-mono font-bold text-violet-400 mr-1.5">₹</span>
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
                    className="w-full bg-transparent text-xs text-white tabular-nums-mono placeholder-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPayoutAmount(String(analytics.availableCommission));
                      payoutRequestKeyRef.current = null;
                    }}
                    className="ml-1 px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300 text-[10px] font-bold hover:bg-violet-500/30 transition"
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
                  className="sm:col-span-5 fintech-input py-2.5 text-xs"
                />

                <button
                  type="submit"
                  disabled={submittingPayout || analytics.availableCommission < 100}
                  className="sm:col-span-3 btn-violet px-4 py-2.5 text-xs flex items-center justify-center gap-1.5"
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
              <p className="text-[11px] text-slate-400">
                Requested amounts move from Available Balance to Pending Withdrawal and remain permanently tracked. Rejected requests are automatically refunded.
              </p>
            </form>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="fintech-card-hover rounded-2xl p-4">
            <div className="flex items-center gap-2 text-slate-400 mb-1.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/12 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Users className="w-3.5 h-3.5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider">Total Invited</span>
            </div>
            <span className="text-2xl font-extrabold tabular-nums-mono text-white">
              {analytics.totalInvited}
            </span>
            <span className="block text-[11px] text-slate-400 mt-0.5">
              {analytics.referredUsers.filter((u) => u.approvedDepositTotal > 0).length} active depositors
            </span>
          </div>

          <div className="fintech-card-hover rounded-2xl p-4">
            <div className="flex items-center gap-2 text-slate-400 mb-1.5">
              <div className="w-7 h-7 rounded-lg bg-blue-500/12 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider">Approved Deposits</span>
            </div>
            <span className="text-2xl font-extrabold text-blue-300">
              <AnimatedNumber value={analytics.depositVolume} prefix="₹" decimals={2} />
            </span>
            {analytics.pendingDepositVolume > 0 && (
              <span className="block text-[11px] text-amber-300 tabular-nums-mono mt-0.5">
                +₹{analytics.pendingDepositVolume.toFixed(2)} pending
              </span>
            )}
          </div>

          <div className="col-span-2 sm:col-span-1 fintech-card-hover rounded-2xl p-4">
            <div className="flex items-center gap-2 text-slate-400 mb-1.5">
              <div className="w-7 h-7 rounded-lg bg-violet-500/12 border border-violet-500/20 flex items-center justify-center text-violet-400">
                <DollarSign className="w-3.5 h-3.5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider">20% Earned Total</span>
            </div>
            <span className="text-2xl font-extrabold text-violet-300">
              <AnimatedNumber value={analytics.totalCommissionEarned} prefix="₹" decimals={2} />
            </span>
            <span className="block text-[11px] text-slate-400 mt-0.5">
              Lifetime commission
            </span>
          </div>
        </div>

        {/* Live Movements Tabs */}
        <div className="fintech-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 bg-[#080e1a] p-1 rounded-2xl border border-slate-800/90">
            <button
              type="button"
              onClick={() => setActiveTab('players')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all ${
                activeTab === 'players'
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-glow-violet'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Players ({analytics.referredUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('deposits')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all ${
                activeTab === 'deposits'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-glow-emerald'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Deposits ({analytics.referredDeposits.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payouts')}
              className={`py-2 px-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all ${
                activeTab === 'payouts'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-glow-blue'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Withdrawals ({payouts.length})
            </button>
          </div>

          {/* Tab 1: Invited Players Movements */}
          {activeTab === 'players' && (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {analytics.referredUsers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No referred players yet"
                  description="Share your referral link or code below to start earning 20% commission."
                />
              ) : (
                analytics.referredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="fintech-subcard flex items-center justify-between gap-3 p-3.5 rounded-2xl text-xs hover:border-slate-700/80 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="tabular-nums-mono font-bold text-white">{maskPhone(u.phone)}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            u.approvedDepositTotal > 0
                              ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25'
                              : 'bg-slate-800/80 text-slate-300 border-slate-700'
                          }`}
                        >
                          {u.approvedDepositTotal > 0 ? 'Depositor' : 'Joined'}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                        Joined {formatDateTime(u.createdAt)} • Wallet ₹{Number(u.walletBalance || 0).toFixed(2)}
                      </span>
                    </div>

                    <div className="text-right tabular-nums-mono shrink-0">
                      <span className="text-xs font-bold text-emerald-400 block">
                        Dep ₹{u.approvedDepositTotal.toFixed(2)}
                      </span>
                      <span className="text-[11px] font-semibold text-violet-300 block">
                        +₹{u.commissionGenerated.toFixed(2)} (20%)
                      </span>
                      {u.pendingDepositTotal > 0 && (
                        <span className="text-[10px] text-amber-300 block">
                          Pending ₹{u.pendingDepositTotal.toFixed(2)}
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
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {analytics.referredDeposits.length === 0 ? (
                <EmptyState
                  icon={ArrowDownLeft}
                  title="No referred deposits yet"
                  description="Deposits made by your invited players will appear here live."
                />
              ) : (
                analytics.referredDeposits.map((d) => {
                  const comm = Number((Number(d.amount || 0) * 0.20).toFixed(2));
                  return (
                    <div
                      key={d.id}
                      className="fintech-subcard flex items-center justify-between gap-3 p-3.5 rounded-2xl text-xs hover:border-slate-700/80 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                            d.status === 'APPROVED'
                              ? 'bg-emerald-500/12 border-emerald-500/20 text-emerald-400'
                              : d.status === 'REJECTED'
                              ? 'bg-rose-500/12 border-rose-500/20 text-rose-400'
                              : 'bg-amber-500/12 border-amber-500/20 text-amber-400'
                          }`}
                        >
                          <ArrowDownLeft className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="tabular-nums-mono font-bold text-white block truncate">
                            {maskPhone(d.userPhone)} • ₹{Number(d.amount || 0).toFixed(2)}
                          </span>
                          <span className="text-[11px] text-slate-400 block truncate">
                            {formatDateTime(d.createdAt)} • UTR: {d.utr || 'N/A'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <StatusBadge status={d.status} />
                        <span
                          className={`block text-[10px] tabular-nums-mono font-semibold mt-1 ${
                            d.status === 'APPROVED'
                              ? 'text-violet-300'
                              : d.status === 'REJECTED'
                              ? 'text-slate-500 line-through'
                              : 'text-amber-300'
                          }`}
                        >
                          {d.status === 'APPROVED'
                            ? `+₹${comm.toFixed(2)} credited`
                            : d.status === 'PENDING'
                            ? `Pending +₹${comm.toFixed(2)}`
                            : `₹${comm.toFixed(2)} void`}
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
                    className={`px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 transition border ${
                      payoutStatusFilter === f.id
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white border-blue-400/40 shadow-glow-blue'
                        : 'bg-[#0b1220] text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 max-h-[28rem] overflow-y-auto pr-1">
                {filteredPayouts.length === 0 ? (
                  <EmptyState
                    icon={Wallet}
                    title={payouts.length === 0 ? 'No withdrawals yet' : `No ${payoutStatusFilter.toLowerCase()} withdrawals`}
                    description={payouts.length === 0 ? 'Submit a withdrawal request (min ₹100) to track it here.' : 'Try selecting another status filter above.'}
                  />
                ) : (
                  filteredPayouts.map((p) => {
                    const meta = STATUS_META[p.status] || STATUS_META.PENDING;
                    const StatusIcon = meta.icon;
                    const isExpanded = expandedPayoutId === p.id;
                    const history = Array.isArray(p.statusHistory) ? p.statusHistory : [];

                    return (
                      <div
                        key={p.id}
                        className="fintech-subcard p-4 rounded-2xl text-xs space-y-3 hover:border-slate-700/80 transition"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="tabular-nums-mono font-bold text-white text-sm">
                                ₹{Number(p.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyWithdrawalId(p.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0b1220] border border-slate-700/70 text-[10px] tabular-nums-mono text-blue-300 hover:text-white transition"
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
                            <span className="text-[11px] text-slate-400 block">
                              {meta.description}
                            </span>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shrink-0 ${meta.badgeClass}`}
                          >
                            <StatusIcon className={`w-3 h-3 ${p.status === 'PROCESSING' ? 'animate-spin' : ''}`} />
                            <span>{meta.label}</span>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-slate-800/80 text-[11px]">
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider block">Payment Details</span>
                            <span className="tabular-nums-mono text-slate-200 break-all">{p.paymentDetails || p.upiId || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider block">Requested</span>
                            <span className="tabular-nums-mono text-slate-300">{formatDateTime(p.createdAt)}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider block">Last Updated</span>
                            <span className="tabular-nums-mono text-slate-300">{formatDateTime(p.updatedAt || p.createdAt)}</span>
                          </div>
                        </div>

                        {(p.adminRemarks || (p.status === 'REJECTED' && p.rejectionReason)) && (
                          <div
                            className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                              p.status === 'REJECTED'
                                ? 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                                : p.status === 'SUCCESSFUL'
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                                : 'bg-[#0b1220] border-slate-700/70 text-slate-200'
                            }`}
                          >
                            <MessageSquareText className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
                            <div>
                              <span className="font-bold block text-[10px] uppercase tracking-wider opacity-80">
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
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-300 hover:text-blue-200 transition"
                            >
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              <span>{isExpanded ? 'Hide status timeline' : `View status timeline (${history.length})`}</span>
                            </button>

                            {isExpanded && (
                              <div className="mt-2.5 ml-1.5 pl-3 border-l border-slate-700 space-y-2 animate-fade-in">
                                {history.map((step, i) => {
                                  const sm = STATUS_META[normalizePayoutStatus(step.status)] || STATUS_META.PENDING;
                                  return (
                                    <div key={i} className="text-[11px]">
                                      <div className="flex items-center flex-wrap gap-2">
                                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${sm.badgeClass}`}>
                                          {sm.label}
                                        </span>
                                        <span className="tabular-nums-mono text-[10px] text-slate-400">{formatDateTime(step.at)}</span>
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
        <div className="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-500/25 flex items-center justify-center text-violet-300">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Your Referral Link &amp; Code</h3>
              <p className="text-[11px] text-slate-400">Share anywhere to earn 20% commission on every approved deposit</p>
            </div>
          </div>

          <div className="fintech-subcard rounded-2xl p-3 flex items-center justify-between gap-2">
            <span className="text-xs tabular-nums-mono text-blue-300 truncate">
              {inviteLink}
            </span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="btn-primary px-3.5 py-1.5 text-xs flex items-center gap-1.5 shrink-0"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                Referral Code
              </span>
              <div className="flex items-center gap-2">
                <span className="px-4 py-2 rounded-xl bg-violet-500/12 border border-violet-500/30 tabular-nums-mono font-bold text-base text-violet-200 tracking-wider">
                  {livePromoter.code}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="btn-ghost px-3.5 py-2 text-xs"
                >
                  {copiedCode ? 'Copied ✓' : 'Copy Code'}
                </button>
              </div>
            </div>
          </div>

          <div className="fintech-subcard border-violet-500/20 rounded-2xl p-4 text-xs text-slate-300 space-y-1.5">
            <p className="font-bold text-white">How Commissions Work</p>
            <p>1. Share your link or code on YouTube, Instagram, Telegram, or WhatsApp.</p>
            <p>2. Referred players receive an instant ₹150 welcome bonus upon signup.</p>
            <p>3. Every approved deposit (min ₹100) credits <strong className="text-violet-300">20% automatically</strong> to your Available Balance.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
