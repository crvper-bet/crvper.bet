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
  const ripplesRef = useRef([]);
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
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Deep 3D board vignette background
      const boardGrad = ctx.createRadialGradient(w / 2, 42, 18, w / 2, h / 2, h * 0.72);
      boardGrad.addColorStop(0, '#16243d');
      boardGrad.addColorStop(0.55, '#0b1323');
      boardGrad.addColorStop(1, '#060a14');
      ctx.fillStyle = boardGrad;
      ctx.fillRect(0, 0, w, h);

      const startY = 38;
      const rowSpacing = (h - 88) / numRows;

      // Subtle guide slots leading down to bins
      const binWidth = (w - 20) / numBins;
      const binY = h - 36;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 1; i < numBins; i++) {
        const lx = 10 + i * binWidth;
        ctx.beginPath();
        ctx.moveTo(lx, binY - 12);
        ctx.lineTo(lx, binY);
        ctx.stroke();
      }

      // Draw 3D Pegs (Metallic brushed chrome with drop shadow & specular glint)
      const pegs = [];
      for (let r = 0; r < numRows; r++) {
        const count = r + 3;
        const maxSpacing = Math.min(28, (w - 44) / Math.max(1, numRows + 1));
        const totalRowWidth = (count - 1) * maxSpacing;
        const startX = (w - totalRowWidth) / 2;
        const y = startY + r * rowSpacing;

        for (let c = 0; c < count; c++) {
          const x = startX + c * maxSpacing;
          pegs.push({ x, y, r: 4.2 });

          // Contact shadow under peg
          ctx.beginPath();
          ctx.arc(x, y + 2.2, 4.3, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.fill();

          // Metallic peg body with 3D radial shading
          const pegGrad = ctx.createRadialGradient(x - 1.4, y - 1.5, 0.5, x, y, 4.5);
          pegGrad.addColorStop(0, '#f8fafc');
          pegGrad.addColorStop(0.4, '#cbd5e1');
          pegGrad.addColorStop(0.78, '#475569');
          pegGrad.addColorStop(1, '#1e293b');
          ctx.beginPath();
          ctx.arc(x, y, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = pegGrad;
          ctx.fill();

          // Subtle rim stroke for crisp figure-ground contrast
          ctx.lineWidth = 0.7;
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
          ctx.stroke();
        }
      }

      // Render peg impact ripple rings
      const ripples = ripplesRef.current;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 0.9;
        rp.alpha -= 0.06;
        if (rp.alpha <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${rp.alpha})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Draw Multiplier Bins (high-contrast bevel caps, green semantic wins)
      multipliers.forEach((mult, i) => {
        const x = 10 + i * binWidth;
        const isEdge = i === 0 || i === numBins - 1;
        const topColor = isEdge
          ? '#059669'
          : mult >= 2
          ? '#0f766e'
          : mult >= 1
          ? '#16a34a'
          : '#dc2626';
        const botColor = isEdge
          ? '#064e3b'
          : mult >= 2
          ? '#134e4a'
          : mult >= 1
          ? '#14532d'
          : '#7f1d1d';

        const binGrad = ctx.createLinearGradient(x, binY, x, binY + 29);
        binGrad.addColorStop(0, topColor);
        binGrad.addColorStop(1, botColor);

        ctx.fillStyle = binGrad;
        ctx.beginPath();
        ctx.roundRect(x + 1.2, binY, binWidth - 2.4, 29, 6);
        ctx.fill();

        // Top glossy edge highlight
        ctx.strokeStyle = isEdge ? 'rgba(110, 231, 183, 0.85)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${numBins >= 13 ? '8.5' : '10'}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`${mult}x`, x + binWidth / 2, binY + 18.5);
      });

      // Update Balls with 3D lighting, rim glow, and smooth trail
      const currentBalls = ballsRef.current;
      for (let i = currentBalls.length - 1; i >= 0; i--) {
        const b = currentBalls[i];

        if (!b.trail) b.trail = [];
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 7) b.trail.shift();

        // Gravitational acceleration
        b.vy += 0.24;

        // Controlled center magnetic steering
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
            const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * 0.62;
            const push = (Math.random() - 0.5) * 0.72;

            b.vx = Math.cos(angle + push) * (speed + 0.32);
            b.vy = Math.abs(Math.sin(angle)) * speed + 0.55;

            b.x = peg.x + Math.cos(angle) * (b.r + peg.r + 0.6);
            b.y = peg.y + Math.sin(angle) * (b.r + peg.r + 0.6);

            ripplesRef.current.push({ x: peg.x, y: peg.y, r: peg.r + 1, alpha: 0.8 });
            sounds.playPeg();
          }
        });

        // Left/Right Wall Bounces
        if (b.x - b.r < 10) {
          b.x = 10 + b.r;
          b.vx = Math.abs(b.vx) * 0.72;
        } else if (b.x + b.r > w - 10) {
          b.x = w - 10 - b.r;
          b.vx = -Math.abs(b.vx) * 0.72;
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

        // Subtle glowing motion trail
        b.trail.forEach((pt, tIdx) => {
          const ratio = (tIdx + 1) / b.trail.length;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, b.r * (0.45 + ratio * 0.4), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 90, 95, ${ratio * 0.24})`;
          ctx.fill();
        });

        // 3D Glossy Crimson-Coral Sphere (high contrast against brushed-chrome pegs)
        ctx.save();
        ctx.shadowColor = 'rgba(255, 90, 95, 0.72)';
        ctx.shadowBlur = 10;
        const ballGrad = ctx.createRadialGradient(b.x - 2.2, b.y - 2.4, 0.8, b.x, b.y, b.r + 0.6);
        ballGrad.addColorStop(0, '#ffe4e6');
        ballGrad.addColorStop(0.28, '#ff5a5f');
        ballGrad.addColorStop(0.75, '#dc2626');
        ballGrad.addColorStop(1, '#7f1d1d');
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = ballGrad;
        ctx.fill();
        ctx.restore();

        // Crisp rim highlight & specular dot
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(254, 226, 226, 0.65)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(b.x - 2.1, b.y - 2.2, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.fill();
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
              <h1 className="text-base sm:text-lg font-black text-white flex items-center gap-1.5 flex-wrap">
                <span>PLINKO</span>
                <span className="text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-400/40 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                  {risk.toUpperCase()} • {numRows}R
                </span>
              </h1>
              <p className="text-[11px] text-slate-300 truncate">3D drop into multiplier bins</p>
            </div>
          </div>

          <div className="bg-[#081512] border border-emerald-500/50 rounded-xl px-3 py-1.5 text-right shrink-0">
            <span className="text-[10px] text-emerald-300/90 block font-bold uppercase leading-tight">Wallet</span>
            <span className="text-sm sm:text-base font-black tabular-nums text-emerald-400 leading-tight block">
              ₹{user ? Number(user.walletBalance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
            </span>
          </div>
        </div>

        {/* Physics Canvas Pegboard */}
        <div className={`fintech-card rounded-3xl p-2.5 sm:p-3 relative overflow-hidden flex flex-col items-center transition-all duration-300 ${
          lastWin && lastWin.multiplier >= 1 ? 'border-emerald-400/80 shadow-emerald-900/40' : ''
        }`}>
          <canvas
            ref={canvasRef}
            width={360}
            height={380}
            aria-label="Circuit Plinko physics pegboard canvas"
            className="w-full max-w-[360px] aspect-[360/380] h-auto relative z-10 rounded-2xl border border-slate-700/60"
          />

          {lastWin && (
            <div className={`absolute top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs tabular-nums font-black border-2 shadow-xl flex items-center gap-1.5 z-20 whitespace-nowrap ${
              lastWin.multiplier >= 1
                ? 'bg-[#09291d]/95 border-emerald-400 text-emerald-200 animate-pop-in shadow-emerald-600/40'
                : 'bg-rose-950/95 border-rose-400/70 text-rose-200'
            }`}>
              {lastWin.multiplier >= 1 && <Sparkles className="w-3.5 h-3.5 text-emerald-300" />}
              <span>{lastWin.multiplier}× (+₹{Number(lastWin.amount).toFixed(2)})</span>
            </div>
          )}
        </div>

        {/* Controls Panel */}
        <div className="fintech-card rounded-3xl p-4 sm:p-5 space-y-3.5">
          {/* Risk Level Selector */}
          <div>
            <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider block mb-1.5">
              Risk Level &amp; Board Rows
            </span>
            <div className="grid grid-cols-3 gap-2">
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
                  className={`min-h-[44px] py-2 px-1 rounded-xl text-xs font-bold transition text-center disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                    risk === r.id
                      ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                      : 'bg-[#0b1220] border border-slate-600 text-slate-200 hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Swarm Mode / Ball Count */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                Multi-Drop Balls
              </span>
              <span className="text-xs tabular-nums font-bold text-emerald-400">
                {ballCount} {ballCount === 1 ? 'Ball' : 'Balls'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setBallCount(cnt);
                  }}
                  className={`min-h-[44px] py-1.5 rounded-xl text-xs tabular-nums font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                    ballCount === cnt
                      ? 'bg-emerald-600 text-white font-black border border-emerald-400'
                      : 'bg-[#0b1220] border border-slate-600 text-slate-200 hover:text-white'
                  }`}
                >
                  {cnt}×
                </button>
              ))}
            </div>
          </div>

          {/* Bet Input */}
          <div>
            <label htmlFor="plinko-bet-input" className="text-xs font-bold text-slate-200 uppercase tracking-wider block mb-1">
              Bet Per Ball (₹)
            </label>
            <input
              id="plinko-bet-input"
              type="number"
              min="10"
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              className="fintech-input min-h-[46px] text-base font-black tabular-nums"
            />
          </div>

          {/* Drop Button */}
          <button
            type="button"
            onClick={handleDropBalls}
            className="btn-success w-full min-h-[50px] py-3.5 rounded-2xl text-base font-black tracking-wide flex items-center justify-center gap-2"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>DROP BALLS (₹{Number(betAmount) * ballCount})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
