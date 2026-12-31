import React from 'react';
import { User, Headphones, Plus, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { BalanceTicker } from './motion/BalanceTicker';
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
    <header className="sticky top-0 z-40 w-full obsidian-header text-white shadow-[0_8px_24px_-12px_rgba(0,0,0,0.8)] px-3 sm:px-4 py-2.5">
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
          <BrandLogo variant="dark" size="sm" className="group-hover:[&>span:first-child]:scale-105" />
        </button>

        {/* Quick Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {user && (
            <div className="flex items-center bg-[#080d16] border border-amber-300/35 text-slate-100 rounded-full p-0.5 pl-2.5 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  if (onGoToWallet) onGoToWallet();
                }}
                className="flex items-center gap-1.5 pr-2 py-0.5 text-left transition rounded-full hover:bg-white/5"
                title="View Wallet"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <BalanceTicker
                  value={balance}
                  decimals={2}
                  sizeClassName="text-xs sm:text-sm font-extrabold text-[#f0ca6c]"
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  sounds.playDeposit();
                  if (onGoToDeposit) onGoToDeposit();
                }}
                aria-label="Deposit Funds"
                className="bg-gradient-to-b from-[#34d399] to-[#059669] hover:brightness-105 text-[#04140e] px-2.5 py-1 rounded-full text-[11px] font-extrabold flex items-center gap-0.5 shadow-sm active:scale-[0.96] transition"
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
              className="p-2 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/15 text-slate-200 hover:text-[#f0ca6c] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c]/70"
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
            className="relative p-2 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/15 text-slate-200 hover:text-[#f0ca6c] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c]/70"
          >
            <Headphones className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 ring-1 ring-[#0b1019]" />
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
              className="p-2 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/15 text-slate-200 hover:text-[#f0ca6c] transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c]/70"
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
              className="bg-gradient-to-r from-[#f0ca6c] to-[#d4a546] text-[#0b0e14] font-extrabold px-3.5 py-1.5 rounded-full text-xs shadow-sm"
            >
              Log In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
