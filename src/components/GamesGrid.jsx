import React, { useState, useEffect } from 'react';
import { Flame, Play, Users, ChevronRight, Sparkles, Bomb, Dices, Layers, CircleDot } from 'lucide-react';
import { sounds } from '../services/audio';

const CATEGORIES = [
  { id: 'all', label: 'All Games' },
  { id: 'popular', label: 'Popular' },
  { id: 'crash', label: 'Crash' },
  { id: 'lottery', label: 'Win Go' },
  { id: 'mini', label: 'Mini Games' }
];

export default function GamesGrid({ onSelectGame }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [liveTick, setLiveTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setLiveTick((v) => v + 1), 1500);
    return () => clearInterval(t);
  }, []);

  const games = [
    {
      id: 'wingo',
      name: 'Win Go',
      tag: '30s • 1m • 3m • 5m',
      badge: 'Hot',
      rtp: '98.0% RTP',
      category: ['popular', 'lottery'],
      gradient: 'from-[#FF5A5F] to-[#E11D48]',
      icon: CircleDot,
      subtitle: liveTick % 2 === 0 ? 'Round live now' : 'Color & Number 10X'
    },
    {
      id: 'aviator',
      name: 'Aviator',
      tag: 'Crash Multiplier',
      badge: 'Live',
      rtp: '97.0% RTP',
      category: ['popular', 'crash'],
      gradient: 'from-[#0B0D12] to-[#3B0D18]',
      icon: Sparkles,
      subtitle: 'Dual Bet • Dark Mode'
    },
    {
      id: 'mines',
      name: 'Mines',
      tag: '4x4 Diamond Grid',
      badge: 'Popular',
      rtp: '98.0% RTP',
      category: ['popular', 'mini'],
      gradient: 'from-[#059669] to-[#10B981]',
      icon: Bomb,
      subtitle: 'Instant cashout'
    },
    {
      id: 'plinko',
      name: 'Plinko',
      tag: 'Up to 100x Drop',
      badge: 'New',
      rtp: '97.0% RTP',
      category: ['mini'],
      gradient: 'from-[#7C3AED] to-[#A855F7]',
      icon: Flame,
      subtitle: 'Low • Med • High'
    },
    {
      id: 'tower',
      name: 'Neon Tower',
      tag: '9-Tier Risk Ladder',
      badge: 'Classic',
      rtp: '97.5% RTP',
      category: ['mini'],
      gradient: 'from-[#EA580C] to-[#F59E0B]',
      icon: Layers,
      subtitle: 'Up to 500x'
    },
    {
      id: 'dice',
      name: 'Quantum Dice',
      tag: '100-Point Odds',
      badge: 'Fast',
      rtp: '98.5% RTP',
      category: ['mini'],
      gradient: 'from-[#0284C7] to-[#0EA5E9]',
      icon: Dices,
      subtitle: 'Roll Over / Under'
    }
  ];

  const filteredGames = selectedCategory === 'all'
    ? games
    : games.filter((g) => g.category.includes(selectedCategory));

  return (
    <div className="w-full max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-4 select-none">
      {/* Header */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-5 rounded-full bg-gradient-to-b from-[#FF5A5F] to-[#EF4444]" />
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
            Popular Games
          </h3>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#F7DADA] text-[11px] text-slate-600 shadow-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <Users className="w-3 h-3 text-slate-400" />
          <span className="tabular-nums font-bold text-slate-800">16,080</span>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              sounds.playClick();
              setSelectedCategory(cat.id);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition border ${
              selectedCategory === cat.id
                ? 'bg-gradient-to-r from-[#FF5A5F] to-[#EF4444] text-white border-transparent shadow-coral'
                : 'bg-white border-[#F7DADA] text-slate-600 hover:text-[#EF4444]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* 2-column compact game grid on mobile, 3-column on desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
        {filteredGames.map((game) => {
          const Icon = game.icon;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => {
                sounds.playClick();
                onSelectGame(game.id);
              }}
              className="fintech-card-hover group rounded-2xl overflow-hidden text-left flex flex-col w-full active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              {/* Artwork Header */}
              <div className={`relative w-full aspect-[16/10] bg-gradient-to-br ${game.gradient} p-3 flex flex-col justify-between overflow-hidden`}>
                <div className="absolute -right-5 -bottom-5 w-20 h-20 rounded-full bg-white/15 blur-xl pointer-events-none" />
                <div className="flex items-center justify-between gap-1 relative z-10">
                  <span className="px-2 py-0.5 rounded-full bg-white/22 backdrop-blur-sm text-[10px] font-bold uppercase tracking-wider text-white">
                    {game.badge}
                  </span>
                  <span className="text-[10px] font-bold tabular-nums text-white/90">
                    {game.rtp}
                  </span>
                </div>
                <div className="flex items-end justify-between relative z-10">
                  <Icon className="w-8 h-8 text-white drop-shadow-md group-hover:scale-110 transition-transform" />
                  <span className="w-7 h-7 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-sm group-hover:scale-105 transition">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </span>
                </div>
              </div>

              {/* Label Footer */}
              <div className="p-2.5 sm:p-3 bg-white flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 truncate group-hover:text-[#EF4444] transition-colors">
                    {game.name}
                  </h4>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {game.tag}
                  </p>
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] font-semibold text-[#EF4444]">
                  <span className="truncate">{game.subtitle}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
