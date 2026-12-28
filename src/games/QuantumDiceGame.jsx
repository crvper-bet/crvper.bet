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
    <div className="game-viewport-shell flex flex-col px-2.5 sm:px-4 pt-2 selection:bg-[#10B981] selection:text-black">
      <div className="max-w-lg w-full mx-auto flex-1 min-h-0 flex flex-col gap-2">
        {/* Compact Header */}
        <div className="flex items-center justify-between fintech-card rounded-2xl px-3 py-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onBack();
              }}
              aria-label="Back to Games"
              className="p-1.5 rounded-xl bg-[#121726] border border-white/10 hover:border-white/20 text-slate-300 transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5">
                <span>QUANTUM DICE</span>
                <span className="text-[10px] bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 px-1.5 py-0.5 rounded-full font-bold">
                  100-Pt
                </span>
              </h1>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] text-slate-400 block font-bold uppercase leading-none">Balance</span>
            <span className="text-xs sm:text-sm font-black tabular-nums-mono text-[#10B981]">
              ₹{user ? Number(user.walletBalance).toFixed(2) : '0.00'}
            </span>
          </div>
        </div>

        {/* Single-Row History Strip */}
        <div className="fintech-card rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto select-none no-scrollbar shrink-0">
          {history.map((h, i) => (
            <span
              key={i}
              className={`px-2 py-0.5 rounded-lg text-[11px] tabular-nums-mono font-black shrink-0 ${
                h.won
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30'
              }`}
            >
              {h.num.toFixed(2)}
            </span>
          ))}
        </div>

        {/* Target Number Display & Slider */}
        <div className={`fintech-card rounded-2xl p-3 sm:p-4 text-center relative overflow-hidden flex-1 min-h-0 flex flex-col justify-center transition-all duration-300 ${
          lastOutcome?.won ? 'border-[#10B981]/70' :
          lastOutcome?.won === false ? 'border-[#EF4444]/60' : ''
        }`}>
          {rolling && (
            <div className="absolute inset-0 animate-shimmer pointer-events-none opacity-40" />
          )}

          <div className="relative z-10">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest block">
              {rolling ? 'Rolling...' : 'Roll Outcome'}
            </span>
            <div className={`text-5xl sm:text-6xl font-black tabular-nums-mono tracking-tight my-1 transition duration-200 ${
              rolling ? 'text-[#06B6D4] animate-pulse' :
              lastOutcome?.won ? 'text-[#10B981] animate-win-celebrate' :
              lastOutcome?.won === false ? 'text-[#EF4444] animate-bomb-shake' : 'text-white'
            }`}>
              {displayNumber}
            </div>

            {lastOutcome && !rolling && (
              <div className="mt-1 flex justify-center">
                <span className={`px-3 py-0.5 rounded-full text-[11px] font-black tabular-nums-mono border flex items-center gap-1 ${
                  lastOutcome.won
                    ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                    : 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]'
                }`}>
                  {lastOutcome.won ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                  <span>{lastOutcome.won ? `WON ₹${Number(lastOutcome.payout).toFixed(2)}` : `MISSED (${lastOutcome.number.toFixed(2)})`}</span>
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 px-1 relative z-10">
            <input
              type="range"
              aria-label="Target probability threshold"
              min="2.0"
              max="98.0"
              step="1"
              disabled={rolling}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full h-2.5 bg-gradient-to-r from-[#EF4444] via-[#F59E0B] to-[#10B981] rounded-lg appearance-none cursor-pointer accent-[#10B981]"
            />
            <div className="flex justify-between text-[11px] tabular-nums-mono font-bold text-slate-400 mt-1">
              <span className="text-[#EF4444]">0.00</span>
              <span className="text-[#10B981]">Target: {target.toFixed(0)} ({rollType.toUpperCase()})</span>
              <span className="text-[#10B981]">100.00</span>
            </div>
          </div>
        </div>

        {/* Odds Bar */}
        <div className="grid grid-cols-3 gap-2 fintech-card rounded-xl py-2 px-3 text-center shrink-0">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Multiplier</span>
            <span className="text-sm font-black tabular-nums-mono text-[#10B981]">{multiplier}x</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Chance</span>
            <span className="text-sm font-black tabular-nums-mono text-[#06B6D4]">{winChance.toFixed(0)}%</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Profit</span>
            <span className="text-sm font-black tabular-nums-mono text-[#F59E0B]">₹{potentialProfit.toFixed(2)}</span>
          </div>
        </div>

        {/* Compact Controls */}
        <div className="fintech-card rounded-2xl p-3 space-y-2 shrink-0">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => { sounds.playClick(); setRollType('over'); }}
              className={`py-2 rounded-xl text-xs font-black uppercase transition ${
                rollType === 'over'
                  ? 'bg-[#10B981] text-slate-950'
                  : 'bg-[#121726] border border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              Roll Over ({target.toFixed(0)})
            </button>
            <button
              type="button"
              onClick={() => { sounds.playClick(); setRollType('under'); }}
              className={`py-2 rounded-xl text-xs font-black uppercase transition ${
                rollType === 'under'
                  ? 'bg-[#10B981] text-slate-950'
                  : 'bg-[#121726] border border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              Roll Under ({target.toFixed(0)})
            </button>
          </div>

          <div className="flex items-center bg-[#121726] border border-white/10 rounded-xl overflow-hidden focus-within:border-[#06B6D4]">
            <span className="pl-3 pr-1.5 font-black text-[#10B981] tabular-nums-mono">₹</span>
            <input
              id="dice-bet-input"
              type="number"
              aria-label="Bet Amount in INR"
              min="10"
              disabled={rolling}
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              className="w-full bg-transparent py-2 text-sm font-black text-white tabular-nums-mono focus:outline-none"
            />
            <div className="flex items-center gap-1 pr-2">
              <button type="button" disabled={rolling} onClick={handleHalf} aria-label="Halve bet" className="px-2 py-1 rounded-lg bg-[#171D2E] text-[11px] font-bold text-slate-300 disabled:opacity-40">½</button>
              <button type="button" disabled={rolling} onClick={handleDouble} aria-label="Double bet" className="px-2 py-1 rounded-lg bg-[#171D2E] text-[11px] font-bold text-slate-300 disabled:opacity-40">2×</button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRoll}
            disabled={rolling}
            className="btn-success w-full py-2.5 rounded-xl text-sm font-black tracking-wide flex items-center justify-center gap-2"
          >
            <Dices className={`w-4 h-4 ${rolling ? 'animate-spin' : ''}`} />
            <span>{rolling ? 'ROLLING...' : `ROLL DICE (₹${betAmount})`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
