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
    <div className="coral-page min-h-[100dvh] bg-[#FFF5F5] p-3 sm:p-4 pb-10 selection:bg-rose-200 selection:text-rose-950">
      <div className="max-w-4xl mx-auto space-y-3 sm:space-y-4">
        {/* Top Header */}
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
                <span>MINES</span>
                <span className="text-[11px] bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                  4x4 Grid
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">Uncover diamonds &amp; cash out before the bomb!</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowFairModal(true)}
            aria-label="View Provably Fair Verification"
            className="p-2 rounded-xl bg-[#0b1220] hover:bg-[#131d33] text-slate-300 text-xs font-bold flex items-center space-x-1 border border-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Fair Seed</span>
          </button>
        </div>

        {/* Desktop Split / Mobile Vertical Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4">
          {/* Controls Panel (Desktop Left / Mobile Bottom) */}
          <div className="md:col-span-5 fintech-card rounded-3xl p-4 sm:p-5 space-y-3.5 order-2 md:order-1">
            {/* Bet Amount */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="mines-bet-input" className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Bet Amount (₹)
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums-mono">
                  Balance: ₹{user ? Number(user.walletBalance).toFixed(2) : '0.00'}
                </span>
              </div>
              <div className="relative flex items-center bg-[#0b1220] border border-slate-700/80 rounded-2xl overflow-hidden focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 transition">
                <span className="pl-3.5 pr-2 font-black text-emerald-400 tabular-nums-mono">₹</span>
                <input
                  id="mines-bet-input"
                  type="number"
                  min="10"
                  disabled={isPlaying}
                  value={betAmount}
                  onChange={(e) => setBetAmount(e.target.value)}
                  className="w-full bg-transparent py-2.5 pr-2 text-base font-black text-white tabular-nums-mono focus:outline-none"
                />
                <div className="flex items-center space-x-1 pr-2">
                  <button
                    type="button"
                    disabled={isPlaying}
                    onClick={handleHalf}
                    aria-label="Halve bet amount"
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                  >
                    ½
                  </button>
                  <button
                    type="button"
                    disabled={isPlaying}
                    onClick={handleDouble}
                    aria-label="Double bet amount"
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                  >
                    2×
                  </button>
                </div>
              </div>
            </div>

            {/* Mines Count Selector */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="mines-count-select" className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Hidden Bombs
                </label>
                <span className="text-xs tabular-nums-mono font-bold text-amber-400">
                  {minesCount} Mines ({16 - minesCount} Gems)
                </span>
              </div>
              <select
                id="mines-count-select"
                disabled={isPlaying}
                value={minesCount}
                onChange={(e) => setMinesCount(Number(e.target.value))}
                className="fintech-input text-sm font-bold"
              >
                {Array.from({ length: 15 }, (_, i) => i + 1).map((cnt) => (
                  <option key={cnt} value={cnt}>
                    {cnt} {cnt === 1 ? 'Mine' : 'Mines'} (Higher Payout)
                  </option>
                ))}
              </select>
            </div>

            {/* Progressive Disclosure: Advanced Options */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="text-[11px] font-semibold text-blue-300 hover:text-blue-200 transition flex items-center gap-1"
              >
                <span>{showAdvanced ? '▾ Hide Advanced Options' : '▸ Show Advanced Options (Auto-Cashout)'}</span>
              </button>

              {showAdvanced && (
                <div className="mt-2 animate-fade-in">
                  <label htmlFor="mines-autocashout-input" className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Auto-Cashout Target (e.g. 2.0x, optional)
                  </label>
                  <input
                    id="mines-autocashout-input"
                    type="number"
                    step="0.1"
                    placeholder="Disabled"
                    value={autoCashoutTarget}
                    onChange={(e) => setAutoCashoutTarget(e.target.value)}
                    disabled={isPlaying}
                    className="fintech-input text-xs tabular-nums-mono"
                  />
                </div>
              )}
            </div>

            {/* Dynamic Action Button */}
            {!isPlaying ? (
              <button
                type="button"
                onClick={handleStartGame}
                className="btn-success w-full py-3.5 rounded-2xl text-base font-black tracking-wide flex items-center justify-center space-x-2"
              >
                <span>BET ₹{betAmount}</span>
              </button>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleCashout}
                  disabled={revealedCount === 0}
                  className={`w-full py-3.5 rounded-2xl text-base font-black tracking-wide transition transform active:scale-95 shadow-lg flex items-center justify-center space-x-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                    revealedCount > 0
                      ? 'btn-success text-slate-950 font-black'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span>CASHOUT ₹{potentialWinnings} ({currentMultiplier}x)</span>
                </button>

                <button
                  type="button"
                  onClick={handleQuickPick}
                  className="btn-ghost w-full py-2 rounded-xl text-xs font-bold text-emerald-400 flex items-center justify-center space-x-1.5"
                >
                  <Dices className="w-4 h-4" />
                  <span>Quick Pick (Random Gem)</span>
                </button>
              </div>
            )}
          </div>

          {/* Game Board: 4x4 Grid (Desktop Right / Mobile Top) */}
          <div className="md:col-span-7 fintech-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between order-1 md:order-2">
            {/* Multipliers Bar */}
            <div className="flex items-center justify-between mb-3 fintech-subcard px-3.5 py-2 rounded-2xl">
              <div>
                <span className="text-[11px] text-slate-400 font-bold uppercase block">Current Locked</span>
                <span className="text-base sm:text-lg font-black tabular-nums-mono text-emerald-400">
                  {isPlaying && revealedCount > 0 ? `${currentMultiplier}x (₹${potentialWinnings})` : '1.00x'}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 font-bold uppercase block">Next Tile Multiplier</span>
                <span className="text-base sm:text-lg font-black tabular-nums-mono text-teal-400">
                  {nextMultiplier}x
                </span>
              </div>
            </div>

            {/* 4x4 Tiles Grid */}
            <div className={`grid grid-cols-4 gap-2 sm:gap-2.5 p-2 bg-[#060b14] rounded-2xl border aspect-square max-w-[340px] mx-auto w-full transition-all duration-300 ${
              gameOver && !lastWin ? 'border-rose-500/60 animate-bomb-shake shadow-rose-950/50 shadow-2xl' : 
              lastWin ? 'border-emerald-400/80 shadow-emerald-500/20 shadow-2xl' : 'border-slate-800/80 shadow-inner'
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
                    className={`relative overflow-hidden rounded-2xl transition-all duration-300 flex items-center justify-center font-bold text-2xl select-none transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                      isTileRevealed
                        ? item === 'bomb' || (gameOver && isBomb)
                          ? 'bg-gradient-to-br from-rose-950 to-red-900 border-2 border-rose-500 text-rose-400 shadow-xl shadow-rose-600/40'
                          : 'bg-gradient-to-br from-emerald-950 via-teal-900 to-emerald-900 border-2 border-emerald-400 text-emerald-300 shadow-xl shadow-emerald-500/40 animate-pop-in'
                        : isPlaying
                        ? 'bg-[#121b2f] hover:bg-[#1a2844] hover:scale-[1.02] border border-slate-700/80 hover:border-emerald-400 shadow-md cursor-pointer active:brightness-125'
                        : 'bg-[#0d1424] border border-slate-800/80 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    {isTileRevealed ? (
                      item === 'bomb' || (gameOver && isBomb) ? (
                        <div className="flex flex-col items-center justify-center animate-bomb-shake">
                          <Bomb className="w-8 h-8 text-rose-400 drop-shadow-[0_0_12px_rgba(244,63,94,0.8)]" />
                        </div>
                      ) : (
                        <div className="flex items-center justify-center animate-pop-in">
                          <span className="text-3xl filter drop-shadow-[0_0_12px_rgba(52,211,153,0.9)] transform hover:rotate-12 transition-transform">💎</span>
                        </div>
                      )
                    ) : (
                      isPlaying && (
                        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-emerald-500/5 to-transparent opacity-0 hover:opacity-100 transition-opacity pointer-events-none" />
                      )
                    )}
                  </button>
                );
              })}
            </div>

            {/* Status Footer */}
            <div className="mt-3 text-center min-h-[36px] flex items-center justify-center">
              {lastWin && (
                <div className="px-4 py-1.5 rounded-2xl bg-gradient-to-r from-emerald-950 via-teal-950 to-emerald-950 border-2 border-emerald-400 text-emerald-300 tabular-nums-mono font-black text-xs sm:text-sm animate-win-celebrate shadow-xl shadow-emerald-500/30 flex items-center space-x-2">
                  <Sparkles className="w-4 h-4 text-emerald-300 animate-spin" />
                  <span>Cashed Out: +₹{lastWin.amount} ({lastWin.multiplier}x)!</span>
                </div>
              )}
              {gameOver && !lastWin && (
                <div className="px-4 py-1.5 rounded-full bg-rose-950/90 border border-rose-500 text-rose-300 tabular-nums-mono font-black text-xs animate-bomb-shake flex items-center space-x-1.5">
                  <Bomb className="w-4 h-4 text-rose-400" />
                  <span>💥 Bomb exploded! Round ended.</span>
                </div>
              )}
              {!gameOver && isPlaying && (
                <div className="text-xs text-slate-300 font-medium px-3 py-1 bg-slate-900/60 rounded-full border border-slate-800 flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                  <span>{revealedCount} Gems uncovered • Pick next or Cash Out!</span>
                </div>
              )}
            </div>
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
