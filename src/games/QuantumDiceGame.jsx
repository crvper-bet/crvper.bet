import React, { useState, useEffect } from 'react';
import { ArrowLeft, Dices, RotateCcw, TrendingUp, Sparkles, CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { showToast } from '../components/ui/DesignSystem';

export default function QuantumDiceGame({ onBack }) {
  const { user, modifyBalance } = useAuth();

  const [target, setTarget] = useState(50.0);
  const [rollType, setRollType] = useState('over'); // 'over' | 'under'
  const [betAmount, setBetAmount] = useState('50');
  const [rolling, setRolling] = useState(false);
  const [rollEpoch, setRollEpoch] = useState(0);
  const [displayNumber, setDisplayNumber] = useState('50.00');
  const [markerPos, setMarkerPos] = useState(50.0);
  const [lastOutcome, setLastOutcome] = useState(null); // { number, won, payout }
  const [history, setHistory] = useState([
    { num: 68.20, won: true },
    { num: 24.15, won: false },
    { num: 88.42, won: true },
    { num: 12.05, won: false },
    { num: 55.30, won: true }
  ]);

  // Math Calculations (with 1.5% house edge)
  const winChance = rollType === 'over' ? 100 - target : target;
  const multiplier = Number((98.5 / Math.max(0.01, winChance)).toFixed(2));
  const potentialProfit = Number((Number(betAmount) * (multiplier - 1)).toFixed(2));

  // Spacebar Hotkey
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === 'Space' && !rolling && e.target.tagName !== 'INPUT') {
        e.preventDefault();
        handleRoll();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rolling, betAmount, target, rollType, user]);

  const handleRoll = () => {
    if (rolling) return;
    const wager = Number(betAmount);
    if (!user || user.walletBalance < wager) {
      showToast('Insufficient wallet balance to place this bet!', 'error');
      return;
    }
    if (isNaN(wager) || wager < 10) {
      showToast('Minimum bet is ₹10.', 'error');
      return;
    }

    const rollSnapshot = {
      wager,
      rollType,
      target,
      multiplier
    };

    setRolling(true);
    setRollEpoch((e) => e + 1);
    sounds.playClick();
    // Real-time deduction
    modifyBalance(-wager, 'Quantum Dice Bet');

    // 0.62s 3D Dice drop & tumble animation with live sliding marker
    let count = 0;
    const interval = setInterval(() => {
      const n = Math.random() * 100;
      setDisplayNumber(n.toFixed(2));
      setMarkerPos(n);
      count++;
      if (count >= 10) {
        clearInterval(interval);
        finalizeRoll(rollSnapshot);
      }
    }, 58);
  };

  const finalizeRoll = ({ wager, rollType: snapRollType, target: snapTarget, multiplier: snapMult }) => {
    const finalNum = Number((Math.random() * 100).toFixed(2));
    setDisplayNumber(finalNum.toFixed(2));
    setMarkerPos(finalNum);

    const won = snapRollType === 'over' ? finalNum > snapTarget : finalNum < snapTarget;

    if (won) {
      const payout = Number((wager * snapMult).toFixed(2));
      sounds.playWin();
      // Real-time credit
      modifyBalance(payout, `Quantum Dice Win (${snapMult}x)`);
      setLastOutcome({ number: finalNum, won: true, payout, rollType: snapRollType, target: snapTarget, multiplier: snapMult });
      setHistory((prev) => [{ num: finalNum, won: true }, ...prev.slice(0, 9)]);
    } else {
      sounds.playLoss();
      setLastOutcome({ number: finalNum, won: false, payout: 0, rollType: snapRollType, target: snapTarget, multiplier: snapMult });
      setHistory((prev) => [{ num: finalNum, won: false }, ...prev.slice(0, 9)]);
    }

    setRolling(false);
  };

  const handleHalf = () => setBetAmount((p) => String(Math.max(10, Math.floor(Number(p) / 2))));
  const handleDouble = () => setBetAmount((p) => String(Math.min(user ? user.walletBalance : 10000, Number(p) * 2)));

  return (
    <div className="theme-dark min-h-[100dvh] bg-[#060b14] text-slate-100 p-3 sm:p-4 pb-10 selection:bg-emerald-500/30 selection:text-emerald-100">
      <div className="max-w-lg mx-auto space-y-3 sm:space-y-4">
        {/* Header with Prominent Wallet Balance */}
        <div className="flex items-center justify-between gap-2 fintech-card rounded-2xl p-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onBack();
              }}
              aria-label="Back to Games"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#0b1220] border border-slate-700 hover:border-slate-500 text-slate-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-black text-white flex items-center gap-1.5">
                <span className="truncate">QUANTUM DICE</span>
                <span className="hidden sm:inline-flex text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-400/40 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                  0–100
                </span>
              </h1>
              <p className="text-[11px] text-slate-300 truncate">3D drop &amp; precision odds</p>
            </div>
          </div>

          <div className="bg-[#081512] border border-emerald-500/50 rounded-xl px-3 py-1.5 text-right shrink-0">
            <span className="text-[10px] text-emerald-300/90 block font-bold uppercase leading-tight">Wallet</span>
            <span className="text-sm sm:text-base font-black tabular-nums text-emerald-400 leading-tight block">
              ₹{user ? Number(user.walletBalance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
            </span>
          </div>
        </div>

        {/* History Strip */}
        <div className="fintech-card rounded-2xl px-3 py-2 flex items-center gap-2 overflow-x-auto select-none no-scrollbar">
          {history.map((h, i) => (
            <span
              key={i}
              className={`px-2.5 py-1 rounded-lg text-xs tabular-nums font-black shrink-0 ${
                h.won
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-400/50'
                  : 'bg-rose-950 text-rose-300 border border-rose-400/50'
              }`}
            >
              {h.num.toFixed(2)}
            </span>
          ))}
        </div>

        {/* The 3D Animated Dice Drop & Outcome Stage */}
        <div className={`fintech-card rounded-3xl p-5 sm:p-6 text-center relative overflow-hidden transition-all duration-300 ${
          lastOutcome?.won ? 'border-emerald-400/80 shadow-emerald-500/20' :
          lastOutcome?.won === false ? 'border-rose-500/70 shadow-rose-500/20' : ''
        }`}>
          <div className={`absolute inset-0 opacity-20 pointer-events-none transition-all duration-500 ${
            lastOutcome?.won ? 'bg-gradient-to-b from-emerald-500 via-transparent to-emerald-950' :
            lastOutcome?.won === false ? 'bg-gradient-to-b from-rose-600 via-transparent to-red-950' :
            rolling ? 'bg-gradient-to-b from-emerald-400 via-teal-500/15 to-transparent' : 'bg-transparent'
          }`} />

          <div className="relative z-10 flex flex-col items-center">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-widest block mb-2.5">
              {rolling ? 'Rolling 3D Dice…' : 'Roll Outcome'}
            </span>

            {/* 3D Animated Die Drop Cube */}
            <div
              key={rollEpoch}
              className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-3 border-2 shadow-xl ${
                rolling
                  ? 'animate-dice-3d bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-700 border-emerald-200 text-slate-950 shadow-emerald-500/40'
                  : lastOutcome?.won
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-800 border-emerald-300 text-white shadow-emerald-500/40'
                  : lastOutcome?.won === false
                  ? 'bg-gradient-to-br from-rose-600 to-red-900 border-rose-300 text-white shadow-rose-500/35'
                  : 'bg-gradient-to-br from-slate-700 to-slate-900 border-slate-400/70 text-emerald-300'
              }`}
            >
              <Dices className="w-8 h-8" />
            </div>

            <div className={`text-5xl sm:text-6xl font-black tabular-nums tracking-tight transition duration-200 ${
              rolling ? 'text-emerald-300' :
              lastOutcome?.won ? 'text-emerald-400 drop-shadow-[0_0_24px_rgba(16,185,129,0.7)]' :
              lastOutcome?.won === false ? 'text-rose-400 drop-shadow-[0_0_20px_rgba(244,63,94,0.6)]' : 'text-white'
            }`}>
              {displayNumber}
            </div>

            {/* Win/Loss Comparison Badge (Green for Win) */}
            {lastOutcome && !rolling && (
              <div className="mt-3 flex justify-center">
                {lastOutcome.won ? (
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-black tabular-nums bg-emerald-950 border-2 border-emerald-400 text-emerald-200 animate-pop-in shadow-lg shadow-emerald-500/30 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>WON ₹{Number(lastOutcome.payout).toFixed(2)} ({lastOutcome.multiplier ?? multiplier}×)</span>
                  </span>
                ) : (
                  <span className="px-3.5 py-1.5 rounded-full text-xs font-black tabular-nums bg-rose-950 border border-rose-400 text-rose-200 flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                    <span>Missed ({lastOutcome.number.toFixed(2)} vs {rollType === 'over' ? '>' : '<'} {(lastOutcome.target ?? target).toFixed(2)})</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Interactive Probability Track with Animated Landing Marker Pin */}
          <div className="mt-6 px-1 relative z-10">
            <div className="relative pt-7 pb-1">
              {/* Sliding & Dropping Result Marker */}
              <div
                className="pointer-events-none absolute top-0 -translate-x-1/2 flex flex-col items-center z-20"
                style={{
                  left: `${Math.max(4, Math.min(96, markerPos))}%`,
                  transition: rolling ? 'left 55ms linear' : 'left 420ms cubic-bezier(0.22, 1.15, 0.36, 1)'
                }}
              >
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums shadow-md border ${
                  lastOutcome?.won
                    ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                    : lastOutcome?.won === false
                    ? 'bg-rose-500 text-white border-rose-200'
                    : 'bg-slate-100 text-slate-900 border-white'
                }`}>
                  {Number(markerPos).toFixed(1)}
                </span>
                <span className="w-0.5 h-2.5 bg-white/80" />
              </div>

              <input
                type="range"
                aria-label="Target probability threshold"
                min="2.0"
                max="98.0"
                step="1"
                disabled={rolling}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                className="w-full h-3.5 rounded-full appearance-none cursor-pointer accent-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                style={{
                  background: rollType === 'over'
                    ? `linear-gradient(90deg, #e11d48 0%, #e11d48 ${target}%, #10b981 ${target}%, #10b981 100%)`
                    : `linear-gradient(90deg, #10b981 0%, #10b981 ${target}%, #e11d48 ${target}%, #e11d48 100%)`
                }}
              />
            </div>
            <div className="flex justify-between items-center text-xs tabular-nums font-bold text-slate-300 mt-1.5">
              <span className="text-slate-300">0</span>
              <span className="text-emerald-200 px-3 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/50 font-black">
                Target {target.toFixed(0)} ({rollType.toUpperCase()})
              </span>
              <span className="text-slate-300">100</span>
            </div>
          </div>
        </div>

        {/* Dynamic Odds Calculator Bar */}
        <div className="grid grid-cols-3 gap-2 fintech-card rounded-2xl p-3 text-center">
          <div>
            <span className="text-[10px] font-bold text-slate-300 uppercase block">Multiplier</span>
            <span className="text-base sm:text-lg font-black tabular-nums text-emerald-400">{multiplier}×</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-300 uppercase block">Win Chance</span>
            <span className="text-base sm:text-lg font-black tabular-nums text-teal-300">{winChance.toFixed(1)}%</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-300 uppercase block">Profit</span>
            <span className="text-base sm:text-lg font-black tabular-nums text-emerald-300">₹{potentialProfit.toFixed(2)}</span>
          </div>
        </div>

        {/* Controls & Roll Action */}
        <div className="fintech-card rounded-3xl p-4 sm:p-5 space-y-3.5">
          {/* Roll Over / Roll Under Switch */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setRollType('over');
              }}
              className={`min-h-[44px] py-2.5 rounded-xl text-xs font-black uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                rollType === 'over'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'bg-[#0b1220] border border-slate-600 text-slate-200 hover:text-white'
              }`}
            >
              Roll Over ({target.toFixed(0)})
            </button>
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setRollType('under');
              }}
              className={`min-h-[44px] py-2.5 rounded-xl text-xs font-black uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                rollType === 'under'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'bg-[#0b1220] border border-slate-600 text-slate-200 hover:text-white'
              }`}
            >
              Roll Under ({target.toFixed(0)})
            </button>
          </div>

          {/* Bet Input */}
          <div>
            <label htmlFor="dice-bet-input" className="text-xs font-bold text-slate-200 uppercase tracking-wider block mb-1">
              Bet Amount (₹)
            </label>
            <div className="flex items-center bg-[#0b1220] border border-slate-600 rounded-2xl overflow-hidden focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500/25">
              <span className="pl-3.5 pr-2 font-black text-emerald-400 tabular-nums">₹</span>
              <input
                id="dice-bet-input"
                type="number"
                min="10"
                disabled={rolling}
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                className="w-full min-h-[46px] bg-transparent py-2.5 pr-2 text-base font-black text-white tabular-nums focus:outline-none"
              />
              <div className="flex items-center gap-1 pr-1.5">
                <button
                  type="button"
                  disabled={rolling}
                  onClick={handleHalf}
                  aria-label="Halve bet amount"
                  className="min-w-[44px] min-h-[40px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 border border-slate-600/80 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  ½
                </button>
                <button
                  type="button"
                  disabled={rolling}
                  onClick={handleDouble}
                  aria-label="Double bet amount"
                  className="min-w-[44px] min-h-[40px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 border border-slate-600/80 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  2×
                </button>
              </div>
            </div>
          </div>

          {/* Roll Button */}
          <button
            type="button"
            onClick={handleRoll}
            disabled={rolling}
            className="btn-success w-full py-3.5 rounded-2xl text-base font-black tracking-wide flex items-center justify-center space-x-2"
          >
            <Dices className={`w-5 h-5 ${rolling ? 'animate-spin' : ''}`} />
            <span>{rolling ? 'ROLLING...' : `ROLL DICE (₹${betAmount})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
