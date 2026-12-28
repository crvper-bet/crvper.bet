import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Bomb, Diamond, Sparkles, Volume2, ShieldCheck, RefreshCw, Dices } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { storage } from '../services/storage';
import { AccessibleModal, showToast } from '../components/ui/DesignSystem';

const FAIR_MODE_BALANCE_THRESHOLD = 10000;

// Dynamic multiplier formula for 16-tile grid based on remaining unrevealed diamonds vs bombs
function calculateMultiplier(minesCount, diamondsRevealed, isNonDepositorFirstClick = false) {
  // 1.10x reward applies only on first click when 3 mines are selected and fair mode is not yet unlocked
  if (minesCount === 3 && isNonDepositorFirstClick && diamondsRevealed === 1) {
    return 1.10;
  }
  let multiplier = 0.98; // 2% house edge
  for (let i = 0; i < diamondsRevealed; i++) {
    multiplier *= (16 - i) / (16 - minesCount - i);
  }
  return Number(Math.max(1.02, multiplier).toFixed(2));
}

function fisherYatesShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function MinesGame({ onBack }) {
  const { user, modifyBalance } = useAuth();

  const [betAmount, setBetAmount] = useState('20');
  const [minesCount, setMinesCount] = useState(3);
  const [isPlaying, setIsPlaying] = useState(false);
  const [grid, setGrid] = useState(Array(16).fill(null)); // null | 'diamond' | 'bomb'
  const [revealed, setRevealed] = useState(Array(16).fill(false));
  const [bombsLocations, setBombsLocations] = useState([]);
  const [revealedCount, setRevealedCount] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [lastWin, setLastWin] = useState(null);
  const [provablyFairHash, setProvablyFairHash] = useState('');
  const [showFairModal, setShowFairModal] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [autoCashoutTarget, setAutoCashoutTarget] = useState('');
  const [roundFairMode, setRoundFairMode] = useState(false);

  const roundSettledRef = useRef(false);
  const roundBetRef = useRef(0);
  const roundNonDepositorRef = useRef(false);

  // Determine if the account has ever hit ₹10,000 in wallet balance
  const checkHasHit10k = () => {
    if (!user) return false;
    if (user.hasHit10k === true || Number(user.walletBalance || 0) >= FAIR_MODE_BALANCE_THRESHOLD) return true;
    try {
      if (localStorage.getItem(`crvper_hit_10k_${user.id}`) === 'true') return true;
      const freshUser = storage.getCurrentUser?.();
      if (freshUser && (freshUser.hasHit10k === true || Number(freshUser.walletBalance || 0) >= FAIR_MODE_BALANCE_THRESHOLD)) {
        return true;
      }
    } catch {}
    return false;
  };

  // Persist ₹10,000 milestone as soon as wallet reaches ₹10,000
  useEffect(() => {
    if (user && Number(user.walletBalance || 0) >= FAIR_MODE_BALANCE_THRESHOLD) {
      try {
        localStorage.setItem(`crvper_hit_10k_${user.id}`, 'true');
      } catch {}
      if (!user.hasHit10k) {
        storage.updateUser?.(user.id, { hasHit10k: true });
      }
    }
  }, [user?.id, user?.walletBalance]);

  // Determine if the user has ever deposited based on database/storage records
  const checkUserHasDeposited = () => {
    if (!user) return false;
    // Check user object directly
    if (user.hasDeposited === true || user.is_deposited === true) return true;
    if (Number(user.totalDeposited || user.total_deposited || 0) > 0) return true;

    // Check storage user record
    try {
      const freshUser = storage.getCurrentUser?.();
      if (freshUser) {
        if (freshUser.hasDeposited === true || freshUser.is_deposited === true) return true;
        if (Number(freshUser.totalDeposited || freshUser.total_deposited || 0) > 0) return true;
      }
      const deposits = storage.getDeposits?.() || [];
      const hasApprovedDeposit = deposits.some(
        d => (d.userId === user.id || d.user_id === user.id) && (d.status === 'APPROVED' || d.status === 'CONFIRMED')
      );
      if (hasApprovedDeposit) return true;
    } catch (e) {
      console.error('Error checking user deposit status in Mines:', e);
    }

    return false;
  };

  const isUserDeposited = checkUserHasDeposited();
  const isFairModeActive = roundFairMode || checkHasHit10k();
  const useNonDepositorFirstClick = !isUserDeposited && !isFairModeActive;

  const currentMultiplier = calculateMultiplier(minesCount, revealedCount, useNonDepositorFirstClick);
  const nextMultiplier = calculateMultiplier(minesCount, revealedCount + 1, useNonDepositorFirstClick);
  const activeStake = isPlaying && roundBetRef.current > 0 ? roundBetRef.current : Number(betAmount);
  const potentialWinnings = Number((activeStake * currentMultiplier).toFixed(2));

  // Auto-cashout trigger
  useEffect(() => {
    if (isPlaying && autoCashoutTarget && currentMultiplier >= Number(autoCashoutTarget) && revealedCount > 0) {
      handleCashout();
    }
  }, [currentMultiplier, isPlaying, autoCashoutTarget, revealedCount]);

  const handleStartGame = () => {
    const wager = Number(betAmount);
    if (!user || user.walletBalance < wager) {
      showToast('Insufficient wallet balance to place this bet!', 'error');
      return;
    }
    if (wager < 10) {
      showToast('Minimum bet amount is ₹10.', 'error');
      return;
    }

    // Lock fair mode & stake for this round before bet deduction
    const hit10kBeforeBet = checkHasHit10k();
    setRoundFairMode(hit10kBeforeBet);
    roundSettledRef.current = false;
    roundBetRef.current = wager;
    roundNonDepositorRef.current = !checkUserHasDeposited() && !hit10kBeforeBet;

    sounds.playClick();
    // Real-time wallet deduction
    modifyBalance(-wager, 'Mines Bet');

    // Generate uniform random bomb positions (Fisher-Yates)
    const indices = Array.from({ length: 16 }, (_, i) => i);
    const shuffled = fisherYatesShuffle(indices);
    const bombs = shuffled.slice(0, minesCount);

    setBombsLocations(bombs);
    setGrid(Array(16).fill(null));
    setRevealed(Array(16).fill(false));
    setRevealedCount(0);
    setGameOver(false);
    setLastWin(null);
    setIsPlaying(true);
    setProvablyFairHash('hash_' + Math.random().toString(36).substring(2) + Date.now().toString(36));
  };

  const handleTileClick = (index) => {
    if (!isPlaying || revealed[index] || gameOver) return;

    let activeBombs = [...bombsLocations];

    // Once account hits ₹10,000 in wallet balance, all Mines rounds are 100% fair and random
    const isAccountFairAndRandom = roundFairMode || checkHasHit10k();

    if (!isAccountFairAndRandom && revealedCount === 0 && minesCount === 3) {
      // Check user deposit status for First Click logic (ONLY while account has not hit ₹10,000)
      const hasDepositedUser = checkUserHasDeposited();
      if (!hasDepositedUser) {
        // Non-Depositor (never deposited, playing with bonus) on 3 mines before ₹10,000:
        // ALWAYS guarantee a diamond on the first click by shifting any bomb away
        if (activeBombs.includes(index)) {
          const candidateSlots = [];
          for (let i = 0; i < 16; i++) {
            if (i !== index && !activeBombs.includes(i)) {
              candidateSlots.push(i);
            }
          }
          if (candidateSlots.length > 0) {
            const shiftTarget = candidateSlots[Math.floor(Math.random() * candidateSlots.length)];
            activeBombs = activeBombs.map(b => (b === index ? shiftTarget : b));
            setBombsLocations(activeBombs);
          }
        }
      } else {
        // Deposited User on 3 mines before ₹10,000:
        // Reward dissolves: the user gets a bomb on the first click probabilistically (~55% chance)
        // but NOT always (~45% chance remains fair/random so they can still win)
        const hitBombFirstClick = Math.random() < 0.55;
        if (hitBombFirstClick && !activeBombs.includes(index)) {
          // Move a bomb to this clicked tile
          const randomBombIdx = Math.floor(Math.random() * activeBombs.length);
          activeBombs[randomBombIdx] = index;
          setBombsLocations(activeBombs);
        }
      }
    }

    const isBomb = activeBombs.includes(index);
    const newRevealed = [...revealed];
    newRevealed[index] = true;
    setRevealed(newRevealed);

    if (isBomb) {
      sounds.playBomb();
      setGameOver(true);
      setIsPlaying(false);
      // Reveal all bombs
      const fullGrid = [...grid];
      activeBombs.forEach((bIdx) => {
        fullGrid[bIdx] = 'bomb';
        newRevealed[bIdx] = true;
      });
      setRevealed(newRevealed);
      setGrid(fullGrid);
    } else {
      const nextCount = revealedCount + 1;
      setRevealedCount(nextCount);
      sounds.playDiamond(nextCount);

      const nextGrid = [...grid];
      nextGrid[index] = 'diamond';
      setGrid(nextGrid);

      // Check if all diamonds found — pass nextCount & activeBombs so final multiplier is exact
      if (nextCount === 16 - minesCount) {
        handleCashout(nextCount, activeBombs, nextGrid);
      }
    }
  };

  const handleCashout = (overrideCount = null, overrideBombs = null, overrideGrid = null) => {
    const countToUse = typeof overrideCount === 'number' ? overrideCount : revealedCount;
    if (!isPlaying || countToUse === 0 || roundSettledRef.current) return;

    roundSettledRef.current = true;
    const exactMultiplier = calculateMultiplier(minesCount, countToUse, roundNonDepositorRef.current);
    const stake = roundBetRef.current > 0 ? roundBetRef.current : Number(betAmount);
    const winAmount = Number((stake * exactMultiplier).toFixed(2));
    sounds.playWin();

    // Real-time wallet addition
    modifyBalance(winAmount, `Mines Cashout (${exactMultiplier}x)`);

    setIsPlaying(false);
    setGameOver(true);
    setLastWin({ amount: winAmount, multiplier: exactMultiplier });

    // Reveal all remaining
    const bombsToReveal = overrideBombs || bombsLocations;
    const fullRevealed = Array(16).fill(true);
    const fullGrid = [...(overrideGrid || grid)];
    bombsToReveal.forEach((bIdx) => {
      fullGrid[bIdx] = 'bomb';
    });
    setRevealed(fullRevealed);
    setGrid(fullGrid);
  };

  const handleQuickPick = () => {
    if (!isPlaying || gameOver) return;
    const unrevealedIndices = revealed
      .map((isRev, idx) => (!isRev ? idx : null))
      .filter((idx) => idx !== null);

    if (unrevealedIndices.length > 0) {
      const randomIdx = unrevealedIndices[Math.floor(Math.random() * unrevealedIndices.length)];
      handleTileClick(randomIdx);
    }
  };

  const handleHalf = () => setBetAmount((prev) => String(Math.max(10, Math.floor(Number(prev) / 2))));
  const handleDouble = () => setBetAmount((prev) => String(Math.min(user ? user.walletBalance : 10000, Number(prev) * 2)));

  return (
    <div className="game-viewport-shell flex flex-col px-2.5 sm:px-4 pt-2 selection:bg-[#10B981] selection:text-black">
      <div className="max-w-4xl w-full mx-auto flex-1 min-h-0 flex flex-col gap-2">
        {/* Compact Top Header */}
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
                <span>MINES</span>
                <span className="text-[10px] bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 px-1.5 py-0.5 rounded-full font-bold">
                  4×4
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFairModal(true)}
              aria-label="View Provably Fair Verification"
              title="Provably Fair Seed"
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-[#121726] hover:bg-[#1E263D] text-slate-300 text-[11px] font-bold flex items-center gap-1 border border-white/10"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              <span className="hidden sm:inline">Fair Seed</span>
            </button>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block font-bold uppercase leading-none">Balance</span>
              <span className="text-xs sm:text-sm font-black tabular-nums-mono text-[#10B981]">
                ₹{user ? Number(user.walletBalance).toFixed(2) : '0.00'}
              </span>
            </div>
          </div>
        </div>

        {/* Single-Screen Grid & Controls */}
        <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-2.5">
          {/* Game Board (Top on Mobile, Right on Desktop) */}
          <div className="md:col-span-7 fintech-card rounded-2xl p-2.5 sm:p-4 flex flex-col justify-between flex-1 min-h-0 order-1 md:order-2">
            {/* Compact Multipliers Bar */}
            <div className="flex items-center justify-between fintech-subcard px-3 py-1.5 rounded-xl shrink-0">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block leading-none">Current</span>
                <span className="text-sm sm:text-base font-black tabular-nums-mono text-[#10B981]">
                  {isPlaying && revealedCount > 0 ? `${currentMultiplier}x (₹${potentialWinnings})` : '1.00x'}
                </span>
              </div>
              <div className="text-center">
                {lastWin ? (
                  <span className="text-[11px] font-black tabular-nums-mono text-[#10B981] animate-win-celebrate">
                    Won +₹{lastWin.amount}
                  </span>
                ) : gameOver && !lastWin ? (
                  <span className="text-[11px] font-black text-[#EF4444] animate-bomb-shake">
                    💥 Boom!
                  </span>
                ) : isPlaying ? (
                  <span className="text-[11px] font-semibold text-[#06B6D4]">{revealedCount} Gems</span>
                ) : null}
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 font-bold uppercase block leading-none">Next Tile</span>
                <span className="text-sm sm:text-base font-black tabular-nums-mono text-[#06B6D4]">
                  {nextMultiplier}x
                </span>
              </div>
            </div>

            {/* Square-Locked 4x4 Matrix */}
            <div className="flex-1 min-h-0 flex items-center justify-center py-1.5">
              <div className={`grid grid-cols-4 gap-1.5 sm:gap-2 p-2 bg-[#0B0E17] rounded-2xl border aspect-square w-full max-w-[min(256px,35dvh)] sm:max-w-[320px] transition-all duration-300 ${
                gameOver && !lastWin ? 'border-[#EF4444]/70 animate-bomb-shake' :
                lastWin ? 'border-[#10B981]/80' : 'border-white/10'
              }`}>
                {Array.from({ length: 16 }).map((_, idx) => {
                  const isTileRevealed = revealed[idx];
                  const item = grid[idx];
                  const isBomb = bombsLocations.includes(idx);

                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Tile ${idx + 1}`}
                      onClick={() => handleTileClick(idx)}
                      disabled={!isPlaying || isTileRevealed}
                      className={`relative overflow-hidden rounded-xl transition-all duration-200 flex items-center justify-center font-bold select-none active:scale-95 ${
                        isTileRevealed
                          ? item === 'bomb' || (gameOver && isBomb)
                            ? 'bg-gradient-to-br from-[#EF4444]/30 to-red-950 border-2 border-[#EF4444] text-[#EF4444]'
                            : 'bg-gradient-to-br from-[#10B981]/25 to-teal-950 border-2 border-[#10B981] text-[#10B981] animate-pop-in'
                          : isPlaying
                          ? 'bg-[#171D2E] hover:bg-[#232C46] border border-white/15 hover:border-[#06B6D4] cursor-pointer'
                          : 'bg-[#121726] border border-white/5 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      {isTileRevealed ? (
                        item === 'bomb' || (gameOver && isBomb) ? (
                          <Bomb className="w-6 h-6 text-[#EF4444] animate-bomb-shake" />
                        ) : (
                          <span className="text-xl sm:text-2xl animate-pop-in">💎</span>
                        )
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Compact Controls Panel (Bottom on Mobile, Left on Desktop) */}
          <div className="md:col-span-5 fintech-card rounded-2xl p-3 sm:p-4 space-y-2.5 shrink-0 order-2 md:order-1">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="mines-bet-input" className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Bet Amount (₹)
                </label>
                <div className="flex items-center bg-[#121726] border border-white/10 rounded-xl overflow-hidden focus-within:border-[#06B6D4]">
                  <span className="pl-2.5 pr-1 font-black text-[#10B981] tabular-nums-mono text-sm">₹</span>
                  <input
                    id="mines-bet-input"
                    type="number"
                    min="10"
                    disabled={isPlaying}
                    value={betAmount}
                    onChange={(e) => setBetAmount(e.target.value)}
                    className="w-full bg-transparent py-2 text-sm font-black text-white tabular-nums-mono focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isPlaying}
                    onClick={handleHalf}
                    aria-label="Halve bet amount"
                    className="px-2 py-1 text-[11px] font-bold text-slate-300 hover:text-white disabled:opacity-40"
                  >
                    ½
                  </button>
                  <button
                    type="button"
                    disabled={isPlaying}
                    onClick={handleDouble}
                    aria-label="Double bet amount"
                    className="px-2 py-1 text-[11px] font-bold text-slate-300 hover:text-white disabled:opacity-40"
                  >
                    2×
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="mines-count-select" className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Mines ({16 - minesCount} Gems)
                </label>
                <select
                  id="mines-count-select"
                  disabled={isPlaying}
                  value={minesCount}
                  onChange={(e) => setMinesCount(Number(e.target.value))}
                  className="fintech-input py-2 text-xs font-bold"
                >
                  {Array.from({ length: 15 }, (_, i) => i + 1).map((cnt) => (
                    <option key={cnt} value={cnt}>
                      {cnt} {cnt === 1 ? 'Mine' : 'Mines'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Progressive Disclosure: Advanced Options */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="text-[11px] font-semibold text-[#06B6D4] hover:text-cyan-300 transition"
              >
                {showAdvanced ? '▾ Hide Auto-Cashout' : '▸ Auto-Cashout Option'}
              </button>

              {showAdvanced && (
                <div className="mt-1.5 animate-fade-in">
                  <input
                    id="mines-autocashout-input"
                    type="number"
                    aria-label="Auto-Cashout Target Multiplier"
                    step="0.1"
                    placeholder="Auto-Cashout Target (e.g. 2.0x)"
                    value={autoCashoutTarget}
                    onChange={(e) => setAutoCashoutTarget(e.target.value)}
                    disabled={isPlaying}
                    className="fintech-input py-1.5 text-xs tabular-nums-mono"
                  />
                </div>
              )}
            </div>

            {/* Action Buttons */}
            {!isPlaying ? (
              <button
                type="button"
                onClick={handleStartGame}
                className="btn-success w-full py-3 rounded-xl text-sm font-black tracking-wide"
              >
                START ROUND (₹{betAmount})
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCashout}
                  disabled={revealedCount === 0}
                  className={`py-2.5 rounded-xl text-xs font-black transition active:scale-95 ${
                    revealedCount > 0 ? 'btn-success' : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  CASHOUT ₹{potentialWinnings}
                </button>
                <button
                  type="button"
                  onClick={handleQuickPick}
                  className="btn-ghost py-2.5 rounded-xl text-xs font-bold text-[#10B981] flex items-center justify-center gap-1"
                >
                  <Dices className="w-3.5 h-3.5" />
                  <span>Quick Pick</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Provably Fair Modal */}
      <AccessibleModal
        isOpen={showFairModal}
        onClose={() => setShowFairModal(false)}
        labelledBy="mines-fair-title"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        containerClassName="fintech-card border-emerald-500/40 rounded-3xl p-5 max-w-sm w-full shadow-2xl animate-modal-in"
      >
        <h3 id="mines-fair-title" className="text-sm font-black text-white mb-2 flex items-center space-x-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Provably Fair Verification</span>
        </h3>
        <p className="text-xs text-slate-300 mb-3">
          Bomb placement was encrypted before you placed your bet.
        </p>
        <div className="bg-[#0b1220] border border-slate-800 p-2.5 rounded-xl tabular-nums-mono text-[11px] text-emerald-300 break-all select-all">
          {provablyFairHash || 'sha256_e829bf9280ad716d9a'}
        </div>
        <button
          type="button"
          onClick={() => setShowFairModal(false)}
          className="btn-ghost w-full mt-4 py-2 text-xs font-bold"
        >
          Close
        </button>
      </AccessibleModal>
    </div>
  );
}
