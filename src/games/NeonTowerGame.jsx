import React, { useState, useRef } from 'react';
import { ArrowLeft, Skull, Shield, Sparkles, Trophy, ArrowUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { showToast } from '../components/ui/DesignSystem';

const DIFFICULTY_CONFIG = {
  easy: {
    tilesPerRow: 4,
    hazardsPerRow: 1,
    multipliers: [1.25, 1.60, 2.05, 2.65, 3.45, 4.50, 5.90, 7.80, 10.50]
  },
  medium: {
    tilesPerRow: 3,
    hazardsPerRow: 1,
    multipliers: [1.45, 2.15, 3.20, 4.80, 7.20, 10.80, 16.50, 25.00, 38.00]
  },
  hard: {
    tilesPerRow: 2,
    hazardsPerRow: 1,
    multipliers: [1.95, 3.85, 7.60, 15.00, 30.00, 60.00, 120.00, 240.00, 500.00]
  }
};

export default function NeonTowerGame({ onBack }) {
  const { user, modifyBalance } = useAuth();

  const [difficulty, setDifficulty] = useState('medium');
  const [betAmount, setBetAmount] = useState('50');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentRow, setCurrentRow] = useState(0); // 0 to 8 (9 rows total)
  
  // Grid state: array of 9 rows, each row has array of tiles { isHazard, revealed }
  const [towerGrid, setTowerGrid] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [lastWin, setLastWin] = useState(null);

  const roundBetRef = useRef(0);
  const roundSettledRef = useRef(false);

  const config = DIFFICULTY_CONFIG[difficulty];
  const currentMultiplier = currentRow > 0 ? config.multipliers[currentRow - 1] : 1.00;
  const activeStake = isPlaying && roundBetRef.current > 0 ? roundBetRef.current : Number(betAmount);
  const potentialWinnings = Number((activeStake * currentMultiplier).toFixed(2));

  const handleStartGame = () => {
    const wager = Number(betAmount);
    if (!user || user.walletBalance < wager) {
      showToast('Insufficient wallet balance!', 'error');
      return;
    }
    if (isNaN(wager) || wager < 10) {
      showToast('Minimum bet is ₹10.', 'error');
      return;
    }

    roundBetRef.current = wager;
    roundSettledRef.current = false;

    sounds.playClick();
    modifyBalance(-wager, 'Neon Tower Bet');

    // Generate tower rows with predetermined random hazards
    const newGrid = [];
    for (let r = 0; r < 9; r++) {
      const rowTiles = [];
      const hazardIdx = Math.floor(Math.random() * config.tilesPerRow);
      for (let t = 0; t < config.tilesPerRow; t++) {
        rowTiles.push({
          isHazard: t === hazardIdx,
          revealed: false,
          chosen: false
        });
      }
      newGrid.push(rowTiles);
    }

    setTowerGrid(newGrid);
    setCurrentRow(0);
    setIsPlaying(true);
    setGameOver(false);
    setLastWin(null);
  };

  const handleTileClick = (rowIndex, tileIndex) => {
    if (!isPlaying || rowIndex !== currentRow || gameOver) return;

    const newGrid = [...towerGrid];
    const tile = newGrid[rowIndex][tileIndex];
    tile.revealed = true;
    tile.chosen = true;

    if (tile.isHazard) {
      // Skull Hit -> Game Over
      sounds.playBomb();
      // Reveal entire row
      newGrid[rowIndex].forEach((t) => (t.revealed = true));
      setTowerGrid(newGrid);
      setGameOver(true);
      setIsPlaying(false);
    } else {
      // Safe Tile!
      const nextRow = currentRow + 1;
      sounds.playDiamond(nextRow);
      setTowerGrid(newGrid);
      setCurrentRow(nextRow);

      // Cleared Top Row! Max Payout
      if (nextRow === 9) {
        handleCashout(config.multipliers[8]);
      }
    }
  };

  const handleCashout = (overrideMult = null) => {
    if (!isPlaying || (currentRow === 0 && !overrideMult) || roundSettledRef.current) return;

    roundSettledRef.current = true;
    const mult = overrideMult || currentMultiplier;
    const stake = roundBetRef.current > 0 ? roundBetRef.current : Number(betAmount);
    const winAmount = Number((stake * mult).toFixed(2));

    sounds.playWin();
    modifyBalance(winAmount, `Neon Tower Win (${mult}x)`);

    setIsPlaying(false);
    setGameOver(true);
    setLastWin({ amount: winAmount, multiplier: mult });
  };

  return (
    <div className="theme-dark min-h-[100dvh] bg-[#060b14] text-slate-100 p-3 sm:p-4 pb-10 selection:bg-emerald-500/30 selection:text-emerald-100">
      <div className="max-w-lg mx-auto space-y-3.5">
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
              <h1 className="text-base sm:text-lg font-black text-white flex items-center gap-1.5 flex-wrap">
                <span>NEON TOWER</span>
                <span className="text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-400/40 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                  Max {config.multipliers[8]}x
                </span>
              </h1>
              <p className="text-[11px] text-slate-300 truncate">Step-by-step risk ladder</p>
            </div>
          </div>

          <div className="bg-[#081512] border border-emerald-500/50 rounded-xl px-3 py-1.5 text-right shrink-0">
            <span className="text-[10px] text-emerald-300/90 block font-bold uppercase leading-tight">Wallet</span>
            <span className="text-sm sm:text-base font-black tabular-nums text-emerald-400 leading-tight block">
              ₹{user ? Number(user.walletBalance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
            </span>
          </div>
        </div>

        {/* 9-Row Vertical Tower Stage (Crisp Pre-Reveal Contrast & Sharp Multiplier Labels) */}
        <div className={`fintech-card rounded-3xl p-3 sm:p-4 space-y-2 select-none transition-all duration-300 ${
          gameOver && !lastWin ? 'border-rose-500/70 shadow-rose-950/50 animate-bomb-shake' :
          lastWin ? 'border-emerald-400/90 shadow-emerald-500/30' : ''
        }`}>
          {Array.from({ length: 9 }).map((_, rIdx) => {
            const rowIndex = 8 - rIdx; // Render row 8 at top, row 0 at bottom
            const rowMult = config.multipliers[rowIndex];
            const isActiveRow = isPlaying && currentRow === rowIndex;
            const isCompletedRow = isPlaying && currentRow > rowIndex;
            const rowTiles = towerGrid[rowIndex] || Array(config.tilesPerRow).fill({ revealed: false, isHazard: false });

            return (
              <div
                key={rowIndex}
                className={`relative flex items-center gap-2 p-1.5 rounded-2xl transition-all duration-250 ${
                  isActiveRow
                    ? 'bg-gradient-to-r from-emerald-950/90 via-teal-900/55 to-emerald-950/90 border-2 border-emerald-400 shadow-[0_0_20px_-6px_rgba(16,185,129,0.7)] scale-[1.015] z-10'
                    : isCompletedRow
                    ? 'bg-[#102026] border border-emerald-500/45'
                    : 'bg-[#0f182a] border border-slate-700/70'
                }`}
              >
                {/* Row Multiplier Badge — always crisp high-contrast */}
                <span className={`w-16 shrink-0 text-center tabular-nums font-black text-xs py-2 rounded-xl transition-all ${
                  isActiveRow
                    ? 'bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/40'
                    : isCompletedRow
                    ? 'text-emerald-300 bg-emerald-950 border border-emerald-400/50'
                    : 'text-slate-100 bg-slate-800 border border-slate-600/80'
                }`}>
                  {rowMult}x
                </span>

                {/* Tiles in Row (44px min tap height, clear elevated idle surfaces) */}
                <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${config.tilesPerRow}, minmax(0, 1fr))` }}>
                  {rowTiles.map((tile, tIdx) => (
                    <button
                      key={tIdx}
                      type="button"
                      aria-label={`Row ${rowIndex + 1} tile ${tIdx + 1}`}
                      disabled={!isActiveRow}
                      onClick={() => handleTileClick(rowIndex, tIdx)}
                      className={`h-11 rounded-xl font-bold transition-all transform active:scale-95 flex items-center justify-center text-lg select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 ${
                        tile.revealed
                          ? tile.isHazard
                            ? 'bg-gradient-to-br from-rose-600 to-red-900 text-white shadow-lg shadow-rose-600/50 border-2 border-rose-300 animate-bomb-shake'
                            : 'bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg shadow-emerald-500/50 border-2 border-emerald-300 animate-pop-in'
                          : isActiveRow
                          ? 'bg-gradient-to-b from-[#253a5e] to-[#172640] hover:from-[#2e4873] hover:to-[#1e3154] border-2 border-emerald-400/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] cursor-pointer'
                          : isCompletedRow
                          ? 'bg-[#121e33] border border-slate-600/60 text-slate-400 cursor-not-allowed'
                          : 'bg-gradient-to-b from-[#1e2d48] to-[#131e31] border border-slate-600/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] cursor-not-allowed'
                      }`}
                    >
                      {tile.revealed ? (
                        tile.isHazard ? (
                          <Skull className="w-5 h-5 text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]" />
                        ) : (
                          <span className="text-xl filter drop-shadow-[0_0_8px_rgba(16,185,129,0.9)]">💎</span>
                        )
                      ) : isActiveRow ? (
                        <span className="text-sm text-emerald-300 font-black tabular-nums">?</span>
                      ) : (
                        <span aria-hidden="true" className="w-2 h-2 rounded-full bg-slate-500/60" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Controls & Action Button */}
        <div className="fintech-card rounded-3xl p-4 sm:p-5 space-y-4">
          {/* Difficulty Toggles */}
          {!isPlaying && (
            <div>
              <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider block mb-2">
                Difficulty Level
              </span>
              <div className="grid grid-cols-3 gap-2">
                {['easy', 'medium', 'hard'].map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      setDifficulty(diff);
                    }}
                    className={`min-h-[44px] py-2 rounded-xl text-xs font-bold uppercase transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                      difficulty === diff
                        ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                        : 'bg-[#0b1220] border border-slate-600 text-slate-200 hover:text-white'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bet Input */}
          <div>
            <div className="flex justify-between items-center mb-1.5 flex-wrap gap-2">
              <label htmlFor="tower-bet-input" className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Bet Amount (₹)
              </label>
              <div className="flex gap-1">
                {[10, 50, 100, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={isPlaying}
                    onClick={() => setBetAmount(String(amt))}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0b1220] border border-slate-600 text-xs font-bold tabular-nums text-slate-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="tower-bet-input"
              type="number"
              min="10"
              disabled={isPlaying}
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              className="fintech-input min-h-[46px] text-base font-black tabular-nums"
            />
          </div>

          {/* Action Button (Green Cashout Styling — No Gold/Yellow) */}
          {!isPlaying ? (
            <button
              type="button"
              onClick={handleStartGame}
              className="btn-success w-full min-h-[50px] py-3.5 rounded-2xl text-base font-black tracking-wide"
            >
              BET ₹{betAmount}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleCashout()}
              disabled={currentRow === 0}
              className={`w-full min-h-[52px] py-3.5 rounded-2xl font-black text-base tracking-wide transition transform active:scale-95 shadow-xl flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                currentRow > 0
                  ? 'btn-success text-white shadow-emerald-500/30'
                  : 'bg-slate-800 border border-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span>CASH OUT</span>
              <span className="text-xs tabular-nums font-bold mt-0.5">
                ₹{potentialWinnings} ({currentMultiplier}x)
              </span>
            </button>
          )}

          {lastWin && (
            <div className="p-3 bg-emerald-950 border-2 border-emerald-400 rounded-xl text-center text-xs tabular-nums font-black text-emerald-200 animate-pop-in">
              Cashed Out: +₹{Number(lastWin.amount).toFixed(2)} ({lastWin.multiplier}×)
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
