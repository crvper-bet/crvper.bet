import React, { useState, useEffect } from 'react';
import { Play, Users, ChevronRight, Sparkles } from 'lucide-react';
import { sounds } from '../services/audio';
import { filter3DGames } from '../lib/gameEngine/lobbyRegistry.ts';
import OriginalsPosterArt from './game/OriginalsPosterArt.tsx';

import wingoArt from '../assets/games/wingo.jpg';
import aviatorArt from '../assets/games/aviator.svg';
import minesArt from '../assets/games/mines.svg';
import plinkoArt from '../assets/games/plinko.jpg';
import towerArt from '../assets/games/tower.jpg';
import diceArt from '../assets/games/dice.svg';

const CATEGORIES = [
  { id: 'all', label: 'All Games' },
  { id: 'popular', label: 'Popular' },
  { id: 'crash', label: 'Crash' },
  { id: 'lottery', label: 'Win Go' },
  { id: 'mini', label: 'Mini Games' }
];

const BADGE_STYLES = {
  Hot: 'bg-rose-600/90 text-white border-rose-300/40',
  Live: 'bg-emerald-600/90 text-white border-emerald-300/40',
  Popular: 'bg-slate-900/75 text-white border-white/25',
  New: 'bg-violet-600/90 text-white border-violet-300/40',
  Classic: 'bg-amber-600/90 text-white border-amber-300/40',
  Fast: 'bg-sky-600/90 text-white border-sky-300/40'
};

