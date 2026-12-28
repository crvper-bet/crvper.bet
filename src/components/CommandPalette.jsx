import React, { useState, useEffect, useMemo } from 'react';
import {
  Search, Flame, Wallet, ArrowDownLeft, ArrowUpRight, LineChart, User,
  Headphones, ShieldCheck, Users, Sparkles, Compass, Copy, X
} from 'lucide-react';
import { AccessibleModal, showToast } from './ui/DesignSystem';
import { sounds } from '../services/audio';

export default function CommandPalette({
  isOpen,
  onClose,
  user,
  onNavigateView,
  onSelectGame,
  onOpenSupport,
  onStartTour
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [isOpen]);

  const commands = useMemo(() => {
    const items = [
      { id: 'home', group: 'Navigation', label: 'Home Dashboard', hint: 'Main lobby', icon: Flame, action: () => onNavigateView('home') },
      { id: 'deposit', group: 'Banking', label: 'Deposit Funds (UPI / QR)', hint: 'Add INR', icon: ArrowDownLeft, action: () => onNavigateView('deposit') },
      { id: 'withdraw', group: 'Banking', label: 'Withdraw Funds', hint: 'Payout to UPI', icon: ArrowUpRight, action: () => onNavigateView('withdraw') },
      { id: 'wallet', group: 'Banking', label: 'Wallet Vault & Balances', hint: '4-bucket view', icon: Wallet, action: () => onNavigateView('wallet') },
      { id: 'activity', group: 'Navigation', label: 'Activity & Orders Ledger', hint: 'History & filters', icon: LineChart, action: () => onNavigateView('activity') },
      { id: 'account', group: 'Account', label: 'Account, Password & Device Sessions', hint: 'Security settings', icon: User, action: () => onNavigateView('account') },
      { id: 'support', group: 'Support', label: '24/7 Live Support Desk', hint: 'Chat with admin', icon: Headphones, action: () => onOpenSupport() },
      { id: 'game-aviator', group: 'Games', label: 'Play Aviator', hint: 'Crash multiplier', icon: Sparkles, action: () => onSelectGame('aviator') },
      { id: 'game-mines', group: 'Games', label: 'Play Mines (4x4)', hint: 'Gems & bombs', icon: Sparkles, action: () => onSelectGame('mines') },
      { id: 'game-wingo', group: 'Games', label: 'Play Win Go (60s)', hint: 'Color & number', icon: Sparkles, action: () => onSelectGame('wingo') },
      { id: 'game-plinko', group: 'Games', label: 'Play Circuit Plinko', hint: 'Up to 100x', icon: Sparkles, action: () => onSelectGame('plinko') },
      { id: 'game-tower', group: 'Games', label: 'Play Neon Tower', hint: '9-tier ladder', icon: Sparkles, action: () => onSelectGame('tower') },
      { id: 'game-dice', group: 'Games', label: 'Play Quantum Dice', hint: '100-point odds', icon: Sparkles, action: () => onSelectGame('dice') },
      { id: 'promoter', group: 'Portals', label: 'Promoter Hub (20% Commission)', hint: 'Affiliate portal', icon: Users, action: () => onNavigateView('promoter') },
      { id: 'admin', group: 'Portals', label: 'Admin Control Center', hint: 'Staff portal', icon: ShieldCheck, action: () => onNavigateView('admin') },
      { id: 'tour', group: 'Actions', label: 'Replay First-Time Platform Tour', hint: 'Walkthrough', icon: Compass, action: () => onStartTour() }
    ];

    if (user?.id) {
      items.push({
        id: 'copy-ref',
        group: 'Actions',
        label: 'Copy My Referral Code',
        hint: user.id.slice(-6).toUpperCase(),
        icon: Copy,
        action: () => {
          navigator.clipboard?.writeText(user.id.slice(-6).toUpperCase());
          showToast('Referral code copied to clipboard!', 'success');
        }
      });
    }
    return items;
  }, [user, onNavigateView, onSelectGame, onOpenSupport, onStartTour]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.hint.toLowerCase().includes(q)
    );
  }, [commands, query]);

  const handleRun = (item) => {
    if (!item) return;
    sounds.playClick();
    onClose();
    item.action();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      handleRun(filtered[activeIndex]);
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="command-palette-title"
      backdropClassName="bg-black/80 backdrop-blur-md"
      containerClassName="coral-page w-full max-w-lg fintech-card border-rose-200 rounded-3xl overflow-hidden shadow-2xl animate-modal-in"
    >
      <div className="p-3.5 border-b border-slate-800/80 flex items-center gap-2.5">
        <Search className="w-4 h-4 text-blue-400 shrink-0" />
        <input
          id="command-palette-title"
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
          onKeyDown={handleKeyDown}
          aria-label="Search commands, games, or pages"
          placeholder="Type a game, page, or action (e.g., Deposit, Mines, Support)..."
          className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
          autoFocus
        />
        <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] tabular-nums-mono text-slate-400">
          ESC
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close command palette"
          className="p-1 rounded-lg text-slate-400 hover:text-white transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="max-h-80 overflow-y-auto p-2 space-y-1">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No matching commands for &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filtered.map((item, idx) => {
            const Icon = item.icon;
            const selected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleRun(item)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition ${
                  selected
                    ? 'bg-blue-600/20 border border-blue-500/40 text-white'
                    : 'border border-transparent text-slate-300 hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0b1220] border border-slate-800 flex items-center justify-center text-blue-400 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold block truncate">{item.label}</span>
                    <span className="text-[11px] text-slate-400">{item.group}</span>
                  </div>
                </div>
                <span className="text-[11px] tabular-nums-mono text-slate-400 shrink-0 ml-2">
                  {item.hint}
                </span>
              </button>
            );
          })
        )}
      </div>
    </AccessibleModal>
  );
}
