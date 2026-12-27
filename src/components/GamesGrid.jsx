import React, { useState, useEffect } from 'react';
import { ChevronRight, Flame, Sparkles, TrendingUp, Zap, Shield, Bomb, Play, Users } from 'lucide-react';
import { sounds } from '../services/audio';
import { getLiveAviatorState, getLiveWinGoState, getAviatorHistory, getWinGoHistory } from '../services/globalGameEngine';

export default function GamesGrid({ onSelectGame }) {
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Live continuous game engine states (synchronized with all players worldwide)
  const [aviatorLive, setAviatorLive] = useState(() => getLiveAviatorState());
  const [wingoLive, setWingoLive] = useState(() => getLiveWinGoState());
  const [aviatorRecent, setAviatorRecent] = useState(() => getAviatorHistory(3));
  const [wingoRecent, setWingoRecent] = useState(() => getWinGoHistory(3));

  useEffect(() => {
    const interval = setInterval(() => {
      setAviatorLive(getLiveAviatorState());
      setWingoLive(getLiveWinGoState());
      setAviatorRecent(getAviatorHistory(3));
      setWingoRecent(getWinGoHistory(3));
    }, 500);
    return () => clearInterval(interval);
  }, []);

  const CATEGORIES = [
    { id: 'all', label: 'All Games (6)' },
    { id: 'originals', label: '🔥 Originals' },
    { id: 'crash', label: '⚡ Crash' },
    { id: 'numbers', label: '🎲 Numbers' },
  ];

  const GAMES = [
    {
      id: 'aviator',
      category: 'crash',
      name: 'AVIATOR',
      tag: 'MULTIPLIER CRASH',
      badge: 'HOT 🔥',
      rtp: '97% RTP',
      accentColor: '#f43f5e',
      gradient: 'from-[#1e1018] via-[#15101a] to-[#0c121d]',
      border: 'hover:border-rose-500/60 border-rose-900/30',
      activePlayers: '4,120',
      liveBadge: (
        <div className="mt-2.5 flex items-center space-x-1.5 bg-black/50 px-2.5 py-1 rounded-xl border border-rose-500/30 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
          <span className="text-[10px] font-mono font-bold text-slate-400">FLIGHT:</span>
          <span className={`text-xs font-mono font-black ${
            aviatorLive.gameState === 'CRASHED' ? 'text-rose-400' :
            aviatorLive.gameState === 'WAITING' ? 'text-cyan-400' : 'text-emerald-400'
          }`}>
            {aviatorLive.gameState === 'WAITING' ? `Starts ${aviatorLive.countdown}s` :
             aviatorLive.gameState === 'FLYING' ? `${aviatorLive.multiplier.toFixed(2)}x` :
             `Crashed ${aviatorLive.crashPoint.toFixed(2)}x`}
          </span>
          <div className="flex space-x-1 pl-1.5 border-l border-slate-700/60">
            {aviatorRecent.map((c, i) => (
              <span key={i} className="text-[9px] font-mono text-slate-400 font-bold">{c}x</span>
            ))}
          </div>
        </div>
      ),
      previewSvg: (
        <div className="relative">
          <div className="absolute -inset-2 bg-rose-500/10 rounded-full blur-xl pointer-events-none" />
          <svg className="w-16 h-16 sm:w-18 sm:h-18 opacity-90 group-hover:scale-110 group-hover:translate-x-1 group-hover:-translate-y-1 transition duration-300 drop-shadow-[0_0_12px_rgba(244,63,94,0.4)]" viewBox="0 0 64 64" fill="none">
            <path d="M12 50 L28 42 L48 20 C52 16 58 18 56 24 L50 36 L40 40 L34 54 L26 50 L30 42 Z" fill="#f43f5e"/>
            <path d="M4 56 Q20 54 36 44" stroke="#fb7185" strokeWidth="2.5" strokeDasharray="3 3"/>
          </svg>
        </div>
      )
    },
    {
      id: 'wingo',
      category: 'numbers',
      name: 'WIN GO',
      tag: '60S COLOR & NUMBERS',
      badge: 'TOP CHOICE',
      rtp: '10X Payout',
      accentColor: '#a855f7',
      gradient: 'from-[#1a102a] via-[#130f24] to-[#0c121d]',
      border: 'hover:border-purple-500/60 border-purple-900/30',
      activePlayers: '3,840',
      liveBadge: (
        <div className="mt-2.5 flex items-center space-x-1.5 bg-black/50 px-2.5 py-1 rounded-xl border border-purple-500/30 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping" />
          <span className="text-[10px] font-mono font-bold text-slate-400">TIMER:</span>
          <span className={`text-xs font-mono font-black ${wingoLive.isLocked ? 'text-rose-400' : 'text-purple-300'}`}>
            00:{wingoLive.secondsLeft < 10 ? `0${wingoLive.secondsLeft}` : wingoLive.secondsLeft}
          </span>
          <div className="flex space-x-1 pl-1.5 border-l border-slate-700/60">
            {wingoRecent.map((h, i) => (
              <span key={i} className={`text-[9px] font-mono font-black px-1.5 py-0.2 rounded ${
                h.color === 'RED' ? 'text-rose-300 bg-rose-950/70 border border-rose-500/30' : 'text-emerald-300 bg-emerald-950/70 border border-emerald-500/30'
              }`}>{h.num}</span>
            ))}
          </div>
        </div>
      ),
      previewSvg: (
        <div className="flex items-center -space-x-2 group-hover:scale-110 transition duration-300 drop-shadow-lg">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center text-xs font-black text-white shadow-lg border border-purple-400/40">7</div>
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-xs font-black text-white shadow-lg border border-emerald-400/40">3</div>
          <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-red-500 to-rose-400 flex items-center justify-center text-[10px] font-black text-white shadow-lg border border-rose-400/40">8</div>
        </div>
      )
    },
    {
      id: 'mines',
      category: 'originals',
      name: 'MINES',
      tag: '4x4 PROVABLY FAIR GEMS',
      badge: '99% RTP',
      rtp: '10,000x Max',
      accentColor: '#10b981',
      gradient: 'from-[#0d2218] via-[#0d1b1c] to-[#0a141f]',
      border: 'hover:border-emerald-500/60 border-emerald-900/30',
      activePlayers: '2,930',
      liveBadge: (
        <div className="mt-2.5 flex items-center space-x-1.5 bg-black/50 px-2.5 py-1 rounded-xl border border-emerald-500/30 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[10px] font-mono font-bold text-slate-400">FAIR:</span>
          <span className="text-xs font-mono font-black text-emerald-400">
            SHA-256 Verified
          </span>
        </div>
      ),
      previewSvg: (
        <div className="flex items-center space-x-2 group-hover:scale-110 transition duration-300">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-lg">
            <Bomb className="w-6 h-6 animate-pulse" />
          </div>
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center text-emerald-400 text-sm font-black shadow-lg">
            💎
          </div>
        </div>
      )
    },
    {
      id: 'plinko',
      category: 'originals',
      name: 'CIRCUIT PLINKO',
      tag: 'PHYSICS PEG BOARD',
      badge: '100X MULTIPLIER',
      rtp: '99% RTP',
      accentColor: '#06b6d4',
      gradient: 'from-[#0b1b26] via-[#0b1622] to-[#09101b]',
      border: 'hover:border-cyan-500/60 border-cyan-900/30',
      activePlayers: '1,860',
      liveBadge: (
        <div className="mt-2.5 flex items-center space-x-1.5 bg-black/50 px-2.5 py-1 rounded-xl border border-cyan-500/30 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-[10px] font-mono font-bold text-slate-400">DROPS:</span>
          <span className="text-xs font-mono font-black text-cyan-300">
            Continuous
          </span>
        </div>
      ),
      previewSvg: (
        <div className="w-14 h-12 flex flex-col justify-between items-center group-hover:scale-110 transition duration-300">
          <div className="w-3.5 h-3.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#00e5ff] animate-bounce" />
          <div className="flex space-x-1.5 opacity-60">
            <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          </div>
          <div className="flex space-x-1.5 text-[9px] font-mono text-cyan-300 font-bold">
            <span>0.2x</span>
            <span className="text-amber-400 font-black">100x</span>
          </div>
        </div>
      )
    },
    {
      id: 'tower',
      category: 'originals',
      name: 'NEON TOWER',
      tag: '9-ROW RISK CLIMBER',
      badge: 'HIGH STAKES',
      rtp: '100x Max',
      accentColor: '#10b981',
      gradient: 'from-[#0d2218] via-[#0b1a1c] to-[#09101b]',
      border: 'hover:border-teal-500/60 border-teal-900/30',
      activePlayers: '1,240',
      liveBadge: (
        <div className="mt-2.5 flex items-center space-x-1.5 bg-black/50 px-2.5 py-1 rounded-xl border border-emerald-500/30 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[10px] font-mono font-bold text-slate-400">LEVELS:</span>
          <span className="text-xs font-mono font-black text-emerald-300">
            9 Difficulty Steps
          </span>
        </div>
      ),
      previewSvg: (
        <div className="flex flex-col space-y-1 group-hover:scale-110 transition duration-300">
          <div className="w-12 h-2.5 rounded-md bg-emerald-400 shadow-[0_0_8px_#10b981]" />
          <div className="w-12 h-2.5 rounded-md bg-slate-700/80" />
          <div className="w-12 h-2.5 rounded-md bg-slate-700/80" />
        </div>
      )
    },
    {
      id: 'dice',
      category: 'numbers',
      name: 'QUANTUM DICE',
      tag: 'RAPID 100-PT SLIDER',
      badge: 'INSTANT WIN',
      rtp: '99% RTP',
      accentColor: '#3b82f6',
      gradient: 'from-[#101b33] via-[#0e1629] to-[#09101b]',
      border: 'hover:border-blue-500/60 border-blue-900/30',
      activePlayers: '2,110',
      liveBadge: (
        <div className="mt-2.5 flex items-center space-x-1.5 bg-black/50 px-2.5 py-1 rounded-xl border border-blue-500/30 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
          <span className="text-[10px] font-mono font-bold text-slate-400">SPEED:</span>
          <span className="text-xs font-mono font-black text-blue-300">
            0.1s Result
          </span>
        </div>
      ),
      previewSvg: (
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-500 flex items-center justify-center font-mono font-black text-white text-base shadow-lg group-hover:rotate-12 transition duration-300 border border-blue-400/40">
          88.4
        </div>
      )
    }
  ];

  const filteredGames = GAMES.filter((g) => {
    if (selectedCategory === 'all') return true;
    if (selectedCategory === 'originals') return g.category === 'originals' || g.id === 'aviator';
    return g.category === selectedCategory;
  });

  return (
    <div className="w-full max-w-5xl mx-auto px-4 mt-7 select-none">
      {/* Lobby Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400">
              <Flame className="w-4 h-4" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Featured Games
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Provably fair algorithms • Instant INR wallet settlement
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0d1424] border border-slate-800/90 text-xs text-slate-300 self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span className="tabular-nums-mono font-semibold text-white">16,080</span>
          <span className="text-[11px] text-slate-400">online</span>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-3 no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              sounds.playClick();
              setSelectedCategory(cat.id);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-150 border ${
              selectedCategory === cat.id
                ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white border-blue-400/30 shadow-glow-blue'
                : 'bg-[#0d1424] border-slate-800/90 text-slate-400 hover:text-white hover:border-slate-700'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* 2x3 Game Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {filteredGames.map((game) => (
          <button
            key={game.id}
            type="button"
            onClick={() => {
              sounds.playClick();
              onSelectGame(game.id);
            }}
            className="fintech-card-hover group relative overflow-hidden rounded-3xl p-5 flex items-center justify-between text-left w-full cursor-pointer active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
          >
            <div
              className="absolute -right-12 -top-12 w-40 h-40 rounded-full opacity-[0.12] blur-3xl pointer-events-none transition-opacity duration-300 group-hover:opacity-[0.22]"
              style={{ background: game.accentColor }}
            />

            <div className="relative z-10 flex-1 pr-3 min-w-0">
              <div className="flex items-center flex-wrap gap-2 mb-1.5">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-800/90 border border-slate-700/70 text-slate-200 tracking-wider uppercase">
                  {game.badge}
                </span>
                <span className="text-[11px] font-semibold tabular-nums-mono text-emerald-400">
                  {game.rtp}
                </span>
              </div>

              <h4 className="text-lg sm:text-xl font-extrabold text-white tracking-tight group-hover:text-blue-300 transition-colors truncate">
                {game.name}
              </h4>
              <p className="text-[11px] text-slate-400 font-medium tracking-wide uppercase mt-0.5 truncate">
                {game.tag}
              </p>

              {game.liveBadge}

              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 mt-3.5 group-hover:text-blue-300">
                <div className="w-5 h-5 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-105 transition">
                  <Play className="w-2.5 h-2.5 fill-current" />
                </div>
                <span>Play Now</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>

            <div className="relative z-10 shrink-0 pl-2">
              {game.previewSvg}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
