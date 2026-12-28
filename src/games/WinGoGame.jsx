import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Clock, History, AlertCircle, ChevronUp, Check, X, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import { sounds } from '../services/audio';
import { getLiveWinGoState, getWinGoHistory, getWinGoOutcomeForRound } from '../services/globalGameEngine';
import { AccessibleModal, showToast } from '../components/ui/DesignSystem';

const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const PRESET_AMOUNTS = [10, 50, 100, 500, 1000];

export default function WinGoGame({ onBack }) {
  const { user, modifyBalance } = useAuth();

  // Global Synchronized State
  const initial = getLiveWinGoState();
  const [timeLeft, setTimeLeft] = useState(initial.secondsLeft);
  const [roundId, setRoundId] = useState(initial.roundId);
  const [roundNumber, setRoundNumber] = useState(initial.roundNumber);
  const [isLocked, setIsLocked] = useState(initial.isLocked);

  // Active bets for current round: array of { type, value, amount, multiplier }
  const [currentBets, setCurrentBets] = useState([]);
  
  // Bottom sheet modal state
  const [betModalOpen, setBetModalOpen] = useState(false);
  const [selectedBetType, setSelectedBetType] = useState(null); // 'number'|'color'|'size'
  const [selectedBetValue, setSelectedBetValue] = useState(null); // e.g. 7, 'GREEN', 'BIG'
  const [selectedMultiplier, setSelectedMultiplier] = useState(1);
  const [wagerBase, setWagerBase] = useState(10);

  // Past outcomes history — globally synchronized from UTC epoch
  const [history, setHistory] = useState(() => getWinGoHistory(14));

  const [winningAnnouncement, setWinningAnnouncement] = useState(null);
  const [showRulesModal, setShowRulesModal] = useState(false);

  // Persistent refs so betting does not teardown or restart the clock sync loop
  const currentBetsRef = useRef(currentBets);
  currentBetsRef.current = currentBets;
  const lastCheckedRoundRef = useRef(initial.roundNumber);

  // High-Precision Real-Time Worldwide Clock Sync Loop
  useEffect(() => {
    const syncInterval = setInterval(() => {
      const live = getLiveWinGoState();
      setTimeLeft(live.secondsLeft);
      setIsLocked(live.isLocked);
      setRoundId(live.roundId);
      setRoundNumber(live.roundNumber);

      if (live.roundNumber !== lastCheckedRoundRef.current) {
        // Round Transitioned! Evaluate previous round result
        const completedRound = lastCheckedRoundRef.current;
        lastCheckedRoundRef.current = live.roundNumber;

        const result = getWinGoOutcomeForRound(completedRound);
        setHistory(getWinGoHistory(14));

        // Evaluate user's bets for the completed round
        const activeBets = currentBetsRef.current;
        let totalWin = 0;
        activeBets.forEach((bet) => {
          if (bet.type === 'number' && bet.value === result.num) {
            totalWin += bet.amount * 10;
          } else if (bet.type === 'color' && bet.value === result.color) {
            totalWin += bet.amount * 2;
          } else if (bet.type === 'color' && bet.value === 'VIOLET' && result.isViolet) {
            totalWin += bet.amount * 4.5;
          } else if (bet.type === 'size' && bet.value === result.size) {
            totalWin += bet.amount * 2;
          }
        });

        const totalWinRounded = Number(totalWin.toFixed(2));
        if (totalWinRounded > 0) {
          sounds.playWin();
          modifyBalance(totalWinRounded, `Win Go Round Won (${result.num} ${result.color})`);
          setWinningAnnouncement(`🎉 YOU WON ₹${totalWinRounded.toFixed(2)}! (Result: ${result.num} ${result.color} ${result.size})`);
        } else if (activeBets.length > 0) {
          sounds.playLoss();
          setWinningAnnouncement(`Round Result: ${result.num} ${result.color} ${result.size}`);
        }

        setTimeout(() => setWinningAnnouncement(null), 5000);
        setCurrentBets([]);
      }
    }, 100);

    return () => clearInterval(syncInterval);
  }, []);

  const handleOpenBetSheet = (type, value) => {
    if (isLocked) {
      showToast('Betting is locked for the final 10 seconds of this round!', 'error');
      return;
    }
    sounds.playClick();
    setSelectedBetType(type);
    setSelectedBetValue(value);
    setSelectedMultiplier(1);
    setWagerBase(10);
    setBetModalOpen(true);
  };

  const totalBetAmount = wagerBase * selectedMultiplier;

  const handleConfirmBet = () => {
    const freshUser = storage.getCurrentUser() || user;
    if (!freshUser || Number(freshUser.walletBalance || 0) < totalBetAmount) {
      showToast('Insufficient wallet balance!', 'error');
      return;
    }
    if (isLocked) {
      showToast('Betting has been locked for this round.', 'error');
      return;
    }

    sounds.playClick();
    // Real-time wallet deduction
    modifyBalance(-totalBetAmount, `Win Go Bet on ${selectedBetValue}`);

    setCurrentBets((prev) => [
      ...prev,
      {
        type: selectedBetType,
        value: selectedBetValue,
        amount: totalBetAmount
      }
    ]);

    setBetModalOpen(false);
  };

  return (
    <div className="game-viewport-shell flex flex-col px-2.5 sm:px-4 pt-2 selection:bg-[#10B981] selection:text-black">
      <div className="max-w-lg w-full mx-auto flex-1 min-h-0 flex flex-col gap-2">
        {/* Compact Header */}
        <div className="flex items-center justify-between fintech-card rounded-2xl px-3 py-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onBack();
              }}
              aria-label="Back to Games"
              className="p-1.5 rounded-xl bg-[#121726] border border-white/10 hover:border-white/20 text-slate-300 transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-black text-white">WIN GO</h1>
                <span className="text-[10px] bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 px-1.5 py-0.5 rounded-full font-bold">
                  LIVE 60s
                </span>
              </div>
              <p className="text-[10px] text-slate-400 tabular-nums-mono truncate">{roundId}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setShowRulesModal(true);
              }}
              aria-label="View Win Go rules and provable fairness"
              title="Game Rules & Provable Fairness"
              className="px-2 py-1 rounded-xl bg-[#121726] hover:bg-[#1E263D] text-[11px] font-bold text-slate-300 border border-white/10 transition"
            >
              ⚖ Rules
            </button>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block font-bold uppercase leading-none">Balance</span>
              <span className="text-xs sm:text-sm font-black tabular-nums-mono text-[#10B981]">
                ₹{user ? Number(user.walletBalance).toFixed(2) : '0.00'}
              </span>
            </div>
          </div>
        </div>

        {/* Compact 60s Countdown Bar */}
        <div className="fintech-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0 relative overflow-hidden">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Period • {roundId}</span>
            <span className={`text-[11px] font-black uppercase tabular-nums-mono ${isLocked ? 'text-[#EF4444] animate-pulse' : 'text-[#10B981]'}`}>
              {isLocked ? '🔒 LOCKED (Last 10s)' : '● OPEN FOR BETS'}
            </span>
          </div>

          <div className={`px-4 py-1 rounded-xl border transition-all ${
            isLocked
              ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
              : 'bg-[#121726] border-white/10 text-white'
          }`}>
            <span className="text-2xl sm:text-3xl font-black tabular-nums-mono tracking-wider">
              00:{timeLeft < 10 ? `0${timeLeft}` : timeLeft}
            </span>
          </div>
        </div>

        {winningAnnouncement && (
          <div className="px-3 py-1.5 rounded-xl bg-[#7C3AED]/20 border border-[#A855F7]/60 text-[11px] font-black text-purple-200 animate-win-celebrate flex items-center justify-center gap-1.5 shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#A855F7] animate-spin" />
            <span className="truncate">{winningAnnouncement}</span>
          </div>
        )}

        {/* Single-Row Horizontal Past Outcomes Strip (Zero Vertical Scroll) */}
        <div className="fintech-card rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar select-none shrink-0">
          <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0 mr-0.5">Recent:</span>
          {history.map((h, i) => (
            <div
              key={i}
              title={`Round ${h.round}: ${h.num} (${h.color} • ${h.size})`}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-[#121726] border border-white/10 shrink-0"
            >
              <span className={`w-5 h-5 rounded-full flex items-center justify-center font-black tabular-nums-mono text-white text-[11px] ${
                h.color === 'RED' ? 'bg-[#EF4444]' : 'bg-[#10B981]'
              }`}>
                {h.num}
              </span>
              <span className="text-[10px] font-bold text-slate-400">
                {h.size === 'BIG' ? 'B' : 'S'}
              </span>
            </div>
          ))}
        </div>

        {/* Main Compact Betting Matrix (Fits remaining 100dvh cleanly) */}
        <div className="fintech-card rounded-2xl p-3 flex-1 min-h-0 flex flex-col justify-between gap-2">
          {/* 1. Colors */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Color Prediction</span>
              <span className="text-[11px] tabular-nums-mono text-slate-400 font-bold">2X / 4.5X</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isLocked}
                onClick={() => handleOpenBetSheet('color', 'GREEN')}
                className={`min-h-[40px] py-2 rounded-xl bg-[#10B981] hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-md disabled:opacity-40 transition active:scale-95 ${
                  selectedBetType === 'color' && selectedBetValue === 'GREEN' ? 'ring-2 ring-white' : ''
                }`}
              >
                GREEN 2X
              </button>
              <button
                type="button"
                disabled={isLocked}
                onClick={() => handleOpenBetSheet('color', 'VIOLET')}
                className={`min-h-[40px] py-2 rounded-xl bg-[#A855F7] hover:bg-purple-400 text-white font-black text-xs shadow-md disabled:opacity-40 transition active:scale-95 ${
                  selectedBetType === 'color' && selectedBetValue === 'VIOLET' ? 'ring-2 ring-white' : ''
                }`}
              >
                VIOLET 4.5X
              </button>
              <button
                type="button"
                disabled={isLocked}
                onClick={() => handleOpenBetSheet('color', 'RED')}
                className={`min-h-[40px] py-2 rounded-xl bg-[#EF4444] hover:bg-red-400 text-white font-black text-xs shadow-md disabled:opacity-40 transition active:scale-95 ${
                  selectedBetType === 'color' && selectedBetValue === 'RED' ? 'ring-2 ring-white' : ''
                }`}
              >
                RED 2X
              </button>
            </div>
          </div>

          {/* 2. Lucky Numbers 0-9 */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Lucky Number (0–9)</span>
              <span className="text-[11px] font-black tabular-nums-mono text-[#F59E0B] bg-[#F59E0B]/15 px-2 py-0.5 rounded-md border border-[#F59E0B]/30">
                10X Payout
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {NUMBERS.map((n) => {
                const isEven = n % 2 === 0;
                const isPurple = n === 0 || n === 5;
                const isPicked = selectedBetType === 'number' && selectedBetValue === n;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={isLocked}
                    onClick={() => handleOpenBetSheet('number', n)}
                    className={`min-h-[40px] py-2 rounded-xl font-black tabular-nums-mono text-base sm:text-lg transition active:scale-95 border disabled:opacity-40 ${
                      isPicked ? 'ring-2 ring-white shadow-lg scale-[1.03]' : ''
                    } ${
                      isPurple
                        ? 'bg-[#A855F7]/25 border-[#A855F7]/60 text-white hover:bg-[#A855F7]/40'
                        : isEven
                        ? 'bg-[#EF4444]/20 border-[#EF4444]/50 text-white hover:bg-[#EF4444]/35'
                        : 'bg-[#10B981]/20 border-[#10B981]/50 text-white hover:bg-[#10B981]/35'
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Size (BIG / SMALL) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleOpenBetSheet('size', 'BIG')}
              className="min-h-[42px] py-2 rounded-xl bg-[#121726] hover:bg-[#1E263D] border border-[#10B981]/40 text-[#10B981] font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-40 transition active:scale-95"
            >
              <span>BIG (5–9)</span>
              <span className="text-[10px] opacity-80 tabular-nums-mono">2X</span>
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleOpenBetSheet('size', 'SMALL')}
              className="min-h-[42px] py-2 rounded-xl bg-[#121726] hover:bg-[#1E263D] border border-[#F59E0B]/40 text-[#F59E0B] font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-40 transition active:scale-95"
            >
              <span>SMALL (0–4)</span>
              <span className="text-[10px] opacity-80 tabular-nums-mono">2X</span>
            </button>
          </div>

          {/* Active Round Bets Summary (Inline compact) */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-[11px] min-h-[24px]">
            {currentBets.length > 0 ? (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="text-slate-400 font-bold shrink-0">Active:</span>
                {currentBets.map((b, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded-md bg-[#121726] border border-[#10B981]/40 tabular-nums-mono font-bold text-[#10B981] shrink-0">
                    {b.value}: ₹{b.amount}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-slate-400">Tap any Color, Number, or Size above to place a bet.</span>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM SHEET BETTING PAD (Slides up smoothly from bottom) */}
      <AccessibleModal
        isOpen={betModalOpen}
        onClose={() => setBetModalOpen(false)}
        labelledBy="wingo-betsheet-title"
        align="bottom"
        backdropClassName="bg-black/75 backdrop-blur-sm"
        containerClassName="w-full max-w-lg fintech-card border-t-2 border-emerald-500 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 animate-slide-up"
      >
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase">Selected Prediction:</span>
            <div id="wingo-betsheet-title" className="text-xl font-black text-emerald-400 tabular-nums-mono mt-0.5">
              {selectedBetValue} ({selectedBetType === 'number' ? '10X Payout' : '2X Payout'})
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBetModalOpen(false)}
            aria-label="Close bet slip"
            className="p-2 rounded-full bg-[#0b1220] border border-slate-800 text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount Selection */}
        <div>
          <span className="text-[11px] font-bold text-slate-400 uppercase block mb-1.5">
            Base Chip (₹)
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {PRESET_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setWagerBase(amt);
                }}
                className={`py-2 rounded-xl text-xs font-bold tabular-nums-mono transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                  wagerBase === amt
                    ? 'bg-emerald-500 text-slate-950 font-black'
                    : 'bg-[#0b1220] border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                ₹{amt}
              </button>
            ))}
          </div>
        </div>

        {/* Multiplier Quantity (x1, x5, x10, x20) */}
        <div>
          <span className="text-[11px] font-bold text-slate-400 uppercase block mb-1.5">
            Multiplier Quantity
          </span>
          <div className="grid grid-cols-4 gap-2">
            {[1, 5, 10, 20].map((mult) => (
              <button
                key={mult}
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setSelectedMultiplier(mult);
                }}
                className={`py-2 rounded-xl text-xs font-bold tabular-nums-mono transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 ${
                  selectedMultiplier === mult
                    ? 'bg-purple-600 text-white font-black'
                    : 'bg-[#0b1220] border border-slate-800 text-slate-400'
                }`}
              >
                ×{mult}
              </button>
            ))}
          </div>
        </div>

        {/* Total Summary & Confirm Button */}
        <div className="pt-2">
          <div className="flex justify-between items-center mb-3 text-sm">
            <span className="text-slate-400 font-bold">Total Bet Wager:</span>
            <span className="text-xl font-black tabular-nums-mono text-emerald-400">
              ₹{totalBetAmount}
            </span>
          </div>

          <button
            type="button"
            onClick={handleConfirmBet}
            className="btn-success w-full py-3.5 rounded-2xl text-base font-black"
          >
            Confirm &amp; Place Bet (₹{totalBetAmount})
          </button>
        </div>
      </AccessibleModal>

      {/* Win Go Rules & Provable Fairness Modal */}
      <AccessibleModal
        isOpen={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        labelledBy="wingo-rules-title"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        containerClassName="fintech-card border-slate-700 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto animate-modal-in"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <span className="text-xl">🎲</span>
            <h3 id="wingo-rules-title" className="text-base font-black text-white">Win Go Rules &amp; Provable Fairness</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            aria-label="Close Win Go rules dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
          <div className="p-3 rounded-2xl bg-[#0b1220] border border-slate-800">
            <h4 className="font-black text-purple-400 uppercase tracking-wider mb-1">Game Mechanics &amp; Payouts</h4>
            <p>• <strong>Lucky Numbers (0 - 9):</strong> Match exact number for a <strong>10× payout</strong> (9x net profit).</p>
            <p>• <strong>Colors:</strong> Green (1,3,7,9) &amp; Red (2,4,6,8) pay <strong>2×</strong>. Violet (0, 5) pays <strong>4.5×</strong>.</p>
            <p>• <strong>Size:</strong> Big (5-9) &amp; Small (0-4) pay <strong>2×</strong>.</p>
            <p>• <strong>Countdown:</strong> Rounds run on a synchronized 60-second atomic UTC cycle. The final 10 seconds lock bets.</p>
          </div>

          <div className="p-3 rounded-2xl bg-[#0b1220] border border-slate-800">
            <h4 className="font-black text-emerald-400 uppercase tracking-wider mb-1">Provable Fairness &amp; Synchronicity</h4>
            <p>Results are generated using deterministic high-entropy cryptographic avalanche hashing seeded with synchronized global epoch time. Every device worldwide sees the exact same numbers, colors, and countdowns in real-time.</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowRulesModal(false)}
          className="btn-success w-full py-3 rounded-xl font-black text-xs"
        >
          I Understand
        </button>
      </AccessibleModal>
    </div>
  );
}

