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
                <span>NEON TOWER</span>
                <span className="text-[10px] bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 px-1.5 py-0.5 rounded-full font-bold">
                  Max {config.multipliers[8]}x
                </span>
              </h1>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] text-slate-400 block font-bold uppercase leading-none">Wallet</span>
            <span className="text-xs sm:text-sm font-black tabular-nums-mono text-[#10B981]">
              ₹{user ? Number(user.walletBalance).toFixed(2) : '0.00'}
            </span>
          </div>
        </div>

        {/* 9-Row Vertical Tower Stage (flexes cleanly inside 100dvh) */}
        <div className={`fintech-card rounded-2xl p-2 flex-1 min-h-0 flex flex-col justify-between gap-1 select-none transition-all duration-300 ${
          gameOver && !lastWin ? 'border-[#EF4444]/70 animate-bomb-shake' :
          lastWin ? 'border-[#10B981]/80' : ''
        }`}>
          {Array.from({ length: 9 }).map((_, rIdx) => {
            const rowIndex = 8 - rIdx;
            const rowMult = config.multipliers[rowIndex];
            const isActiveRow = isPlaying && currentRow === rowIndex;
            const isCompletedRow = isPlaying && currentRow > rowIndex;
            const rowTiles = towerGrid[rowIndex] || Array(config.tilesPerRow).fill({ revealed: false, isHazard: false });

            return (
              <div
                key={rowIndex}
                className={`relative flex-1 min-h-0 flex items-center gap-1.5 px-1.5 py-0.5 rounded-xl transition-all duration-200 ${
                  isActiveRow
                    ? 'bg-[#10B981]/12 border border-[#10B981] z-10'
                    : isCompletedRow
                    ? 'bg-[#121726]/80 border border-[#10B981]/25 opacity-90'
                    : 'bg-[#0B0E17]/60 border border-white/5 opacity-45'
                }`}
              >
                <span className={`w-12 text-center tabular-nums-mono font-black text-[11px] py-0.5 rounded-lg shrink-0 ${
                  isActiveRow
                    ? 'bg-[#10B981] text-slate-950'
                    : isCompletedRow
                    ? 'text-[#10B981] bg-[#10B981]/15'
                    : 'text-slate-500'
                }`}>
                  {rowMult}x
                </span>

                <div className="flex-1 h-full grid gap-1.5" style={{ gridTemplateColumns: `repeat(${config.tilesPerRow}, minmax(0, 1fr))` }}>
                  {rowTiles.map((tile, tIdx) => (
                    <button
                      key={tIdx}
                      type="button"
                      aria-label={`Row ${rowIndex + 1} tile ${tIdx + 1}`}
                      disabled={!isActiveRow}
                      onClick={() => handleTileClick(rowIndex, tIdx)}
                      className={`h-full min-h-[24px] rounded-lg font-bold transition-all active:scale-95 flex items-center justify-center text-sm select-none ${
                        tile.revealed
                          ? tile.isHazard
                            ? 'bg-[#EF4444]/25 text-[#EF4444] border border-[#EF4444] animate-bomb-shake'
                            : 'bg-[#10B981]/25 text-[#10B981] border border-[#10B981] animate-pop-in'
                          : isActiveRow
                          ? 'bg-[#1E263D] hover:bg-[#283352] border border-[#10B981]/60 cursor-pointer'
                          : 'bg-[#121726] border border-white/5 cursor-not-allowed'
                      }`}
                    >
                      {tile.revealed ? (
                        tile.isHazard ? <Skull className="w-4 h-4 text-[#EF4444]" /> : <span>💎</span>
                      ) : isActiveRow ? (
                        <span className="text-[10px] text-[#10B981]/70 font-black">?</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Compact Controls */}
        <div className="fintech-card rounded-2xl p-3 space-y-2 shrink-0">
          {!isPlaying && (
            <div className="grid grid-cols-3 gap-1.5">
              {['easy', 'medium', 'hard'].map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setDifficulty(diff);
                  }}
                  className={`py-1.5 rounded-xl text-[11px] font-bold uppercase transition ${
                    difficulty === diff
                      ? 'bg-[#10B981] text-slate-950 font-black'
                      : 'bg-[#121726] border border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-5">
              <input
                id="tower-bet-input"
                type="number"
                aria-label="Bet Amount in INR"
                min="10"
                disabled={isPlaying}
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                className="fintech-input py-1.5 text-sm font-black tabular-nums-mono"
              />
            </div>
            <div className="col-span-7 grid grid-cols-4 gap-1">
              {[10, 50, 100, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={isPlaying}
                  onClick={() => setBetAmount(String(amt))}
                  className="py-2 rounded-lg bg-[#121726] border border-white/10 text-[11px] tabular-nums-mono font-bold text-slate-300 disabled:opacity-40"
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>

          {!isPlaying ? (
            <button
              type="button"
              onClick={handleStartGame}
              className="btn-success w-full py-2.5 rounded-xl text-sm font-black tracking-wide"
            >
              BET ₹{betAmount}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleCashout()}
              disabled={currentRow === 0}
              className={`w-full py-2.5 rounded-xl font-black text-sm tracking-wide transition active:scale-95 ${
                currentRow > 0
                  ? 'bg-gradient-to-r from-[#F59E0B] to-yellow-400 text-slate-950'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              CASH OUT ₹{potentialWinnings} ({currentMultiplier}x)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
