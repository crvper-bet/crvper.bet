import React from 'react';
import { User, Headphones, Plus, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { AnimatedNumber } from './ui/DesignSystem';
import BrandLogo from './BrandLogo';

export default function Navbar({
  onGoHome,
  onOpenCommandPalette,
  onOpenSupport,
  onOpenProfile,
  onGoToDeposit,
  onGoToWallet
}) {
  const { user } = useAuth();
  const balance = user ? Number(user.walletBalance || 0) : 0;

  return (
    <header className="sticky top-0 z-40 w-full coral-header text-white shadow-[0_6px_20px_-10px_rgba(239,68,68,0.45)] px-3 sm:px-4 py-2.5">
      <div className="max-w-lg sm:max-w-5xl mx-auto flex items-center justify-between gap-2">
        {/* Brand Identity */}
        <button
          type="button"
          aria-label="Go to Crvper.bet Home"
          className="flex items-center cursor-pointer select-none shrink-0 group rounded-xl py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          onClick={() => {
            sounds.playClick();
            if (onGoHome) onGoHome();
            else window.location.hash = '';
          }}
        >
          <BrandLogo variant="onCoral" size="sm" className="group-hover:[&>span:first-child]:scale-105" />
        </button>

        {/* Quick Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {user && (
            <div className="flex items-center bg-white/95 text-slate-900 rounded-full p-0.5 pl-2.5 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onGoToWallet) onGoToWallet();
                }}
                className="flex items-center gap-1 pr-2 py-0.5 text-left transition rounded-full hover:bg-rose-50"
                title="View Wallet"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums">
                  <AnimatedNumber value={balance} prefix="₹" decimals={2} />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sounds.playDeposit();
                  if (onGoToDeposit) onGoToDeposit();
                }}
                aria-label="Deposit Funds"
                className="bg-gradient-to-r from-[#FF5A5F] to-[#EF4444] hover:brightness-105 text-white px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-0.5 shadow-sm active:scale-95 transition"
                title="Deposit Funds"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
                <span className="hidden xs:inline">Add</span>
              </button>
            </div>
          )}

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenCommandPalette();
              }}
              aria-label="Open Command Palette (Ctrl+K)"
              title="Quick Search (Ctrl+K)"
              className="p-2 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenSupport();
            }}
            aria-label="Open 24/7 live support"
            title="Live Support"
            className="relative p-2 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Headphones className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-300 ring-1 ring-[#EF4444]" />
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenProfile();
              }}
              aria-label="Open player account"
              title="My Account"
              className="p-2 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 text-white transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <User className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenProfile();
              }}
              className="bg-white text-[#EF4444] font-bold px-3.5 py-1.5 rounded-full text-xs shadow-sm"
            >
              Log In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
