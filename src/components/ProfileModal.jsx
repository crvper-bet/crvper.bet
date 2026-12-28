import React from 'react';
import { User, LogOut, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { AccessibleModal, AnimatedNumber, StatusBadge } from './ui/DesignSystem';

export default function ProfileModal({ isOpen, onClose, onGoToAccount }) {
  const { user, logout } = useAuth();

  if (!user) return null;

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="profile-modal-title"
      backdropClassName="bg-slate-950/55 backdrop-blur-sm"
      containerClassName="w-full max-w-sm bg-white border border-[#F5D6D6] text-slate-900 rounded-3xl p-6 relative space-y-4 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.3)] animate-modal-in"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close profile dialog"
        className="absolute top-3.5 right-3.5 w-9 h-9 flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl hover:bg-rose-50 transition"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FF5A5F] to-[#E11D48] text-white flex items-center justify-center mx-auto mb-3 shadow-[0_8px_18px_-6px_rgba(239,68,68,0.5)]">
          <User className="w-7 h-7" />
        </div>
        <h3 id="profile-modal-title" className="text-lg font-extrabold text-slate-900 tracking-tight">
          Player Profile
        </h3>
        <p className="text-xs tabular-nums-mono font-bold text-[#EF4444] mt-0.5">+91 {user.phone}</p>
      </div>

      <div className="bg-[#FFF7F7] border border-[#F5D6D6] rounded-2xl p-4 space-y-2.5 text-xs">
        <div className="flex justify-between items-center gap-2">
          <span className="text-slate-600 font-medium">Verification</span>
          {user.hasDeposited ? (
            <StatusBadge status="APPROVED" labelOverride="Unlocked" />
          ) : (
            <StatusBadge status="PENDING" labelOverride="₹100 Required" />
          )}
        </div>

        <div className="flex justify-between items-center">
          <span className="text-slate-600 font-medium">Wallet Balance</span>
          <span className="font-extrabold text-slate-900">
            <AnimatedNumber value={Number(user.walletBalance || 0)} prefix="₹" decimals={2} />
          </span>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-slate-600 font-medium">Invited By</span>
          <span className="tabular-nums-mono text-violet-700 font-bold">{user.referredBy || 'Direct'}</span>
        </div>
      </div>

      <div className="space-y-2">
        {onGoToAccount && (
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onClose();
              onGoToAccount();
            }}
            className="btn-primary w-full min-h-[44px] py-2.5 text-xs font-bold flex items-center justify-center gap-2"
          >
            <span>Open Account Settings</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            logout();
            onClose();
          }}
          className="w-full min-h-[44px] py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-2 transition"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </AccessibleModal>
  );
}
