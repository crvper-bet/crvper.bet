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
      { id: 'game-wingo', group: 'Games', label: 'Play Win Go', hint: 'Color & number', icon: Sparkles, action: () => onSelectGame('wingo') },
      { id: 'game-plinko', group: 'Games', label: 'Play Plinko', hint: 'Up to 100x', icon: Sparkles, action: () => onSelectGame('plinko') },
      { id: 'game-tower', group: 'Games', label: 'Play Neon Tower', hint: '9-tier ladder', icon: Sparkles, action: () => onSelectGame('tower') },
      { id: 'game-dice', group: 'Games', label: 'Play Quantum Dice', hint: '100-point odds', icon: Sparkles, action: () => onSelectGame('dice') },
      { id: 'game-orbital', group: '3D Suite', label: 'Play Orbital Surge', hint: '3D Crash 1000×', icon: Sparkles, action: () => onSelectGame('orbital-surge') },
      { id: 'game-helios', group: '3D Suite', label: 'Play Helios Pendulum', hint: '3D Gyro 500×', icon: Sparkles, action: () => onSelectGame('helios-pendulum') },
      { id: 'game-roller777', group: '3D Suite', label: 'Play 777 Roller Spin', hint: '3D 3-Drum Slot', icon: Sparkles, action: () => onSelectGame('roller-spin-777') },
      { id: 'game-pillar', group: '3D Suite', label: 'Play Hyperion Pillar', hint: '3D Pillar 250×', icon: Sparkles, action: () => onSelectGame('hyperion-pillar') },
      { id: 'game-chronos', group: '3D Suite', label: 'Play Chronos Vault', hint: '5×5 Matrix', icon: Sparkles, action: () => onSelectGame('chronos-vault') },
      { id: 'game-tectonic', group: '3D Suite', label: 'Play Tectonic Ridge', hint: '8-tier climb', icon: Sparkles, action: () => onSelectGame('tectonic-ridge') },
      { id: 'game-prism', group: '3D Suite', label: 'Play Prism Foundry', hint: 'Optical laser', icon: Sparkles, action: () => onSelectGame('prism-foundry') },
      { id: 'game-astrolabe', group: '3D Suite', label: 'Play Aether Astrolabe', hint: '0–99.99 dial', icon: Sparkles, action: () => onSelectGame('aether-astrolabe') },
      { id: 'game-roulette', group: '3D Suite', label: 'Play Cipher Roulette', hint: '37-pocket rotor', icon: Sparkles, action: () => onSelectGame('cipher-roulette') },
      { id: 'game-baccarat', group: '3D Suite', label: 'Play Titan Baccarat 3D', hint: '8-deck shoe', icon: Sparkles, action: () => onSelectGame('titan-baccarat-3d') },
      { id: 'promoter', group: 'Portals', label: 'Promoter Hub (20% Commission)', hint: 'Affiliate portal', icon: Users, action: () => onNavigateView('promoter') },
      { id: 'admin', group: 'Portals', label: 'Admin Control Center', hint: 'Staff portal', icon: ShieldCheck, action: () => onNavigateView('admin') },
      { id: 'tour', group: 'Actions', label: 'Replay Platform Tour', hint: 'Walkthrough', icon: Compass, action: () => onStartTour() }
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
      backdropClassName="bg-slate-950/75 backdrop-blur-sm"
      containerClassName="w-full max-w-lg obsidian-card border border-white/15 text-slate-100 rounded-3xl overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] animate-modal-in"
    >
      <div className="px-4 py-3.5 border-b border-white/10 flex items-center gap-2.5 bg-[#0b1019]">
        <Search className="w-4 h-4 text-[#f0ca6c] shrink-0" />
        <input
          id="command-palette-title"
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
          onKeyDown={handleKeyDown}
          aria-label="Search commands, games, or pages"
          placeholder="Search games, banking, or actions..."
          className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 font-medium focus:outline-none"
          autoFocus
        />
        <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-[#161f2f] border border-white/10 text-[10px] font-bold tabular-nums-mono text-slate-400">
          ESC
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close command palette"
          className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="max-h-80 overflow-y-auto p-2 space-y-1">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs font-medium text-slate-400">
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
                    ? 'bg-[#f0ca6c]/15 border border-[#f0ca6c]/35 text-white'
                    : 'border border-transparent text-slate-300 hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                    selected
                      ? 'bg-[#f0ca6c]/20 border-[#f0ca6c]/40 text-[#f0ca6c]'
                      : 'bg-[#0b1019] border-white/10 text-slate-400'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-white block truncate">{item.label}</span>
                    <span className="text-[11px] text-slate-400">{item.group}</span>
                  </div>
                </div>
                <span className="text-[11px] tabular-nums-mono text-slate-400 font-semibold shrink-0 ml-2">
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
