import React, { useState, useEffect } from 'react';
import { ArrowLeft, QrCode, ShieldAlert, CheckCircle2, Clock, AlertCircle, Loader2, Lock } from 'lucide-react';
import { storage } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { compressImageToDataUrl } from '../services/imageUtils';
import { AnimatedNumber, StatusBadge } from '../components/ui/DesignSystem';
import { toUserFriendlyError } from '../services/errorMessages';

export default function WithdrawPage({ onBack, onTriggerCompulsoryModal, onGoToDeposit }) {
  const { user, refreshUser } = useAuth();
  const [amount, setAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrUrl, setQrUrl] = useState(null);
  const [optimizingQr, setOptimizingQr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [withdrawals, setWithdrawals] = useState(() =>
    user?.id ? storage.getWithdrawals(user.id) : []
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!user) return;
      setWithdrawals(storage.getWithdrawals(user.id));
      try {
        const fresh = await storage.getWithdrawalsAsync({ userId: user.id });
        if (active && Array.isArray(fresh)) setWithdrawals(fresh);
      } catch {}
    };
    load();
    window.addEventListener('crvper_withdrawals_updated', load);
    window.addEventListener('crvper_withdrawals_changed', load);
    window.addEventListener('crvper_withdrawal_updated', load);
    return () => {
      active = false;
      window.removeEventListener('crvper_withdrawals_updated', load);
      window.removeEventListener('crvper_withdrawals_changed', load);
      window.removeEventListener('crvper_withdrawal_updated', load);
    };
  }, [user?.id]);

  const handleQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setOptimizingQr(true);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxWidth: 720,
        maxHeight: 720,
        quality: 0.78,
        maxOutputChars: 240000
      });
      setQrUrl(compressed);
    } catch (err) {
      setError(err?.message || 'Could not process the selected QR image.');
    } finally {
      setOptimizingQr(false);
    }
  };

  const eligibility = storage.getWithdrawalEligibility(user?.id);
  const isUnlocked = Boolean(eligibility.hasDeposited);
  const isWageringDone = Boolean(eligibility.hasMetWagering);
  const [resetCountdown, setResetCountdown] = useState(eligibility.resetTimeFormatted);

  useEffect(() => {
    if (!eligibility.isLimitReached || !eligibility.resetTimeRemainingMs) {
      setResetCountdown(null);
      return;
    }
    const interval = setInterval(() => {
      const fresh = storage.getWithdrawalEligibility(user?.id);
      if (!fresh.isLimitReached) {
        setResetCountdown(null);
        refreshUser();
      } else {
        setResetCountdown(fresh.resetTimeFormatted);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [eligibility.isLimitReached, eligibility.resetTimeRemainingMs, user?.id]);

  const handleWithdrawRequest = async (e) => {
    e.preventDefault();
    if (submitting || optimizingQr) return;
    setError('');
    sounds.playClick();
    if (!user) return;

    if (!eligibility.hasDeposited) {
      setError('You must make a minimum deposit of ₹100 before you can withdraw. Bonus winnings cannot be withdrawn without a real deposit.');
      return;
    }
    if (!eligibility.hasMetWagering) {
      setError(eligibility.wageringMessage || `You need to wager ₹${eligibility.wageringRemaining.toFixed(2)} more to meet your promotional requirement.`);
      return;
    }
    if (eligibility.withdrawalCount >= eligibility.maxWithdrawalRequests) {
      setError(`You have reached the maximum limit of ${eligibility.maxWithdrawalRequests} withdrawal requests.`);
      return;
    }
    if (eligibility.remainingCombinedWithdrawal <= 0) {
      setError(`You have reached the maximum combined withdrawal limit of ₹${eligibility.maxCombinedWithdrawal.toLocaleString()} in 12 hours.`);
      return;
    }

    const effectiveMin = Math.min(100, eligibility.remainingCombinedWithdrawal);
    const numAmount = Number(amount);
    if (!numAmount || numAmount < effectiveMin) {
      setError(`Minimum withdrawal amount is ₹${effectiveMin}.`);
      return;
    }
    if (numAmount > eligibility.remainingCombinedWithdrawal) {
      setError(`Amount exceeds your remaining withdrawal limit. You have ₹${eligibility.remainingCombinedWithdrawal.toFixed(2)} remaining out of your ₹${eligibility.maxCombinedWithdrawal.toLocaleString()} combined limit across ${eligibility.maxWithdrawalRequests} requests.`);
      return;
    }
    if (numAmount > eligibility.rawWithdrawableBalance) {
      setError(`Amount cannot exceed your withdrawable balance (₹${eligibility.rawWithdrawableBalance.toFixed(2)}). Promotional bonus cannot be withdrawn directly.`);
      return;
    }
    if (!upiId && !qrUrl) {
      setError('Please provide either your UPI ID or upload your UPI QR code.');
      return;
    }

    setSubmitting(true);
    try {
      await storage.createWithdrawalRequest({
        userId: user.id,
        userPhone: user.phone,
        amount: numAmount,
        upiId: upiId.trim() || 'UPI QR Attached',
        qrUrl: qrUrl || null
      });
      refreshUser();
      setWithdrawals(storage.getWithdrawals(user.id));
      setSuccess(true);
      sounds.playWin();
    } catch (err) {
      setError(toUserFriendlyError(err, 'Withdrawal failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const withdrawableAmount = eligibility.withdrawableBalance;

  return (
    <div className="min-h-[100dvh] bg-[#070a0f] text-slate-100 px-3 sm:px-4 pt-3.5 pb-24">
      <div className="max-w-lg mx-auto animate-fade-up">
        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <button
            type="button"
            onClick={() => { sounds.playClick(); onBack(); }}
            aria-label="Go back"
            className="w-10 h-10 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/10 text-slate-200 hover:text-[#f0ca6c] flex items-center justify-center shadow-sm transition shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c]/60"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-white tracking-tight">Withdraw Funds</h1>
            <p className="text-xs text-slate-400">Direct instant UPI payout</p>
          </div>
        </div>

        {/* 1. Deposit Requirement */}
        {!isUnlocked && (
          <div className="mb-4 fintech-card border-amber-500/35 rounded-3xl p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Verification Required</p>
                <h3 className="text-sm font-bold text-white">Deposit Condition Incomplete</h3>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-4">
              Make a minimum deposit of <strong className="text-amber-300 tabular-nums-mono">₹100</strong> to unlock withdrawals. Bonus winnings require a real deposit first.
            </p>
            <button
              type="button"
              onClick={() => {
                sounds.playDeposit();
                if (onGoToDeposit) onGoToDeposit();
                else if (onTriggerCompulsoryModal) onTriggerCompulsoryModal();
              }}
              className="btn-primary w-full py-3 text-xs"
            >
              Deposit ₹100 Now →
            </button>
          </div>
        )}

        {/* 2. Wagering Notice */}
        {isUnlocked && !isWageringDone && (
          <div className="mb-4 fintech-card border-blue-500/30 rounded-3xl p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase text-blue-300 tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-400" />
                <span>Betting Requirement</span>
              </span>
              <span className="text-xs tabular-nums-mono font-semibold text-slate-300">
                ₹{eligibility.wageringWagered.toFixed(2)} / ₹{eligibility.wageringRequired.toFixed(2)}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-3">
              Wager ₹{eligibility.wageringRemaining.toFixed(2)} more to unlock full withdrawals.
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

        {/* 3. Policy Limits */}
        <div className="fintech-card rounded-3xl p-4 mb-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-1">
            <span className="text-[11px] font-bold uppercase text-slate-300 tracking-wider">Withdrawal Limits</span>
            <span className="text-[10px] text-slate-400 font-medium">3 Requests • ₹{eligibility.maxCombinedWithdrawal.toLocaleString()} / 12h</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="p-2.5 rounded-2xl fintech-subcard">
              <span className="text-[10px] uppercase font-semibold text-slate-400 block">Requests</span>
              <span className={`text-sm tabular-nums-mono font-bold ${eligibility.withdrawalCount >= eligibility.maxWithdrawalRequests ? 'text-rose-400' : 'text-emerald-400'}`}>
                {eligibility.withdrawalCount} / {eligibility.maxWithdrawalRequests}
              </span>
              <span className="text-[10px] text-slate-500 block">{eligibility.remainingWithdrawalRequests} remaining</span>
            </div>
            <div className="p-2.5 rounded-2xl fintech-subcard">
              <span className="text-[10px] uppercase font-semibold text-slate-400 block">Combined Limit</span>
              <span className={`text-sm tabular-nums-mono font-bold ${eligibility.remainingCombinedWithdrawal <= 0 ? 'text-rose-400' : 'text-amber-300'}`}>
                ₹{eligibility.totalWithdrawnAmount.toFixed(0)} / ₹{eligibility.maxCombinedWithdrawal.toLocaleString()}
              </span>
              <span className="text-[10px] text-slate-500 block">₹{eligibility.remainingCombinedWithdrawal.toFixed(2)} left</span>
            </div>
          </div>

          {eligibility.isLimitReached && (
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5 text-amber-300">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>12-Hour Cooldown</span>
                </span>
                {resetCountdown && (
                  <span className="px-2 py-0.5 rounded-md bg-black/40 border border-amber-500/30 text-amber-200 tabular-nums-mono font-bold text-[11px]">
                    {resetCountdown}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300">{eligibility.limitMessage}</p>
            </div>
          )}
        </div>

        {/* 4. Vault Breakdown */}
        <div className="fintech-card rounded-3xl p-5 mb-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider block">Withdrawable Balance</span>
              <div className="text-2xl font-extrabold text-white mt-0.5">
                <AnimatedNumber value={withdrawableAmount} prefix="₹" decimals={2} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAmount(String(Math.floor(withdrawableAmount)))}
              disabled={withdrawableAmount <= 0}
              className="btn-ghost px-3 py-1.5 text-xs text-blue-300 disabled:opacity-40"
            >
              Use Max
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl fintech-subcard">
              <span className="text-[10px] uppercase font-semibold text-slate-400 block">Deposits</span>
              <span className="text-xs tabular-nums-mono font-bold text-slate-100">₹{eligibility.depositBalance.toFixed(2)}</span>
            </div>
            <div className="p-2 rounded-xl fintech-subcard">
              <span className="text-[10px] uppercase font-semibold text-violet-300 block">Bonus</span>
              <span className="text-xs tabular-nums-mono font-bold text-violet-200">₹{eligibility.bonusBalance.toFixed(2)}</span>
            </div>
            <div className="p-2 rounded-xl fintech-subcard">
              <span className="text-[10px] uppercase font-semibold text-blue-300 block">Winnings</span>
              <span className="text-xs tabular-nums-mono font-bold text-blue-200">₹{eligibility.winningsBalance.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Form or Success */}
        {success ? (
          <div className="fintech-card border-emerald-500/30 rounded-3xl p-6 text-center animate-modal-in">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-extrabold text-white">Withdrawal Requested</h2>
            <p className="text-xs text-slate-300 mt-2">
              Request for <strong className="text-emerald-400 tabular-nums-mono">₹{amount}</strong> submitted for finance review.
            </p>
            <button
              type="button"
              onClick={() => { setSuccess(false); setAmount(''); }}
              className="btn-primary w-full mt-5 py-3 text-sm"
            >
              Make Another Request
            </button>
          </div>
        ) : (
          <form onSubmit={handleWithdrawRequest} className="fintech-card rounded-3xl p-5 space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-start gap-2 font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Withdraw Amount (₹)
              </label>
              <div className="relative flex items-center bg-[#0b1220] border border-slate-700/80 rounded-xl overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition">
                <span className="pl-4 pr-2 text-xl font-bold text-blue-400 tabular-nums-mono">₹</span>
                <input
                  type="number"
                  min="1"
                  max={withdrawableAmount}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-transparent py-3 pr-4 text-2xl font-bold text-white tabular-nums-mono focus:outline-none"
                  placeholder="0.00"
                  required
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 flex items-center justify-between gap-2">
                <span>Remaining limit: <strong className="text-amber-300 tabular-nums-mono">₹{eligibility.remainingCombinedWithdrawal.toFixed(2)}</strong></span>
                <span className="text-slate-500">{eligibility.remainingWithdrawalRequests} of {eligibility.maxWithdrawalRequests} left</span>
              </p>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                UPI ID / VPA
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. yourname@oksbi"
                className="fintech-input tabular-nums-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Or Upload Personal UPI QR
              </label>
              <div className="relative border-2 border-dashed border-slate-700 hover:border-blue-500/60 rounded-2xl p-4 text-center cursor-pointer transition bg-[#0b1220]">
                <input type="file" accept="image/*" onChange={handleQrUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
                {qrUrl ? (
                  <div className="flex flex-col items-center">
                    <img src={qrUrl} alt="Your QR" width={160} height={96} loading="lazy" decoding="async" className="max-h-24 rounded-lg object-contain mb-1.5" />
                    <span className="text-[11px] text-emerald-400 font-semibold">QR uploaded</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-400">
                    <QrCode className="w-5 h-5 text-blue-400" />
                    <span className="text-xs font-semibold text-slate-200">Upload UPI QR image</span>
                    <span className="text-[10px] text-slate-500">Optional fast payout scanning</span>
                  </div>
                )}
              </div>
            </div>

            {!isUnlocked ? (
              <button
                type="button"
                onClick={() => {
                  sounds.playDeposit();
                  if (onGoToDeposit) onGoToDeposit();
                  else if (onTriggerCompulsoryModal) onTriggerCompulsoryModal();
                }}
                className="btn-primary w-full py-3.5 text-sm flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>Deposit ₹100 to Unlock</span>
              </button>
            ) : eligibility.isLimitReached ? (
              <button
                type="button"
                disabled
                className="w-full py-3.5 bg-slate-800/70 border border-slate-700 text-slate-400 font-semibold rounded-xl text-xs cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Clock className="w-4 h-4 text-amber-400" />
                <span>Limit reached — resets in {resetCountdown || eligibility.resetTimeFormatted || '12h'}</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full py-3.5 text-sm flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{submitting ? 'Submitting...' : 'Request Withdrawal'}</span>
              </button>
            )}
          </form>
        )}

        {/* History */}
        {withdrawals.length > 0 && (
          <div className="mt-6 fintech-card rounded-2xl p-4">
            <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">
              Withdrawal History
            </h4>
            <div className="space-y-2">
              {withdrawals.map((w) => (
                <div key={w.id} className="fintech-subcard flex items-center justify-between p-3 rounded-xl text-xs">
                  <div>
                    <span className="tabular-nums-mono font-bold text-white block">₹{w.amount}</span>
                    <span className="text-[10px] text-slate-400 tabular-nums-mono">{w.upiId}</span>
                  </div>
                  <StatusBadge status={w.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