export default function GamesGrid({ onSelectGame }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [suiteCategory, setSuiteCategory] = useState('all');
  const [liveTick, setLiveTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setLiveTick((v) => v + 1), 2200);
    return () => clearInterval(t);
  }, []);

  const games = [
    {
      id: 'wingo',
      name: 'Win Go',
      tag: 'Color Trading • 30s–5m',
      badge: 'Hot',
      rtp: '98.0% RTP',
      category: ['popular', 'lottery'],
      artwork: wingoArt,
      artAlt: 'WinGo color trading spheres on a velvet marble table',
      fallbackBg: 'from-[#2A0E16] to-[#121620]',
      subtitle: liveTick % 2 === 0 ? 'Round live now' : 'Color Prediction',
      eager: true
    },
    {
      id: 'aviator',
      name: 'Aviator',
      tag: 'Crash Multiplier',
      badge: 'Live',
      rtp: '97.0% RTP',
      category: ['popular', 'crash'],
      artwork: aviatorArt,
      artAlt: 'Crimson aircraft ascending through a glowing twilight sky',
      fallbackBg: 'from-[#0A0D18] to-[#2D0C1B]',
      subtitle: 'Dual Bet • Live',
      eager: true
    },
    {
      id: 'mines',
      name: 'Mines',
      tag: '4×4 Diamond Grid',
      badge: 'Popular',
      rtp: '98.0% RTP',
      category: ['popular', 'mini'],
      artwork: minesArt,
      artAlt: 'Isometric vault tiles revealing glowing emerald diamonds and a mine orb',
      fallbackBg: 'from-[#0F3D37] to-[#050C12]',
      subtitle: 'Instant cashout',
      eager: false
    },
    {
      id: 'plinko',
      name: 'Plinko',
      tag: 'Up to 100× Drop',
      badge: 'New',
      rtp: '97.0% RTP',
      category: ['popular', 'mini'],
      artwork: plinkoArt,
      artAlt: 'Illuminated Plinko pegboard with cascading gold and coral balls',
      fallbackBg: 'from-[#32124D] to-[#160A28]',
      subtitle: 'Low • Med • High',
      eager: false
    },
    {
      id: 'tower',
      name: 'Neon Tower',
      tag: '9-Tier Risk Ladder',
      badge: 'Classic',
      rtp: '97.5% RTP',
      category: ['mini'],
      artwork: towerArt,
      artAlt: 'Ascending glass and brass risk ladder rising through warm golden clouds',
      fallbackBg: 'from-[#7C2D12] to-[#1E140B]',
      subtitle: 'Up to 500×',
      eager: false
    },
    {
      id: 'dice',
      name: 'Quantum Dice',
      tag: '100-Point Odds',
      badge: 'Fast',
      rtp: '98.5% RTP',
      category: ['mini'],
      artwork: diceArt,
      artAlt: 'Two glossy crystalline sapphire dice tumbling above a reflective table',
      fallbackBg: 'from-[#0C4A6E] to-[#082032]',
      subtitle: 'Roll Over / Under',
      eager: false
    }
  ];

  const filteredGames = selectedCategory === 'all'
    ? games
    : games.filter((g) => g.category.includes(selectedCategory));

  return (
    <section className="w-full max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-4 select-none">
      {/* Header */}
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-5 rounded-full bg-gradient-to-b from-[#f0ca6c] to-[#b8862d]" />
          <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
            Popular Games — Color Trading &amp; Crash
          </h2>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#121a2a] border border-slate-700/80 text-[11px] text-slate-300 shadow-sm shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <Users className="w-3 h-3 text-slate-400" />
          <span className="tabular-nums font-bold text-white">16,080</span>
        </div>
      </div>
      <p className="text-xs text-slate-400 mb-2.5 leading-relaxed">
        Play live WinGo colour prediction, Aviator crash, Mines, Neon Tower, Plinko, and Quantum Dice with UPI gaming payments.
      </p>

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
            className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all border active:scale-[0.96] ${
              selectedCategory === cat.id
                ? 'bg-gradient-to-b from-[#fae4a4] to-[#c99733] text-[#171209] border-amber-200/60 shadow-sm'
                : 'bg-[#121a2a] border-slate-700/80 text-slate-300 hover:text-white hover:border-amber-300/40'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* 2-column mobile / 3-column desktop responsive game grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
        {filteredGames.map((game) => (
          <button
            key={game.id}
            type="button"
            onClick={() => {
              sounds.playClick();
              onSelectGame(game.id);
            }}
            className="fintech-card-hover group rounded-2xl overflow-hidden text-left flex flex-col w-full bg-[#0e141f] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0ca6c]"
          >
            {/* High-Resolution Original Illustrated Thumbnail (16:10) */}
            <div className={`relative w-full aspect-[16/10] bg-gradient-to-br ${game.fallbackBg} overflow-hidden`}>
              <img
                src={game.artwork}
                alt={game.artAlt}
                width={720}
                height={450}
                loading={game.eager ? 'eager' : 'lazy'}
                decoding="async"
                className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
              />

              {/* Subtle top/bottom vignette for guaranteed pill & play contrast */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-slate-950/50 via-transparent to-slate-950/55 pointer-events-none"
              />

              {/* Top Overlay: Badge & RTP */}
              <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10">
                <span
                  className={`px-2 py-0.5 rounded-full border backdrop-blur-sm text-[10px] font-extrabold uppercase tracking-wider leading-tight whitespace-nowrap shadow-sm ${
                    BADGE_STYLES[game.badge] || 'bg-slate-900/75 text-white border-white/20'
                  }`}
                >
                  {game.badge}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-slate-950/60 backdrop-blur-sm border border-white/15 text-[10px] font-bold tabular-nums text-white leading-tight whitespace-nowrap">
                  {game.rtp}
                </span>
              </div>

              {/* Bottom-right Play Button */}
              <span
                aria-hidden="true"
                className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-emerald-400 text-[#04140e] flex items-center justify-center shadow-[0_4px_14px_rgba(16,185,129,0.45)] transition-transform duration-200 group-hover:scale-110 z-10"
              >
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              </span>
            </div>

            {/* Clean Label Footer */}
            <div className="p-2.5 sm:p-3 bg-[#0e141f] flex-1 flex flex-col justify-between">
              <div>
                <h4 className="text-[13px] sm:text-sm font-extrabold text-white truncate group-hover:text-[#f0ca6c] transition-colors">
                  {game.name}
                </h4>
                <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
                  {game.tag}
                </p>
              </div>
              <div className="flex items-center justify-between mt-1.5 text-[11px] font-bold text-emerald-400">
                <span className="truncate">{game.subtitle}</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* 10 New 3D Provably Fair Originals (Poster Parity Frame with Top 6) */}
      <div className="mt-7">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-1.5 h-5 rounded-full bg-gradient-to-b from-sky-400 to-indigo-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
              3D Provably Fair Originals
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold whitespace-nowrap shrink-0">
            <Sparkles className="w-3 h-3" />
            <span>97%+ RTP</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 no-scrollbar">
          {[
            { id: 'all', label: '3D Originals' },
            { id: 'crash', label: 'Crash' },
            { id: 'physics', label: 'Spin & Roll' },
            { id: 'grid', label: 'Grid & Climb' },
            { id: 'dice-wheel', label: 'Dice & Wheel' },
            { id: 'table-arcade', label: 'Table' }
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                sounds.playClick();
                setSuiteCategory(cat.id);
              }}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition border ${
                suiteCategory === cat.id
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#121b2a] border-slate-700/80 text-slate-300 hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Exact same tall 2-column (3-col desktop) 3D poster-card frame as Top 6 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
          {filter3DGames(suiteCategory).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                sounds.playClick();
                onSelectGame(g.id);
              }}
              className="fintech-card-hover group rounded-2xl overflow-hidden text-left flex flex-col w-full bg-[#0e141f] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 min-w-0"
            >
              {/* 16:10 3D Poster Artwork Frame */}
              <div className="relative w-full aspect-[16/10] bg-gradient-to-br from-[#121b2a] to-[#070b12] overflow-hidden">
                <OriginalsPosterArt gameId={g.id} />

                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-b from-slate-950/45 via-transparent to-slate-950/60 pointer-events-none"
                />

                {/* Top Overlay: Corner Badge & RTP Pill */}
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10">
                  <span
                    className="px-2 py-0.5 rounded-full border backdrop-blur-sm text-[10px] font-extrabold uppercase tracking-wider leading-tight whitespace-nowrap shadow-sm"
                    style={{
                      color: '#ecfdf5',
                      borderColor: `${g.accentHex}88`,
                      backgroundColor: '#070b12bf'
                    }}
                  >
                    {g.badgeText}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-slate-950/65 backdrop-blur-sm border border-white/15 text-[10px] font-bold num-slashed text-white leading-tight whitespace-nowrap">
                    {g.rtpLabel}
                  </span>
                </div>

                {/* Bottom-right Emerald Play Button */}
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-emerald-400 text-[#04140e] flex items-center justify-center shadow-[0_4px_14px_rgba(16,185,129,0.45)] transition-transform duration-200 group-hover:scale-110 z-10"
                >
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </span>
              </div>

              {/* Clean Footer matching Top 6 */}
              <div className="p-2.5 sm:p-3 bg-[#0e141f] flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="text-[13px] sm:text-sm font-extrabold text-white truncate group-hover:text-sky-300 transition-colors">
                    {g.name}
                  </h4>
                  <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
                    {g.tagline}
                  </p>
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] font-bold text-emerald-400">
                  <span className="num-slashed truncate">{g.maxMultiplierLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
