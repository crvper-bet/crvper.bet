import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Wallet, ArrowDownLeft, ArrowUpRight, Copy, Check,
  Volume2, VolumeX, Headphones, Key, LogOut, Trophy, Award, Gift,
  Sparkles, ChevronRight, CheckCircle2, Smartphone, ShieldAlert,
  ShieldCheck, Calendar, Hash, Download, Trash2, FileText, AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { storage } from '../services/storage';
import { getCurrentSessionId } from '../services/security';
import { formatDateTime } from '../services/formatters';
import { validateNewPassword } from '../services/passwordPolicy';
import { AccessibleModal, AnimatedNumber, ConfirmDialog, showToast } from '../components/ui/DesignSystem';

export default function AccountPage({
  onBack,
  onGoToWallet,
  onGoToDeposit,
  onGoToWithdraw,
  onGoToActivity,
  onGoToPromoter,
  onOpenSupport
}) {
  const { user, logout, refreshUser } = useAuth();
  const [copiedId, setCopiedId] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [exportingData, setExportingData] = useState(false);

  const handleExportMyData = async () => {
    if (!user?.id || exportingData) return;
    sounds.playClick();
    setExportingData(true);
    try {
      let payload = null;
      try {
        const res = await fetch('/api/account-privacy', { credentials: 'include' });
        if (res.ok) payload = await res.json();
      } catch {}
      if (!payload) {
        payload = {
          exportedAt: new Date().toISOString(),
          account: {
            id: user.id,
            phone: user.phone,
            walletBalance: user.walletBalance,
            totalDeposited: user.totalDeposited,
            totalWithdrawn: user.totalWithdrawn,
            createdAt: user.createdAt
          },
          deposits: storage.getDeposits(user.id),
          withdrawals: storage.getWithdrawals(user.id),
          transactions: storage.getTransactions(user.id),
          wingoBets: storage.getWinGoBets(user.id)
        };
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `crvper-my-data-${user.id.slice(-6)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Your account data export has been downloaded.', 'success');
    } catch {
      showToast('Could not export data right now. Please try again.', 'error');
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccountRequest = async () => {
    setShowDeleteConfirm(false);
    try {
      const res = await fetch('/api/account-privacy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'DELETE_REQUEST' })
      });
      if (res.ok) {
        showToast('Deletion request logged. Support will verify and complete it.', 'success');
        return;
      }
    } catch {}
    showToast('Deletion request recorded. Please message 24/7 Support to confirm identity.', 'info');
  };
  const [copiedRef, setCopiedRef] = useState(false);
  const [isMuted, setIsMuted] = useState(() => sounds.isMuted());

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState(false);
  const [updatingPass, setUpdatingPass] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [sessions, setSessions] = useState(() => (user?.id ? storage.getDeviceSessions(user.id) : []));
  const currentSessionId = getCurrentSessionId();

  useEffect(() => {
    if (user?.id && showSessionsModal) {
      setSessions(storage.getDeviceSessions(user.id));
    }
  }, [user?.id, showSessionsModal]);

  if (!user) return null;

  const handleCopyId = () => {
    sounds.playClick();
    navigator.clipboard?.writeText(user.id);
    setCopiedId(true);
    showToast('User ID copied to clipboard.', 'success', 2000);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleCopyRef = () => {
    sounds.playClick();
    navigator.clipboard?.writeText(user.id.slice(-6).toUpperCase());
    setCopiedRef(true);
    showToast('Referral code copied.', 'success', 2000);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleToggleSound = () => {
    const nextState = !isMuted;
    setIsMuted(nextState);
    sounds.setMuted(nextState);
    if (!nextState) sounds.playClick();
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess(false);

    if (!oldPassword) {
      setPassError('Please enter your current password.');
      return;
    }
    const pwdCheck = validateNewPassword(newPassword);
    if (!pwdCheck.ok) {
      setPassError(pwdCheck.error);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('New passwords do not match.');
      return;
    }

    setUpdatingPass(true);
    try {
      await storage.updateUserPassword(user.id, newPassword, oldPassword);
      refreshUser();
      setPassSuccess(true);
      sounds.playWin();
      showToast('Password updated and synced to your account.', 'success');
      setTimeout(() => {
        setShowPasswordModal(false);
        setPassSuccess(false);
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }, 1200);
    } catch (err) {
      setPassError(err?.message || 'Could not update password. Please try again.');
    } finally {
      setUpdatingPass(false);
    }
  };

  const totalDep = Number(user.totalDeposited || 0);
  let vipTier = 'Bronze VIP';
  let tierBadge = 'bg-amber-500/15 border-amber-500/35 text-amber-300';
  let tierBar = 'from-[#f0ca6c] to-amber-500';
  let nextTier = 'Silver at ₹500';
  let remainingToNext = Math.max(0, 500 - totalDep);
  let progressPct = Math.min(100, Math.floor((totalDep / 500) * 100));

  if (totalDep >= 10000) {
    vipTier = 'Diamond VIP';
    tierBadge = 'bg-[#f0ca6c]/15 border-[#f0ca6c]/45 text-[#f7e2a3]';
    tierBar = 'from-[#f0ca6c] to-emerald-400';
    nextTier = 'Maximum Tier Reached';
    remainingToNext = 0;
    progressPct = 100;
  } else if (totalDep >= 2500) {
    vipTier = 'Platinum VIP';
    tierBadge = 'bg-violet-500/15 border-violet-500/35 text-violet-300';
    tierBar = 'from-violet-500 to-purple-400';
    nextTier = 'Diamond at ₹10,000';
    remainingToNext = Math.max(0, 10000 - totalDep);
    progressPct = Math.min(100, Math.floor((totalDep / 10000) * 100));
  } else if (totalDep >= 500) {
    vipTier = 'Silver VIP';
    tierBadge = 'bg-slate-500/20 border-slate-400/35 text-slate-200';
    tierBar = 'from-slate-300 to-slate-500';
    nextTier = 'Platinum at ₹2,500';
    remainingToNext = Math.max(0, 2500 - totalDep);
    progressPct = Math.min(100, Math.floor((totalDep / 2500) * 100));
  }

  const maskedPhone = user.phone ? `${user.phone.slice(0, 2)}••••••${user.phone.slice(-2)}` : 'N/A';
  const shortDisplayId = user.id.length > 14 ? `${user.id.slice(0, 8)}…${user.id.slice(-4)}` : user.id;
  const memberDate = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
    : '2026';

  const currentDeviceRecord = sessions.find((s) => s.sessionId === currentSessionId);

  return (
    <div className="min-h-[100dvh] bg-[#070a0f] text-slate-100 pb-6">
      {/* Crisp Obsidian Sticky Header */}
      <header className="sticky top-0 z-30 obsidian-header text-white px-3.5 sm:px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => { sounds.playClick(); onBack(); }}
            aria-label="Go back"
            className="w-10 h-10 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/10 text-slate-200 flex items-center justify-center transition active:scale-95"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h1 className="text-sm sm:text-[15px] font-extrabold text-white tracking-tight leading-tight">
              My Account
            </h1>
            <p className="text-[11px] text-[#f0ca6c] font-semibold leading-tight">
              Profile, VIP &amp; Security
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="w-10 h-10 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/10 text-slate-200 flex items-center justify-center transition active:scale-95"
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-3.5 sm:px-4 pt-4 space-y-3.5 animate-fade-up">
        {/* Identity & User ID Hero Card */}
        <div className="obsidian-gold-rim rounded-3xl p-4 sm:p-5 relative overflow-hidden">
          <div className="absolute -top-14 -right-14 w-36 h-36 bg-[#f0ca6c]/10 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#f0ca6c] to-[#b8892a] text-[#0b0e14] flex items-center justify-center text-lg font-extrabold tabular-nums shadow-[0_8px_18px_-6px_rgba(240,202,108,0.45)]">
                  {user.phone ? user.phone.slice(-2) : 'CR'}
                </div>
                <span
                  title="Verified active account"
                  className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-[#0e141f] flex items-center justify-center"
                >
                  <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                </span>
              </div>

              <div className="min-w-0">
                <span className="text-base sm:text-lg font-extrabold text-white tabular-nums tracking-tight block truncate">
                  +91 {maskedPhone}
                </span>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium mt-0.5">
                  <Calendar className="w-3 h-3 text-slate-500 shrink-0" />
                  <span>Member since {memberDate}</span>
                </div>
              </div>
            </div>

            <div className={`px-2.5 py-1 rounded-full border text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 shrink-0 ${tierBadge}`}>
              <Trophy className="w-3 h-3 shrink-0" />
              <span>{vipTier}</span>
            </div>
          </div>

          {/* Dedicated User ID Bar */}
          <div className="relative z-10 mt-4 rounded-2xl bg-[#0b1019] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#161f2f] border border-[#f0ca6c]/30 text-[#f0ca6c] flex items-center justify-center shrink-0">
                <Hash className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block leading-none">
                  Player User ID
                </span>
                <span
                  title={user.id}
                  className="text-xs sm:text-[13px] font-bold text-white tabular-nums-mono block truncate mt-0.5"
                >
                  {shortDisplayId}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyId}
              className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 shrink-0 transition active:scale-95 ${
                copiedId
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#161f2f] border-white/15 text-slate-200 hover:border-[#f0ca6c]/40 hover:text-[#f0ca6c]'
              }`}
            >
              {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId ? 'Copied' : 'Copy ID'}</span>
            </button>
          </div>

          {/* VIP Progress Section */}
          <div className="relative z-10 mt-4 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#f0ca6c]" />
                <span>VIP Progress</span>
              </span>
              <span className="font-bold text-slate-300 tabular-nums">
                {progressPct}% <span className="font-medium text-slate-500">•</span> {nextTier}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full bg-gradient-to-r ${tierBar} transition-all duration-700 rounded-full`}
                style={{ width: `${Math.max(progressPct, totalDep > 0 ? 4 : 0)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
              <span>Deposited: <strong className="text-white tabular-nums">₹{totalDep.toLocaleString('en-IN')}</strong></span>
              {remainingToNext > 0 ? (
                <span>₹{remainingToNext.toLocaleString('en-IN')} to next tier</span>
              ) : (
                <span className="text-emerald-400 font-semibold">Top perks unlocked</span>
              )}
            </div>
          </div>

          {/* Total Balance & Actions */}
          <div className="relative z-10 mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 tracking-wider block">
                Total Balance
              </span>
              <div className="text-2xl sm:text-[26px] font-extrabold text-champagne mt-0.5 leading-tight tabular-nums">
                <AnimatedNumber value={Number(user.walletBalance || 0)} prefix="₹" decimals={2} />
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
                className="btn-success flex-1 sm:flex-none min-h-[42px] px-4 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Deposit</span>
              </button>
              <button
                type="button"
                onClick={() => { sounds.playWithdraw(); onGoToWithdraw(); }}
                className="btn-primary flex-1 sm:flex-none min-h-[42px] px-4 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Withdraw</span>
              </button>
            </div>
          </div>
        </div>

        {/* Lifetime Stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="obsidian-card rounded-2xl p-3.5 sm:p-4">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Total Deposited
            </span>
            <span className="text-lg font-extrabold text-emerald-400 mt-1 block tabular-nums">
              <AnimatedNumber value={Number(user.totalDeposited || 0)} prefix="₹" decimals={2} />
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block">Verified payments</span>
          </div>
          <div className="obsidian-card rounded-2xl p-3.5 sm:p-4">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Total Withdrawn
            </span>
            <span className="text-lg font-extrabold text-white mt-1 block tabular-nums">
              <AnimatedNumber value={Number(user.totalWithdrawn || 0)} prefix="₹" decimals={2} />
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5 block">Direct UPI payouts</span>
          </div>
        </div>

        {/* Referral Card */}
        <div className="bg-gradient-to-br from-violet-500/15 via-[#0e141f] to-[#f0ca6c]/10 border border-violet-500/30 rounded-2xl p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold text-violet-200 flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-violet-400" />
                <span>Refer &amp; Earn 20% Commission</span>
              </span>
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Share your invite code or open the Promoter Hub to track live referrals &amp; payouts.
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <div className="flex-1 bg-[#0b1019] border border-violet-500/30 rounded-xl px-3.5 py-2.5 tabular-nums-mono font-extrabold text-sm text-white tracking-wider">
              {user.id.slice(-6).toUpperCase()}
            </div>
            <button
              type="button"
              onClick={handleCopyRef}
              className="btn-violet min-h-[42px] px-4 py-2 text-xs font-bold flex items-center gap-1.5 shrink-0"
            >
              {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedRef ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {/* Account & Activity Links */}
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 block">
            Account &amp; Activity
          </span>
          <div className="obsidian-card rounded-2xl divide-y divide-white/10 overflow-hidden">
            {[
              {
                icon: Wallet,
                title: 'Wallet Dashboard',
                desc: 'Balances, quick top-up & ledger',
                color: 'bg-[#f0ca6c]/15 border-[#f0ca6c]/30 text-[#f0ca6c]',
                onClick: onGoToWallet
              },
              {
                icon: Award,
                title: 'Activity & Orders',
                desc: 'Deposits, withdrawals & game records',
                color: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
                onClick: onGoToActivity
              },
              {
                icon: Sparkles,
                title: 'Promoter & Partner Hub',
                desc: '20% commission & withdrawal tracker',
                color: 'bg-violet-500/15 border-violet-500/30 text-violet-400',
                onClick: onGoToPromoter
              }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => { sounds.playClick(); item.onClick(); }}
                  className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition group text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs sm:text-[13px] font-bold text-white block truncate">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-slate-400 block truncate">
                        {item.desc}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#f0ca6c] group-hover:translate-x-0.5 transition shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Security, Device & Preferences */}
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 block">
            Security &amp; Preferences
          </span>

          {/* Active Device Info Card */}
          <div className="obsidian-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-white block truncate">
                  {currentDeviceRecord?.device || 'Current Browser Session'}
                </span>
                <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>Protected • {sessions.length || 1} active session(s)</span>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { sounds.playClick(); setSessions(storage.getDeviceSessions(user.id)); setShowSessionsModal(true); }}
              className="px-3 py-1.5 rounded-xl bg-[#161f2f] border border-white/15 text-xs font-bold text-[#f0ca6c] hover:bg-[#1f2c42] transition shrink-0"
            >
              Manage
            </button>
          </div>

          <div className="obsidian-card rounded-2xl divide-y divide-white/10 overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </div>
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-white block">Sound Effects</span>
                  <span className="text-[11px] text-slate-400">Interactive audio feedback</span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!isMuted}
                aria-label="Toggle sound effects"
                onClick={handleToggleSound}
                className={`w-12 h-7 rounded-full transition-colors relative p-0.5 ${!isMuted ? 'bg-emerald-500' : 'bg-slate-700'}`}
              >
                <span className={`block w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${!isMuted ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => { sounds.playClick(); setShowPasswordModal(true); }}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition group text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#f0ca6c]/15 border border-[#f0ca6c]/30 flex items-center justify-center text-[#f0ca6c]">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-white block">Security &amp; Password</span>
                  <span className="text-[11px] text-slate-400">Update login credentials</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#f0ca6c] transition" />
            </button>

            <button
              type="button"
              onClick={() => { sounds.playClick(); setSessions(storage.getDeviceSessions(user.id)); setShowSessionsModal(true); }}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition group text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-white block">Device Sessions</span>
                  <span className="text-[11px] text-slate-400">Review &amp; revoke remote logins</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-violet-400 transition" />
            </button>

            <button
              type="button"
              onClick={() => { sounds.playClick(); onOpenSupport(); }}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition group text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Headphones className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-white block">24/7 Customer Support</span>
                  <span className="text-[11px] text-emerald-400 font-semibold">● Online &amp; ready</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition" />
            </button>

            <button
              type="button"
              onClick={handleExportMyData}
              disabled={exportingData}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition group text-left disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                  <Download className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-white block">
                    {exportingData ? 'Preparing Export…' : 'Export My Data'}
                  </span>
                  <span className="text-[11px] text-slate-400">Download wallet, bets &amp; history (JSON)</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition" />
            </button>

            <button
              type="button"
              onClick={() => { sounds.playClick(); setShowPrivacyModal(true); }}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition group text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-500/20 border border-white/10 flex items-center justify-center text-slate-300">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-white block">Privacy Policy &amp; Data Rights</span>
                  <span className="text-[11px] text-slate-400">Plain-language storage &amp; deletion terms</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white transition" />
            </button>

            <button
              type="button"
              onClick={() => { sounds.playClick(); setShowDeleteConfirm(true); }}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-rose-500/10 transition group text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-rose-300 block">Delete My Data / Account</span>
                  <span className="text-[11px] text-slate-400">Submit a permanent deletion request</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-rose-400 transition" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setShowLogoutConfirm(true);
            }}
            className="w-full min-h-[46px] mt-3 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-2xl p-3.5 flex items-center justify-center gap-2 text-rose-300 font-bold text-xs transition active:scale-[0.99]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Request Account & Data Deletion?"
        description="Pending balances and financial audit records required by law will be reviewed before permanent deletion."
        confirmLabel="Submit Request"
        cancelLabel="Cancel"
        variant="danger"
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteAccountRequest}
      />

      <AccessibleModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
        labelledBy="privacy-policy-title"
        backdropClassName="bg-slate-950/70 backdrop-blur-sm"
        containerClassName="w-full max-w-md obsidian-card border border-white/15 text-slate-100 rounded-3xl p-6 space-y-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] animate-modal-in max-h-[85dvh] overflow-y-auto"
      >
        <h3 id="privacy-policy-title" className="text-base font-extrabold text-white">
          Privacy Policy (Plain Language)
        </h3>
        <div className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
          <p><strong className="text-white">What we store:</strong> Your mobile number, encrypted credentials, wallet balance, deposits, withdrawals, and game bet history.</p>
          <p><strong className="text-white">Why we store it:</strong> To credit deposits, settle bets accurately, prevent duplicate/fraudulent claims, and provide customer support.</p>
          <p><strong className="text-white">Who sees it:</strong> Only your authenticated account and authorized support/admin staff verifying payments.</p>
          <p><strong className="text-white">Your rights:</strong> You can export your data as JSON anytime or submit a deletion request directly from your Account page.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowPrivacyModal(false)}
          className="btn-primary w-full min-h-[44px] text-xs font-bold"
        >
          Close
        </button>
      </AccessibleModal>

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        title="Sign Out of Crvper.bet?"
        description="You can sign back in anytime with your mobile number and password."
        confirmLabel="Sign Out"
        cancelLabel="Stay Logged In"
        variant="danger"
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          sounds.playClick();
          logout();
        }}
      />

      {/* Device Sessions Modal */}
      <AccessibleModal
        isOpen={showSessionsModal}
        onClose={() => setShowSessionsModal(false)}
        labelledBy="device-sessions-title"
        backdropClassName="bg-slate-950/70 backdrop-blur-sm"
        containerClassName="w-full max-w-md obsidian-card border border-white/15 text-slate-100 rounded-3xl p-6 space-y-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] animate-modal-in"
      >
        <div>
          <h3 id="device-sessions-title" className="text-lg font-extrabold text-white flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-violet-400" />
            <span>Active Device Sessions</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Review devices logged into your account or revoke remote access immediately.
          </p>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {sessions.length === 0 ? (
            <div className="bg-[#0b1019] border border-white/10 rounded-2xl p-3.5 text-xs text-slate-300">
              Current browser session active ({currentSessionId || 'active'}).
            </div>
          ) : (
            sessions.map((s) => {
              const isCurrent = s.sessionId === currentSessionId;
              return (
                <div key={s.sessionId} className="bg-[#0b1019] border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{s.device}</span>
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-300 shrink-0">
                          This Device
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      Signed in {formatDateTime(s.createdAt)}
                    </span>
                  </div>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => {
                        storage.revokeDeviceSession(user.id, s.sessionId);
                        setSessions(storage.getDeviceSessions(user.id));
                        showToast('Device session revoked.', 'info');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-bold shrink-0"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              const revoked = storage.revokeOtherDeviceSessions(user.id, currentSessionId);
              setSessions(storage.getDeviceSessions(user.id));
              showToast(`Signed out ${revoked} other session(s).`, 'success');
            }}
            className="btn-danger min-h-[42px] flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Sign Out Others</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSessionsModal(false)}
            className="btn-ghost min-h-[42px] px-4 py-2.5 text-xs font-bold"
          >
            Done
          </button>
        </div>
      </AccessibleModal>

      {/* Change Password Modal */}
      <AccessibleModal
        isOpen={showPasswordModal}
        onClose={() => !updatingPass && setShowPasswordModal(false)}
        labelledBy="change-password-title"
        backdropClassName="bg-slate-950/70 backdrop-blur-sm"
        containerClassName="w-full max-w-sm obsidian-card border border-white/15 text-slate-100 rounded-3xl p-6 relative shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] animate-modal-in"
      >
        <h3 id="change-password-title" className="text-lg font-extrabold text-white mb-1">
          Change Password
        </h3>
        <p className="text-xs text-slate-400 mb-4">Set a new password for your account.</p>

        {passError && (
          <div
            role="alert"
            className="mb-3 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-semibold flex items-center justify-center gap-2 animate-crv-shake"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
            <span>{passError}</span>
          </div>
        )}
        {passSuccess && (
          <div className="mb-3 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>Password updated!</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3">
          <div>
            <label htmlFor="acc-old-pass" className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
              Current Password
            </label>
            <input id="acc-old-pass" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} placeholder="Enter current password" className="fintech-input" required />
          </div>
          <div>
            <label htmlFor="acc-new-pass" className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
              New Password
            </label>
            <input id="acc-new-pass" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Min 8 chars, letters & 2+ numbers" className="fintech-input" required />
          </div>
          <div>
            <label htmlFor="acc-confirm-pass" className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
              Confirm New Password
            </label>
            <input id="acc-confirm-pass" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" className="fintech-input" required />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" disabled={updatingPass} onClick={() => setShowPasswordModal(false)} className="btn-ghost min-h-[42px] flex-1 py-2.5 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" disabled={updatingPass} className="btn-primary min-h-[42px] flex-1 py-2.5 text-xs font-bold">
              {updatingPass ? 'Saving...' : 'Update Password'}
            </button>
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}
