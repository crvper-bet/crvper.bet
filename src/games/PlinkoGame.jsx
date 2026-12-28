import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Play, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { showToast } from '../components/ui/DesignSystem';

// Plinko Multiplier Bins & Row Geometries based on Risk Level:
// Low: 8 rows, 9 bins (maximum 10x)
// Medium: 10 rows, 11 bins (maximum 50x)
// High: 12 rows, 13 bins (maximum 100x)
const RISK_CONFIG = {
  low: {
    rows: 8,
    multipliers: [10, 4, 1.8, 1.1, 0.5, 1.1, 1.8, 4, 10]
  },
  medium: {
    rows: 10,
    multipliers: [50, 15, 2.5, 1.1, 0.6, 0.4, 0.6, 1.1, 2.5, 15, 50]
  },
  high: {
    rows: 12,
    multipliers: [100, 25, 10, 2.5, 1.0, 0.5, 0.3, 0.5, 1.0, 2.5, 10, 25, 100]
  }
};

export default function PlinkoGame({ onBack }) {
  const { user, modifyBalance } = useAuth();

  const [risk, setRisk] = useState('high');
  const [betAmount, setBetAmount] = useState('20');
  const [ballCount, setBallCount] = useState(1);
  const [lastWin, setLastWin] = useState(null);
  const [activeBallsCount, setActiveBallsCount] = useState(0);

  const canvasRef = useRef(null);
  const ballsRef = useRef([]);
  const pendingDropsRef = useRef(0);
  const animFrameRef = useRef(null);

  const currentConfig = RISK_CONFIG[risk];
  const multipliers = currentConfig.multipliers;
  const numBins = multipliers.length;
  const numRows = currentConfig.rows;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const updatePhysics = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const w = canvas.width;
      const h = canvas.height;
      const startY = 38;
      const rowSpacing = (h - 85) / numRows;

      // Draw Pegs (Pyramid)
      const pegs = [];
      for (let r = 0; r < numRows; r++) {
        const count = r + 3;
        const totalRowWidth = (count - 1) * 28;
        const startX = (w - totalRowWidth) / 2;
        const y = startY + r * rowSpacing;

        for (let c = 0; c < count; c++) {
          const x = startX + c * 28;
          pegs.push({ x, y, r: 3.5 });

          ctx.beginPath();
          ctx.arc(x, y, 3, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.shadowColor = '#00e5ff';
          ctx.shadowBlur = 4;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      // Draw Multiplier Bins
      const binWidth = (w - 20) / numBins;
      const binY = h - 35;

      multipliers.forEach((mult, i) => {
        const x = 10 + i * binWidth;
        const isEdge = i === 0 || i === numBins - 1;
        const isCenter = i === 5; // index 5 is center 0.4x

        ctx.fillStyle = isEdge
          ? '#f59e0b'
          : mult >= 2
          ? '#8b5cf6'
          : mult >= 1
          ? '#10b981'
          : '#ef4444';

        ctx.beginPath();
        ctx.roundRect(x + 1, binY, binWidth - 2, 28, 6);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${mult}x`, x + binWidth / 2, binY + 18);
      });

      // Update Balls
      const currentBalls = ballsRef.current;
      for (let i = currentBalls.length - 1; i >= 0; i--) {
        const b = currentBalls[i];

        // Gravitational acceleration
        b.vy += 0.23;

        // Controlled 97% center magnetic steering:
        // Steers 97% of balls smoothly toward target bin (indexes 3, 4, 5, 6, 7)
        const targetX = 10 + (b.targetBin + 0.5) * binWidth;
        const horizontalPull = (targetX - b.x) * 0.015;
        b.vx += horizontalPull;

        b.x += b.vx;
        b.y += b.vy;

        // Peg Collisions
        pegs.forEach((peg) => {
          const dx = b.x - peg.x;
          const dy = b.y - peg.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < b.r + peg.r) {
            const angle = Math.atan2(dy, dx);
            const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * 0.6;
            const push = (Math.random() - 0.5) * 0.8;

            b.vx = Math.cos(angle + push) * (speed + 0.3);
            b.vy = Math.abs(Math.sin(angle)) * speed + 0.6;

            b.x = peg.x + Math.cos(angle) * (b.r + peg.r + 0.5);
            b.y = peg.y + Math.sin(angle) * (b.r + peg.r + 0.5);

            sounds.playPeg();
          }
        });

        // Left/Right Wall Bounces
        if (b.x - b.r < 10) {
          b.x = 10 + b.r;
          b.vx = Math.abs(b.vx) * 0.7;
        } else if (b.x + b.r > w - 10) {
          b.x = w - 10 - b.r;
          b.vx = -Math.abs(b.vx) * 0.7;
        }

        // Check Landing in Bins
        if (b.y >= binY) {
          const ballMults = b.multipliers || multipliers;
          const ballBinCount = ballMults.length;
          const ballBinWidth = (w - 20) / ballBinCount;
          const clampedX = Math.max(10, Math.min(w - 11, b.x));
          const binIndex = Math.min(ballBinCount - 1, Math.max(0, Math.floor((clampedX - 10) / ballBinWidth)));
          const landedMultiplier = ballMults[binIndex];
          const payoutAmount = Number((b.wager * landedMultiplier).toFixed(2));

          // Real-time wallet addition
          modifyBalance(payoutAmount, `Plinko (${landedMultiplier}x)`);
          if (landedMultiplier >= 1.0) {
            sounds.playWin();
          } else {
            sounds.playLoss();
          }

          setLastWin({ amount: payoutAmount, multiplier: landedMultiplier });

          currentBalls.splice(i, 1);
          setActiveBallsCount(currentBalls.length + pendingDropsRef.current);
          continue;
        }

        // Draw Ball
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = '#00f0ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      animFrameRef.current = requestAnimationFrame(updatePhysics);
    };

    animFrameRef.current = requestAnimationFrame(updatePhysics);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [risk, numBins]);

  const handleDropBalls = () => {
    const singleWager = Number(betAmount);
    const totalWager = singleWager * ballCount;

    if (!user || user.walletBalance < totalWager) {
      showToast('Insufficient wallet balance!', 'error');
      return;
    }
    if (singleWager < 10) {
      showToast('Minimum bet is ₹10.', 'error');
      return;
    }

    sounds.playClick();
    modifyBalance(-totalWager, `Circuit Plinko (${ballCount} Balls)`);

    const spawnMultipliers = [...multipliers];
    pendingDropsRef.current += ballCount;
    setActiveBallsCount(ballsRef.current.length + pendingDropsRef.current);

    // Spawn balls with exact 97% logic:
    // 97% of balls target middle bins
    // 3% of balls target outer bins (up to max multiplier: 10x, 50x, 100x)
    for (let i = 0; i < ballCount; i++) {
      setTimeout(() => {
        pendingDropsRef.current = Math.max(0, pendingDropsRef.current - 1);
        const isJackpot = Math.random() < 0.03; // Only 3% chance to hit outer bins!
        const spawnNumBins = spawnMultipliers.length;
        const mid = Math.floor(spawnNumBins / 2);
        const centerBins = [mid - 1, mid, mid, mid + 1];
        if (mid - 2 >= 0) centerBins.push(mid - 2);
        if (mid + 2 < spawnNumBins) centerBins.push(mid + 2);

        const outerBins = [];
        for (let bIdx = 0; bIdx < spawnNumBins; bIdx++) {
          if (!centerBins.includes(bIdx)) outerBins.push(bIdx);
        }

        let chosenBin;
        if (isJackpot && outerBins.length > 0) {
          chosenBin = outerBins[Math.floor(Math.random() * outerBins.length)];
        } else {
          chosenBin = centerBins[Math.floor(Math.random() * centerBins.length)];
        }

        ballsRef.current.push({
          x: 180 + (Math.random() - 0.5) * 8,
          y: 15,
          vx: (Math.random() - 0.5) * 1.2,
          vy: 1.1,
          r: 5.5,
          wager: singleWager,
          targetBin: chosenBin,
          multipliers: spawnMultipliers
        });
        setActiveBallsCount(ballsRef.current.length + pendingDropsRef.current);
      }, i * 220);
    }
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
                <span>CIRCUIT PLINKO</span>
                <span className="text-[10px] bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 px-1.5 py-0.5 rounded-full font-bold">
                  {risk.toUpperCase()} • {numRows}R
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

        {/* Bounded Physics Canvas Pegboard */}
        <div className={`fintech-card rounded-2xl p-2 relative overflow-hidden flex-1 min-h-0 flex flex-col items-center justify-center transition-all duration-300 ${
          lastWin && lastWin.multiplier >= 2 ? 'border-[#A855F7]/80' :
          lastWin && lastWin.multiplier >= 1 ? 'border-[#10B981]/80' : ''
        }`}>
          <canvas
            ref={canvasRef}
            width={360}
            height={380}
            aria-label="Circuit Plinko physics pegboard canvas"
            className="h-full max-h-[38dvh] sm:max-h-[340px] w-auto max-w-full aspect-[360/380] relative z-10"
          />

          {lastWin && (
            <div className={`absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] tabular-nums-mono font-black border shadow-xl flex items-center gap-1 z-20 ${
              lastWin.multiplier >= 2
                ? 'bg-[#7C3AED]/90 border-[#A855F7] text-white animate-win-celebrate'
                : lastWin.multiplier >= 1
                ? 'bg-[#10B981]/90 border-emerald-300 text-slate-950 animate-pop-in'
                : 'bg-[#EF4444]/90 border-rose-400 text-white'
            }`}>
              {lastWin.multiplier >= 1 && <Sparkles className="w-3 h-3 animate-spin" />}
              <span>{lastWin.multiplier}x (+₹{lastWin.amount})</span>
            </div>
          )}
        </div>

        {/* Compact Controls Panel */}
        <div className="fintech-card rounded-2xl p-3 space-y-2 shrink-0">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'low', label: 'Low • 10x' },
              { id: 'medium', label: 'Med • 50x' },
              { id: 'high', label: 'High • 100x' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                disabled={activeBallsCount > 0}
                onClick={() => {
                  sounds.playClick();
                  setRisk(r.id);
                }}
                className={`py-1.5 px-1 rounded-xl text-[11px] font-bold transition text-center disabled:opacity-50 ${
                  risk === r.id
                    ? 'bg-[#10B981] text-slate-950 font-black'
                    : 'bg-[#121726] border border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-5">
              <input
                id="plinko-bet-input"
                type="number"
                aria-label="Bet per ball in INR"
                min="10"
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                className="fintech-input py-1.5 text-sm font-black tabular-nums-mono"
              />
            </div>
            <div className="col-span-7 grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setBallCount(cnt);
                  }}
                  className={`py-2 rounded-xl text-xs tabular-nums-mono font-bold transition ${
                    ballCount === cnt
                      ? 'bg-[#7C3AED] text-white font-black'
                      : 'bg-[#121726] border border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {cnt}×
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleDropBalls}
            className="btn-success w-full py-2.5 rounded-xl text-sm font-black tracking-wide flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>DROP BALLS (₹{Number(betAmount) * ballCount})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
