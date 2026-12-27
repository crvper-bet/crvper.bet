import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Wallet, ArrowDownLeft, ArrowUpRight, Copy, Check,
  Volume2, VolumeX, Headphones, Key, LogOut, Trophy, Award, Gift,
  Sparkles, ChevronRight, CheckCircle2, Smartphone, ShieldAlert
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { storage } from '../services/storage';
import { getCurrentSessionId } from '../services/security';
import { formatDateTime } from '../services/formatters';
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
    navigator.clipboard.writeText(user.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleCopyRef = () => {
    sounds.playClick();
    navigator.clipboard.writeText(user.id.slice(-6).toUpperCase());
    setCopiedRef(true);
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
    if (!newPassword || newPassword.length < 4) {
      setPassError('New password must be at least 4 characters.');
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
  let tierColor = 'from-amber-500/20 to-orange-500/10 border-amber-500/30 text-amber-300';
  let nextTier = 'Silver (₹500)';
  let progressPct = Math.min(100, Math.floor((totalDep / 500) * 100));

  if (totalDep >= 10000) {
    vipTier = 'Diamond VIP';
    tierColor = 'from-blue-500/25 to-violet-500/25 border-blue-400/40 text-blue-200';
    nextTier = 'Max Tier';
    progressPct = 100;
  } else if (totalDep >= 2500) {
    vipTier = 'Platinum VIP';
    tierColor = 'from-violet-500/20 to-purple-500/20 border-violet-400/35 text-violet-200';
    nextTier = 'Diamond (₹10,000)';
    progressPct = Math.min(100, Math.floor((totalDep / 10000) * 100));
  } else if (totalDep >= 500) {
    vipTier = 'Silver VIP';
    tierColor = 'from-slate-400/20 to-slate-500/10 border-slate-400/30 text-slate-200';
    nextTier = 'Platinum (₹2,500)';
    progressPct = Math.min(100, Math.floor((totalDep / 2500) * 100));
  }

  const maskedPhone = user.phone ? `${user.phone.slice(0, 2)}••••••${user.phone.slice(-2)}` : 'N/A';
  const memberDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : '2026';

  return (
    <div className="min-h-screen bg-[#060b14] text-slate-100 pb-28 selection:bg-blue-500/30 selection:text-white">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-[#060b14]/85 backdrop-blur-xl border-b border-slate-800/70 px-4 py-3.5">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={() => { sounds.playClick(); onBack(); }}
            className="p-2 rounded-xl bg-[#0d1424] border border-slate-800 hover:border-slate-700 text-slate-300 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h1 className="text-sm font-bold text-white tracking-tight">My Account</h1>
            <p className="text-[10px] text-blue-400 font-semibold uppercase tracking-wider">Player Profile</p>
          </div>
          <button
            type="button"
            onClick={handleToggleSound}
            className={`p-2 rounded-xl border transition ${
              isMuted
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                : 'bg-blue-500/10 border-blue-500/30 text-blue-300'
            }`}
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto p-4 space-y-4 animate-fade-up">
        {/* Identity Hero Card */}
        <div className="relative overflow-hidden fintech-card rounded-3xl p-5">
          <div className="absolute -top-16 -right-16 w-48 h-48 bg-blue-500/12 blur-3xl pointer-events-none rounded-full" />
          <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-violet-500/10 blur-3xl pointer-events-none rounded-full" />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 p-[1.5px] shadow-glow-blue">
                  <div className="w-full h-full bg-[#080e1a] rounded-[14.5px] flex items-center justify-center text-lg font-extrabold text-white tabular-nums-mono">
                    {user.phone ? user.phone.slice(-2) : 'CR'}
                  </div>
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 bg-emerald-400 w-3.5 h-3.5 rounded-full border-2 border-[#080e1a]" />
              </div>

              <div className="min-w-0">
                <span className="text-base sm:text-lg font-extrabold text-white tabular-nums-mono block truncate">
                  +91 {maskedPhone}
                </span>
                <div className="flex items-center flex-wrap gap-2 mt-1">
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0b1220] border border-slate-700/70 text-[10px] tabular-nums-mono text-slate-300 hover:text-white transition"
                  >
                    <span>ID: {user.id.slice(0, 10)}...</span>
                    {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
                  </button>
                  <span className="text-[10px] text-slate-500">Since {memberDate}</span>
                </div>
              </div>
            </div>

            <div className={`px-2.5 py-1 rounded-full bg-gradient-to-r ${tierColor} border text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0`}>
              <Trophy className="w-3 h-3" />
              <span>{vipTier}</span>
            </div>
          </div>

          {/* VIP Progress */}
          <div className="mt-4 pt-4 border-t border-slate-800/80">
            <div className="flex justify-between text-[11px] mb-1.5 font-semibold">
              <span className="text-slate-400">VIP Progress</span>
              <span className="text-blue-300 tabular-nums-mono">{progressPct}% • {nextTier}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-700 rounded-full"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Balance & Quick Actions */}
          <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider block">Total Balance</span>
              <div className="text-2xl font-extrabold text-white mt-0.5">
                <AnimatedNumber value={Number(user.walletBalance || 0)} prefix="₹" decimals={2} />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
                className="btn-primary px-3.5 py-2 text-xs flex items-center gap-1"
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Deposit</span>
              </button>
              <button
                type="button"
                onClick={() => { sounds.playWithdraw(); onGoToWithdraw(); }}
                className="btn-ghost px-3.5 py-2 text-xs flex items-center gap-1"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Withdraw</span>
              </button>
            </div>
          </div>
        </div>

        {/* Lifetime Stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="fintech-card rounded-2xl p-4">
            <span className="text-[10px] uppercase font-semibold text-slate-400 block tracking-wider">Total Deposited</span>
            <span className="text-lg font-bold text-emerald-400 mt-1 block">
              <AnimatedNumber value={Number(user.totalDeposited || 0)} prefix="₹" decimals={2} />
            </span>
            <span className="text-[10px] text-slate-500 mt-0.5 block">Verified payments</span>
          </div>
          <div className="fintech-card rounded-2xl p-4">
            <span className="text-[10px] uppercase font-semibold text-slate-400 block tracking-wider">Total Withdrawn</span>
            <span className="text-lg font-bold text-slate-100 mt-1 block">
              <AnimatedNumber value={Number(user.totalWithdrawn || 0)} prefix="₹" decimals={2} />
            </span>
            <span className="text-[10px] text-slate-500 mt-0.5 block">Direct UPI payouts</span>
          </div>
        </div>

        {/* Referral Card */}
        <div className="fintech-card border-violet-500/25 rounded-2xl p-4 relative overflow-hidden">
          <div className="absolute -right-12 -top-12 w-32 h-32 bg-violet-500/12 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10">
            <span className="text-xs font-bold text-violet-200 flex items-center gap-2">
              <Gift className="w-4 h-4 text-violet-400" />
              <span>Refer &amp; Earn 20% Commission</span>
            </span>
            <p className="text-[11px] text-slate-400 mt-1">
              Share your personal code or open the Promoter Hub to track live referrals &amp; payouts.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <div className="flex-1 bg-[#0b1220] border border-violet-500/25 rounded-xl px-3 py-2 tabular-nums-mono font-bold text-xs text-white">
                {user.id.slice(-6).toUpperCase()}
              </div>
              <button
                type="button"
                onClick={handleCopyRef}
                className="btn-violet px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedRef ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <div className="space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 px-1 block">
            Account &amp; Activity
          </span>
          {[
            { icon: Wallet, title: 'Wallet Dashboard', desc: 'Balances, quick top-up & ledger', color: 'bg-blue-500/12 border-blue-500/25 text-blue-400', onClick: onGoToWallet },
            { icon: Award, title: 'Activity & Orders', desc: 'Deposits, withdrawals & game records', color: 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400', onClick: onGoToActivity },
            { icon: Sparkles, title: 'Promoter & Partner Hub', desc: '20% commission & withdrawal tracker', color: 'bg-violet-500/12 border-violet-500/25 text-violet-400', onClick: onGoToPromoter }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => { sounds.playClick(); item.onClick(); }}
                className="w-full fintech-card hover:border-blue-500/30 rounded-2xl p-3.5 flex items-center justify-between transition group"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-bold text-white block">{item.title}</span>
                    <span className="text-[11px] text-slate-400">{item.desc}</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition" />
              </button>
            );
          })}
        </div>

        {/* Settings */}
        <div className="space-y-2 pt-1">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 px-1 block">
            Preferences &amp; Support
          </span>

          <div className="fintech-card rounded-2xl p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-400">
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </div>
              <div>
                <span className="text-xs font-bold text-white block">Sound Effects</span>
                <span className="text-[11px] text-slate-400">Interactive audio feedback</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleSound}
              className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${!isMuted ? 'bg-blue-500' : 'bg-slate-700'}`}
            >
              <div className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${!isMuted ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => { sounds.playClick(); setShowPasswordModal(true); }}
            className="w-full fintech-card hover:border-blue-500/30 rounded-2xl p-3.5 flex items-center justify-between transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-blue-400">
                <Key className="w-4 h-4" />
              </div>
              <div className="text-left">
                <span className="text-xs font-bold text-white block">Security &amp; Password</span>
                <span className="text-[11px] text-slate-400">Update login credentials</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 transition" />
          </button>

          <button
            type="button"
            onClick={() => { sounds.playClick(); setSessions(storage.getDeviceSessions(user.id)); setShowSessionsModal(true); }}
            className="w-full fintech-card hover:border-violet-500/30 rounded-2xl p-3.5 flex items-center justify-between transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/12 border border-violet-500/25 flex items-center justify-center text-violet-400">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="text-left">
                <span className="text-xs font-bold text-white block">Device Sessions &amp; Sign-Out</span>
                <span className="text-[11px] text-slate-400">{sessions.length || 1} active session(s)</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-violet-400 transition" />
          </button>

          <button
            type="button"
            onClick={() => { sounds.playClick(); onOpenSupport(); }}
            className="w-full fintech-card hover:border-blue-500/30 rounded-2xl p-3.5 flex items-center justify-between transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                <Headphones className="w-4 h-4" />
              </div>
              <div className="text-left">
                <span className="text-xs font-bold text-white block">24/7 Customer Support</span>
                <span className="text-[11px] text-emerald-400 font-medium">● Online</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition" />
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setShowLogoutConfirm(true);
            }}
            className="w-full mt-3 bg-rose-500/10 hover:bg-rose-500/18 border border-rose-500/25 rounded-2xl p-3.5 flex items-center justify-center gap-2 text-rose-300 font-semibold text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        title="Sign Out of CRVPER?"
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
        backdropClassName="bg-black/80 backdrop-blur-md"
        containerClassName="w-full max-w-md fintech-card rounded-3xl p-6 space-y-4 animate-modal-in"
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
            <div className="fintech-subcard rounded-2xl p-3.5 text-xs text-slate-400">
              Current browser session active ({currentSessionId || 'active'}).
            </div>
          ) : (
            sessions.map((s) => {
              const isCurrent = s.sessionId === currentSessionId;
              return (
                <div key={s.sessionId} className="fintech-subcard rounded-2xl p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{s.device}</span>
                      {isCurrent && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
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
                      className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-bold shrink-0"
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
            className="btn-danger flex-1 py-2.5 text-xs flex items-center justify-center gap-1.5"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Sign Out All Other Devices</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSessionsModal(false)}
            className="btn-ghost px-4 py-2.5 text-xs"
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
        backdropClassName="bg-black/80 backdrop-blur-md"
        containerClassName="w-full max-w-sm fintech-card rounded-3xl p-6 relative animate-modal-in"
      >
        <h3 id="change-password-title" className="text-lg font-extrabold text-white mb-1">Change Password</h3>
        <p className="text-xs text-slate-400 mb-4">Set a new password for your account.</p>

        {passError && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-300 text-xs font-medium text-center">
            {passError}
          </div>
        )}
        {passSuccess && (
          <div className="mb-3 p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>Password updated!</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3">
          <div>
            <label htmlFor="acc-old-pass" className="text-[11px] font-semibold text-slate-400 block mb-1">Current Password</label>
            <input id="acc-old-pass" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} className="fintech-input" required />
          </div>
          <div>
            <label htmlFor="acc-new-pass" className="text-[11px] font-semibold text-slate-400 block mb-1">New Password</label>
            <input id="acc-new-pass" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="fintech-input" required />
          </div>
          <div>
            <label htmlFor="acc-confirm-pass" className="text-[11px] font-semibold text-slate-400 block mb-1">Confirm New Password</label>
            <input id="acc-confirm-pass" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="fintech-input" required />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" disabled={updatingPass} onClick={() => setShowPasswordModal(false)} className="btn-ghost flex-1 py-2.5 text-xs">Cancel</button>
            <button type="submit" disabled={updatingPass} className="btn-primary flex-1 py-2.5 text-xs">
              {updatingPass ? 'Saving...' : 'Update Password'}
            </button>
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}
