import React from 'react';
import { User, LogOut, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { AnimatedNumber, StatusBadge } from './ui/DesignSystem';

export default function ProfileModal({ isOpen, onClose }) {
  const { user, logout } = useAuth();

  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-sm fintech-card rounded-3xl p-6 relative space-y-4 animate-modal-in">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800/70 transition"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500/20 to-violet-500/20 border border-blue-500/30 text-blue-300 flex items-center justify-center mx-auto mb-3 shadow-glow-blue">
            <User className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-extrabold text-white tracking-tight">Player Profile</h3>
          <p className="text-xs tabular-nums-mono text-blue-300 mt-0.5">+91 {user.phone}</p>
        </div>

        <div className="fintech-subcard rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="flex justify-between items-center gap-2">
            <span className="text-slate-400">Verification</span>
            {user.hasDeposited ? (
              <StatusBadge status="APPROVED" labelOverride="Unlocked" />
            ) : (
              <StatusBadge status="PENDING" labelOverride="₹100 Required" />
            )}
          </div>

          <div className="flex justify-between items-center">
            <span className="text-slate-400">Wallet Balance</span>
            <span className="font-bold text-white">
              <AnimatedNumber value={Number(user.walletBalance || 0)} prefix="₹" decimals={2} />
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-slate-400">Invited By</span>
            <span className="tabular-nums-mono text-violet-300 font-semibold">{user.referredBy || 'Direct'}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            logout();
            onClose();
          }}
          className="w-full py-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/18 text-rose-300 border border-rose-500/25 font-semibold text-xs flex items-center justify-center gap-2 transition"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
