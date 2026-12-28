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
  const [displayNumber, setDisplayNumber] = useState('50.00');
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
    sounds.playClick();
    // Real-time deduction
    modifyBalance(-wager, 'Quantum Dice Bet');

    // 0.3s Digital number scramble
    let count = 0;
    const interval = setInterval(() => {
      setDisplayNumber((Math.random() * 100).toFixed(2));
      count++;
      if (count > 7) {
        clearInterval(interval);
        finalizeRoll(rollSnapshot);
      }
    }, 40);
  };

  const finalizeRoll = ({ wager, rollType: snapRollType, target: snapTarget, multiplier: snapMult }) => {
    const finalNum = Number((Math.random() * 100).toFixed(2));
    setDisplayNumber(finalNum.toFixed(2));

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
    <div className="coral-page min-h-[100dvh] bg-[#FFF5F5] p-3 sm:p-4 pb-10 selection:bg-rose-200 selection:text-rose-950">
      <div className="max-w-lg mx-auto space-y-3 sm:space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between fintech-card rounded-2xl p-3">
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onBack();
              }}
              aria-label="Back to Games"
              className="p-2 rounded-xl bg-[#0b1220] border border-slate-800 hover:border-slate-700 text-slate-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-black text-white flex items-center space-x-2">
                <span>QUANTUM DICE</span>
                <span className="text-[11px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                  100-Point
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">Zero-latency rapid odds betting</p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] text-slate-400 block font-bold uppercase">Balance</span>
            <span className="text-xs sm:text-sm font-black tabular-nums-mono text-emerald-400">
              ₹{user ? Number(user.walletBalance).toFixed(2) : '0.00'}
            </span>
          </div>
        </div>

        {/* History Strip */}
        <div className="fintech-card rounded-2xl px-3 py-2 flex items-center space-x-2 overflow-x-auto select-none no-scrollbar">
          <div className="flex items-center space-x-2">
            {history.map((h, i) => (
              <span
                key={i}
                className={`px-2.5 py-0.5 rounded-lg text-xs tabular-nums-mono font-black shrink-0 ${
                  h.won
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-950 text-rose-400 border border-rose-500/30'
                }`}
              >
                {h.num.toFixed(2)}
              </span>
            ))}
          </div>
        </div>

        {/* The Massive Digital Target Number Display */}
        <div className={`fintech-card rounded-3xl p-5 sm:p-6 text-center relative overflow-hidden transition-all duration-300 ${
          lastOutcome?.won ? 'border-emerald-500/70 shadow-emerald-500/20' :
          lastOutcome?.won === false ? 'border-rose-500/60 shadow-rose-500/20' : ''
        }`}>
          {/* Neon background ambient glow */}
          <div className={`absolute inset-0 opacity-15 pointer-events-none transition-all duration-500 ${
            lastOutcome?.won ? 'bg-gradient-to-b from-emerald-500 via-transparent to-emerald-950' :
            lastOutcome?.won === false ? 'bg-gradient-to-b from-rose-600 via-transparent to-red-950' :
            rolling ? 'bg-gradient-to-b from-emerald-500 via-teal-500/10 to-transparent animate-pulse' : 'bg-transparent'
          }`} />

          {/* Cyber scanline sweep when rolling */}
          {rolling && (
            <div className="absolute inset-0 animate-shimmer pointer-events-none opacity-40" />
          )}

          <div className="relative z-10">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-1">
              {rolling ? '🎲 Rolling Quantum Dice...' : 'Roll Outcome'}
            </span>
            <div className={`text-6xl sm:text-7xl font-black tabular-nums-mono tracking-tight transition duration-200 ${
              rolling ? 'text-emerald-300 animate-pulse scale-105' :
              lastOutcome?.won ? 'text-emerald-400 drop-shadow-[0_0_30px_rgba(16,185,129,0.8)] animate-win-celebrate' :
              lastOutcome?.won === false ? 'text-rose-500 drop-shadow-[0_0_25px_rgba(239,68,68,0.7)] animate-bomb-shake' : 'text-white'
            }`}>
              {displayNumber}
            </div>

            {/* Win/Loss Target Comparison pill overlay */}
            {lastOutcome && !rolling && (
              <div className="mt-2.5 flex justify-center">
                {lastOutcome.won ? (
                  <span className="px-3.5 py-1 rounded-full text-xs font-black tabular-nums-mono bg-emerald-950/90 border border-emerald-400 text-emerald-300 animate-pop-in shadow-lg shadow-emerald-500/30 flex items-center space-x-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>HIT ({lastOutcome.number.toFixed(2)} {(lastOutcome.rollType || rollType) === 'over' ? '>' : '<'} {(lastOutcome.target ?? target).toFixed(2)}) • WON ₹{Number(lastOutcome.payout).toFixed(2)} ({lastOutcome.multiplier ?? multiplier}x)!</span>
                  </span>
                ) : (
                  <span className="px-3.5 py-1 rounded-full text-xs font-black tabular-nums-mono bg-rose-950/90 border border-rose-500 text-rose-300 animate-bomb-shake flex items-center space-x-1.5">
                    <XCircle className="w-3.5 h-3.5 text-rose-400" />
                    <span>MISSED ({lastOutcome.number.toFixed(2)} not {(lastOutcome.rollType || rollType) === 'over' ? '>' : '<'} {(lastOutcome.target ?? target).toFixed(2)})</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Interactive Probability Slider */}
          <div className="mt-5 px-1 relative z-10">
            <div className="relative mb-2">
              <input
                type="range"
                aria-label="Target probability threshold"
                min="2.0"
                max="98.0"
                step="1"
                disabled={rolling}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                className="w-full h-3 bg-gradient-to-r from-rose-500 via-amber-500 to-emerald-500 rounded-lg appearance-none cursor-pointer accent-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              />
            </div>
            <div className="flex justify-between text-xs tabular-nums-mono font-bold text-slate-400">
              <span className="text-rose-400">0.00</span>
              <span className="text-emerald-400 px-2.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/30 font-black">
                Target: {target.toFixed(2)} ({rollType.toUpperCase()})
              </span>
              <span className="text-emerald-400">100.00</span>
            </div>
          </div>
        </div>

        {/* Dynamic Odds Calculator Bar */}
        <div className="grid grid-cols-3 gap-2 fintech-card rounded-2xl p-3 text-center">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase block">Multiplier</span>
            <span className="text-base sm:text-lg font-black tabular-nums-mono text-emerald-400">{multiplier}x</span>
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase block">Win Chance</span>
            <span className="text-base sm:text-lg font-black tabular-nums-mono text-teal-400">{winChance.toFixed(1)}%</span>
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase block">Profit on Win</span>
            <span className="text-base sm:text-lg font-black tabular-nums-mono text-amber-400">₹{potentialProfit.toFixed(2)}</span>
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
              className={`py-2.5 rounded-xl text-xs font-black uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                rollType === 'over'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'bg-[#0b1220] border border-slate-800 text-slate-400 hover:text-white'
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
              className={`py-2.5 rounded-xl text-xs font-black uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                rollType === 'under'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'bg-[#0b1220] border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              Roll Under ({target.toFixed(0)})
            </button>
          </div>

          {/* Bet Input */}
          <div>
            <label htmlFor="dice-bet-input" className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Bet Amount (₹)
            </label>
            <div className="flex items-center bg-[#0b1220] border border-slate-700/80 rounded-2xl overflow-hidden focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20">
              <span className="pl-3.5 pr-2 font-black text-emerald-400 tabular-nums-mono">₹</span>
              <input
                id="dice-bet-input"
                type="number"
                min="10"
                disabled={rolling}
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                className="w-full bg-transparent py-2.5 pr-2 text-base font-black text-white tabular-nums-mono focus:outline-none"
              />
              <div className="flex items-center space-x-1 pr-2">
                <button
                  type="button"
                  disabled={rolling}
                  onClick={handleHalf}
                  aria-label="Halve bet amount"
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                >
                  ½
                </button>
                <button
                  type="button"
                  disabled={rolling}
                  onClick={handleDouble}
                  aria-label="Double bet amount"
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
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
