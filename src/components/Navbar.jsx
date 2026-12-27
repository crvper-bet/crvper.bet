import React from 'react';
import { User, Headphones, Plus, Zap, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { AnimatedNumber } from './ui/DesignSystem';

export default function Navbar({
  onGoHome,
  onOpenCommandPalette,
  onOpenSupport,
  onOpenProfile,
  onOpenPromoter,
  onOpenAdmin,
  onGoToDeposit,
  onGoToWallet
}) {
  const { user } = useAuth();
  const balance = user ? Number(user.walletBalance || 0) : 0;

  return (
    <header className="sticky top-0 z-40 w-full bg-[#060b14]/82 backdrop-blur-xl border-b border-slate-800/70 px-3 sm:px-5 py-2.5">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
        {/* Brand Identity */}
        <button
          type="button"
          aria-label="Go to CRVPER Home"
          className="flex items-center space-x-2.5 cursor-pointer select-none shrink-0 group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          onClick={() => {
            sounds.playClick();
            if (onGoHome) onGoHome();
            else window.location.hash = '';
          }}
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 p-[1px] shadow-glow-blue transition-transform duration-200 group-hover:scale-105">
            <div className="w-full h-full bg-[#080e1a] rounded-[11px] flex items-center justify-center">
              <Zap className="w-4 h-4 text-blue-400 fill-blue-400/20" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              CRVPER
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-blue-300 bg-blue-500/12 border border-blue-500/25 px-1.5 py-0.5 rounded-md hidden xs:inline-block">
              BET
            </span>
          </div>
        </button>

        {/* Quick Actions */}
        <div className="flex items-center gap-2">
          {user && (
            <div className="flex items-center bg-[#0d1424]/90 border border-slate-800/90 rounded-2xl p-1 shadow-card">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onGoToWallet) onGoToWallet();
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 text-left transition group rounded-xl hover:bg-slate-800/40"
                title="View Wallet"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-white group-hover:text-blue-300 transition-colors">
                  <AnimatedNumber value={balance} prefix="₹" decimals={2} />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sounds.playDeposit();
                  if (onGoToDeposit) onGoToDeposit();
                }}
                className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1"
                title="Deposit Funds"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span className="hidden xs:inline">Deposit</span>
              </button>
            </div>
          )}

          {/* Command Palette (Ctrl/Cmd + K) */}
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenCommandPalette();
              }}
              aria-label="Open Command Palette (Ctrl+K)"
              title="Quick Search & Shortcuts (Ctrl+K)"
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-[#0d1424] hover:bg-[#131d33] border border-slate-800/90 hover:border-blue-500/40 text-slate-300 hover:text-white transition flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
            >
              <Search className="w-4 h-4" />
              <span className="hidden md:inline text-[11px] tabular-nums-mono font-semibold text-slate-400">
                ⌘K
              </span>
            </button>
          )}

          {/* Support */}
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenSupport();
            }}
            aria-label="Open 24/7 live support"
            className="relative p-2 rounded-xl bg-[#0d1424] hover:bg-[#131d33] border border-slate-800/90 hover:border-slate-700 text-slate-300 hover:text-blue-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
            title="Live Support"
          >
            <Headphones className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 ring-2 ring-[#060b14]" />
          </button>

          {/* Profile */}
          {user ? (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenProfile();
              }}
              aria-label="Open player account"
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-[#0d1424] hover:bg-[#131d33] border border-slate-800/90 hover:border-blue-500/40 text-slate-200 transition flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
              title="My Account"
            >
              <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-500/20 to-violet-500/20 border border-blue-500/25 flex items-center justify-center text-blue-300">
                <User className="w-3.5 h-3.5" />
              </div>
              <span className="hidden sm:inline text-xs tabular-nums-mono font-semibold text-slate-300">
                ••{user.phone ? user.phone.slice(-4) : '00'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenProfile();
              }}
              className="btn-primary px-4 py-1.5 text-xs"
            >
              Log In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
