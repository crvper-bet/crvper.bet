import React, { useState, useEffect } from 'react';
import { Trophy, TrendingUp } from 'lucide-react';

const TOP_PLAYERS = [
  { rank: 1, name: 'VIP Player 01', phone: '+91 98****3210', won: '₹84,250', game: 'Aviator (18.4x)', badge: 'bg-amber-400 text-amber-950' },
  { rank: 2, name: 'VIP Player 02', phone: '+91 91****8842', won: '₹52,900', game: 'Win Go (Violet 4.5x)', badge: 'bg-slate-200 text-slate-800' },
  { rank: 3, name: 'Player 03', phone: '+91 87****1109', won: '₹37,400', game: 'Mines (14 Gems)', badge: 'bg-orange-200 text-orange-900' },
  { rank: 4, name: 'Player 04', phone: '+91 79****4421', won: '₹22,150', game: 'Plinko (100x)', badge: 'bg-rose-100 text-rose-700' }
];

export default function Leaderboard() {
  const [liveWin, setLiveWin] = useState({
    user: 'Player 88',
    amount: '₹3,200',
    game: 'Aviator (3.2x)'
  });

  useEffect(() => {
    const games = [
      'Aviator (2.8x)',
      'Win Go (Green 2x)',
      'Mines (6.4x)',
      'Quantum Dice (92.4)',
      'Plinko (26x)',
      'Temple Gems 3X (10x)'
    ];
    const interval = setInterval(() => {
      const randomUser = `Player ${Math.floor(10 + Math.random() * 89)}`;
      const randomAmt = `₹${(Math.floor(20 + Math.random() * 80) * 50).toLocaleString('en-IN')}`;
      const randomGame = games[Math.floor(Math.random() * games.length)];
      setLiveWin({ user: randomUser, amount: randomAmt, game: randomGame });
    }, 4500);

    const onTempleWin = (e) => {
      const d = e?.detail;
      if (d?.amount) {
        setLiveWin({
          user: d.user || 'You',
          amount: d.amount,
          game: d.game || 'Temple Gems 3X'
        });
      }
    };
    window.addEventListener('crvper_temple_gems_win', onTempleWin);

    return () => {
      clearInterval(interval);
      window.removeEventListener('crvper_temple_gems_win', onTempleWin);
    };
  }, []);

  return (
    <div className="w-full max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-5 mb-2 select-none">
      {/* Live Payout Ticker */}
      <div className="mb-3 fintech-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
          <span className="text-[#f0ca6c] font-bold uppercase tracking-wider text-[10px] shrink-0">Win</span>
          <span className="text-slate-100 font-semibold truncate">{liveWin.user}</span>
          <span className="text-emerald-400 tabular-nums font-extrabold shrink-0">+{liveWin.amount}</span>
        </div>
        <span className="text-amber-200 text-[11px] font-semibold bg-amber-300/10 border border-amber-300/30 px-2 py-0.5 rounded-full shrink-0 hidden xs:inline-block">
          {liveWin.game}
        </span>
      </div>

      {/* Leaderboard Card */}
      <div className="fintech-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-300/15 border border-amber-300/35 flex items-center justify-center text-[#f0ca6c]">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Winning Information
              </h4>
              <p className="text-[11px] text-slate-400">Top settled multipliers today</p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1 bg-emerald-500/15 px-2.5 py-1 rounded-full border border-emerald-400/35 whitespace-nowrap shrink-0">
            <TrendingUp className="w-3 h-3" />
            <span>Live</span>
          </span>
        </div>

        <div className="space-y-2">
          {TOP_PLAYERS.map((player) => (
            <div
              key={player.rank}
              className="flex items-center justify-between p-2.5 rounded-xl fintech-subcard"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-7 h-7 rounded-lg ${player.badge} flex items-center justify-center text-xs font-extrabold shrink-0 tabular-nums`}>
                  {player.rank}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                    <span>{player.name}</span>
                    <span className="text-[10px] text-slate-400 tabular-nums hidden xs:inline">{player.phone}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 block truncate">{player.game}</span>
                </div>
              </div>

              <div className="text-right shrink-0 pl-2">
                <span className="text-sm tabular-nums font-extrabold text-emerald-400 block">
                  {player.won}
                </span>
                <span className="text-[10px] text-slate-400 font-semibold uppercase">Settled</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
