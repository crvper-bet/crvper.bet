import React, { useState, useEffect } from 'react';
import { Trophy, TrendingUp } from 'lucide-react';

const TOP_PLAYERS = [
  { rank: 1, name: 'VIP Player 01', phone: '+91 98****3210', won: '₹84,250', game: 'Aviator (18.4x)', badge: 'from-amber-400/90 to-amber-500/80 text-slate-950' },
  { rank: 2, name: 'VIP Player 02', phone: '+91 91****8842', won: '₹52,900', game: 'Win Go (Violet 4.5x)', badge: 'from-slate-300 to-slate-400 text-slate-950' },
  { rank: 3, name: 'Player 03', phone: '+91 87****1109', won: '₹37,400', game: 'Mines (14 Gems)', badge: 'from-orange-500/85 to-amber-700/90 text-white' },
  { rank: 4, name: 'Player 04', phone: '+91 79****4421', won: '₹22,150', game: 'Circuit Plinko (100x)', badge: 'from-blue-500/25 to-violet-500/25 text-blue-200 border border-blue-500/30' }
];

export default function Leaderboard() {
  const [liveWin, setLiveWin] = useState({
    user: 'Player 88',
    amount: '₹3,200',
    game: 'Aviator (3.2x)'
  });

  useEffect(() => {
    const games = ['Aviator (2.8x)', 'Win Go (Green 2x)', 'Mines (6.4x)', 'Quantum Dice (92.4)', 'Circuit Plinko (26x)'];
    const interval = setInterval(() => {
      const randomUser = `Player ${Math.floor(10 + Math.random() * 89)}`;
      const randomAmt = `₹${(Math.floor(20 + Math.random() * 80) * 50).toLocaleString('en-IN')}`;
      const randomGame = games[Math.floor(Math.random() * games.length)];
      setLiveWin({ user: randomUser, amount: randomAmt, game: randomGame });
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 mt-6 select-none">
      {/* Live Payout Strip */}
      <div className="mb-4 fintech-card rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] shrink-0">Recent Win</span>
          <span className="text-white font-semibold truncate">{liveWin.user}</span>
          <span className="text-emerald-400 tabular-nums-mono font-bold">+{liveWin.amount}</span>
        </div>
        <span className="text-blue-300 text-[11px] font-medium bg-blue-500/10 border border-blue-500/20 px-2.5 py-0.5 rounded-full shrink-0 hidden xs:inline-block">
          {liveWin.game}
        </span>
      </div>

      {/* Leaderboard Card */}
      <div className="fintech-card rounded-3xl p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-400">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Top Winners Today
              </h4>
              <p className="text-[11px] text-slate-400">Verified high-multiplier settlements</p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1.5 bg-slate-800/60 px-2.5 py-1 rounded-full border border-slate-700/60">
            <TrendingUp className="w-3 h-3 text-emerald-400" />
            <span>Live</span>
          </span>
        </div>

        <div className="space-y-2">
          {TOP_PLAYERS.map((player) => (
            <div
              key={player.rank}
              className="flex items-center justify-between p-3 rounded-2xl fintech-subcard hover:border-slate-700/80 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-8 h-8 rounded-xl bg-gradient-to-br ${player.badge} flex items-center justify-center text-xs font-bold shrink-0`}>
                  {player.rank}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
                    <span>{player.name}</span>
                    <span className="text-[10px] text-slate-500 tabular-nums-mono hidden xs:inline">{player.phone}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 block truncate">{player.game}</span>
                </div>
              </div>

              <div className="text-right shrink-0 pl-2">
                <span className="text-sm tabular-nums-mono font-bold text-emerald-400 block">
                  {player.won}
                </span>
                <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Settled</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
