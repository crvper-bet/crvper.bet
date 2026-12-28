import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, History, Plus, Minus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import { sounds } from '../services/audio';
import { getLiveAviatorState, getAviatorHistory } from '../services/globalGameEngine';
import { AccessibleModal, showToast } from '../components/ui/DesignSystem';

export default function AviatorGame({ onBack }) {
  const { user, modifyBalance } = useAuth();

  // Global Synchronized State from Epoch
  const initial = getLiveAviatorState();
  const [gameState, setGameState] = useState(initial.gameState);
  const [multiplier, setMultiplier] = useState(initial.multiplier);
  const [crashPoint, setCrashPoint] = useState(initial.crashPoint);
  const [countdown, setCountdown] = useState(initial.countdown);
  const [currentRoundId, setCurrentRoundId] = useState(initial.roundId);

  // --- DUAL BET PANEL 1 STATE ---
  const [panel1Amount, setPanel1Amount] = useState('50');
  const [panel1AutoBet, setPanel1AutoBet] = useState(false);
  const [panel1AutoCashout, setPanel1AutoCashout] = useState(false);
  const [panel1AutoCashoutTarget, setPanel1AutoCashoutTarget] = useState('2.00');
  const [panel1ActiveBet, setPanel1ActiveBet] = useState(null); // { amount, cashedOut: false, winAmount: 0 }
  const [panel1QueuedBet, setPanel1QueuedBet] = useState(null);

  // --- DUAL BET PANEL 2 STATE ---
  const [panel2Amount, setPanel2Amount] = useState('100');
  const [panel2AutoBet, setPanel2AutoBet] = useState(false);
  const [panel2AutoCashout, setPanel2AutoCashout] = useState(false);
  const [panel2AutoCashoutTarget, setPanel2AutoCashoutTarget] = useState('1.50');
  const [panel2ActiveBet, setPanel2ActiveBet] = useState(null);
  const [panel2QueuedBet, setPanel2QueuedBet] = useState(null);

  // History strip — globally synchronized across all devices
  const [crashHistory, setCrashHistory] = useState(() => getAviatorHistory(10));

  const canvasRef = useRef(null);
  const requestRef = useRef(null);
  const particlesRef = useRef([]);
  const [activeMobilePanel, setActiveMobilePanel] = useState(1);
  const currentMultiplierRef = useRef(initial.multiplier);
  const crashPointRef = useRef(initial.crashPoint);
  const gameStateRef = useRef(initial.gameState);
  gameStateRef.current = gameState;

  const [showRulesModal, setShowRulesModal] = useState(false);



  // Persistent live refs so sync interval never resets on user bet changes
  const panel1ActiveBetRef = useRef(panel1ActiveBet);
  panel1ActiveBetRef.current = panel1ActiveBet;
  const panel2ActiveBetRef = useRef(panel2ActiveBet);
  panel2ActiveBetRef.current = panel2ActiveBet;
  const panel1AutoCashoutRef = useRef(panel1AutoCashout);
  panel1AutoCashoutRef.current = panel1AutoCashout;
  const panel2AutoCashoutRef = useRef(panel2AutoCashout);
  panel2AutoCashoutRef.current = panel2AutoCashout;
  const panel1AutoCashoutTargetRef = useRef(panel1AutoCashoutTarget);
  panel1AutoCashoutTargetRef.current = panel1AutoCashoutTarget;
  const panel2AutoCashoutTargetRef = useRef(panel2AutoCashoutTarget);
  panel2AutoCashoutTargetRef.current = panel2AutoCashoutTarget;
  const panel1QueuedBetRef = useRef(panel1QueuedBet);
  panel1QueuedBetRef.current = panel1QueuedBet;
  const panel2QueuedBetRef = useRef(panel2QueuedBet);
  panel2QueuedBetRef.current = panel2QueuedBet;
  const panel1AutoBetRef = useRef(panel1AutoBet);
  panel1AutoBetRef.current = panel1AutoBet;
  const panel2AutoBetRef = useRef(panel2AutoBet);
  panel2AutoBetRef.current = panel2AutoBet;
  const panel1AmountRef = useRef(panel1Amount);
  panel1AmountRef.current = panel1Amount;
  const panel2AmountRef = useRef(panel2Amount);
  panel2AmountRef.current = panel2Amount;

  // ── High-Precision Global Engine Sync Loop (Persistent, never resets on bet) ──
  useEffect(() => {
    let lastRoundId = initial.roundId;
    let lastState = initial.gameState;

    const syncInterval = setInterval(() => {
      const live = getLiveAviatorState();
      crashPointRef.current = live.crashPoint;
      setCrashPoint(live.crashPoint);
      setCurrentRoundId(live.roundId);

      // Round Transition (New round has arrived!)
      if (live.roundId !== lastRoundId) {
        lastRoundId = live.roundId;
        setCrashHistory(getAviatorHistory(10));
      }

      // Handle Game State Transitions
      if (live.gameState !== lastState) {
        lastState = live.gameState;
        setGameState(live.gameState);

        if (live.gameState === 'WAITING') {
          // Reset bets and process queues for new flight
          const freshUser = storage.getCurrentUser();

          // Panel 1 auto/queued placement
          const q1 = panel1QueuedBetRef.current;
          const a1 = panel1AutoBetRef.current;
          if (q1 || a1) {
            const betToPlace = q1 || Number(panel1AmountRef.current);
            if (freshUser && freshUser.walletBalance >= betToPlace && betToPlace >= 10) {
              modifyBalance(-betToPlace, 'Aviator Bet Panel 1');
              setPanel1ActiveBet({ amount: betToPlace, cashedOut: false });
            } else if (a1) {
              setPanel1AutoBet(false);
            }
            setPanel1QueuedBet(null);
          } else {
            setPanel1ActiveBet(null);
          }

          // Panel 2 auto/queued placement
          const q2 = panel2QueuedBetRef.current;
          const a2 = panel2AutoBetRef.current;
          if (q2 || a2) {
            const betToPlace = q2 || Number(panel2AmountRef.current);
            const freshAfterP1 = storage.getCurrentUser();
            if (freshAfterP1 && freshAfterP1.walletBalance >= betToPlace && betToPlace >= 10) {
              modifyBalance(-betToPlace, 'Aviator Bet Panel 2');
              setPanel2ActiveBet({ amount: betToPlace, cashedOut: false });
            } else if (a2) {
              setPanel2AutoBet(false);
            }
            setPanel2QueuedBet(null);
          } else {
            setPanel2ActiveBet(null);
          }
        } else if (live.gameState === 'CRASHED') {
          // Play crash sound ONLY if the player placed a bet and did not cash out
          const p1 = panel1ActiveBetRef.current;
          const p2 = panel2ActiveBetRef.current;
          const hasActiveLoss = Boolean((p1 && !p1.cashedOut) || (p2 && !p2.cashedOut));
          if (hasActiveLoss) {
            sounds.playLoss();
          }
          // Note: Spectators (no active bet) hear neither win nor lose sound!

          if (p1 && !p1.cashedOut) {
            setPanel1ActiveBet((prev) => (prev ? { ...prev, cashedOut: false, lost: true } : null));
          }
          if (p2 && !p2.cashedOut) {
            setPanel2ActiveBet((prev) => (prev ? { ...prev, cashedOut: false, lost: true } : null));
          }
        }
      }

      // Update Sub-second state
      if (live.gameState === 'WAITING') {
        setCountdown(live.countdown);
        setMultiplier(1.00);
        currentMultiplierRef.current = 1.00;
      } else if (live.gameState === 'FLYING') {
        setMultiplier(live.multiplier);
        currentMultiplierRef.current = live.multiplier;

        // Auto Cashout checks
        const p1 = panel1ActiveBetRef.current;
        if (
          p1 &&
          !p1.cashedOut &&
          panel1AutoCashoutRef.current &&
          panel1AutoCashoutTargetRef.current &&
          live.multiplier >= Number(panel1AutoCashoutTargetRef.current)
        ) {
          handleCashoutPanel(1, Number(panel1AutoCashoutTargetRef.current));
        }

        const p2 = panel2ActiveBetRef.current;
        if (
          p2 &&
          !p2.cashedOut &&
          panel2AutoCashoutRef.current &&
          panel2AutoCashoutTargetRef.current &&
          live.multiplier >= Number(panel2AutoCashoutTargetRef.current)
        ) {
          handleCashoutPanel(2, Number(panel2AutoCashoutTargetRef.current));
        }
      } else if (live.gameState === 'CRASHED') {
        setMultiplier(live.crashPoint);
        currentMultiplierRef.current = live.crashPoint;
      }
    }, 50);

    return () => clearInterval(syncInterval);
  }, []);

  // Canvas Drawing Animation Loop (High-DPI aware)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(320, Math.round((rect.width || 720) * dpr));
      const targetH = Math.max(160, Math.round((rect.height || 300) * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return dpr;
    };

    const animate = () => {
      const dpr = syncCanvasSize();
      const live = getLiveAviatorState();
      ctx.save();
      ctx.scale(dpr, dpr);
      drawPlaneScene(ctx, canvas.width / dpr, canvas.height / dpr, live.multiplier, live.elapsedFlight, live.gameState);
      ctx.restore();
      requestRef.current = requestAnimationFrame(animate);
    };

    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current);
  }, []);

  // Cashout for Panel 1 or Panel 2 (synchronously guard ref before React re-renders to prevent double credit)
  const handleCashoutPanel = (panelNumber, explicitMult = null) => {
    const multToAward = Number(Number(explicitMult || currentMultiplierRef.current).toFixed(2));

    const p1 = panel1ActiveBetRef.current;
    if (panelNumber === 1 && p1 && !p1.cashedOut && !p1.lost) {
      const winAmount = Number((p1.amount * multToAward).toFixed(2));
      const updatedP1 = { ...p1, cashedOut: true, cashoutMult: multToAward, winAmount };
      panel1ActiveBetRef.current = updatedP1;
      sounds.playWin();
      sounds.playCashout();
      modifyBalance(winAmount, `Aviator Cashout Panel 1 (${multToAward}x)`);
      setPanel1ActiveBet(updatedP1);
    }

    const p2 = panel2ActiveBetRef.current;
    if (panelNumber === 2 && p2 && !p2.cashedOut && !p2.lost) {
      const winAmount = Number((p2.amount * multToAward).toFixed(2));
      const updatedP2 = { ...p2, cashedOut: true, cashoutMult: multToAward, winAmount };
      panel2ActiveBetRef.current = updatedP2;
      sounds.playWin();
      sounds.playCashout();
      modifyBalance(winAmount, `Aviator Cashout Panel 2 (${multToAward}x)`);
      setPanel2ActiveBet(updatedP2);
    }
  };

  // Bet Click for Panel 1
  const handleBetClickPanel1 = () => {
    if (panel1ActiveBetRef.current && !panel1ActiveBetRef.current.cashedOut && !panel1ActiveBetRef.current.lost) return;
    if (panel1QueuedBetRef.current) return;

    const wager = Number(panel1Amount);
    if (isNaN(wager) || wager < 10) {
      showToast('Minimum bet amount is ₹10.', 'error');
      return;
    }

    const freshUser = storage.getCurrentUser();
    const currentBalance = freshUser ? Number(freshUser.walletBalance || 0) : 0;
    const panel2Queued = panel2QueuedBetRef.current ? Number(panel2QueuedBetRef.current) : 0;
    const availableForPanel1 = Math.max(0, currentBalance - panel2Queued);

    if (wager > availableForPanel1) {
      showToast(`Insufficient balance! Your total bets across both panels cannot exceed your wallet balance (₹${currentBalance.toFixed(2)}).`, 'error');
      return;
    }
    sounds.playClick();

    if (gameStateRef.current === 'WAITING') {
      modifyBalance(-wager, 'Aviator Bet Panel 1');
      const active = { amount: wager, cashedOut: false };
      panel1ActiveBetRef.current = active;
      setPanel1ActiveBet(active);
    } else {
      panel1QueuedBetRef.current = wager;
      setPanel1QueuedBet(wager);
    }
  };

  // Bet Click for Panel 2
  const handleBetClickPanel2 = () => {
    if (panel2ActiveBetRef.current && !panel2ActiveBetRef.current.cashedOut && !panel2ActiveBetRef.current.lost) return;
    if (panel2QueuedBetRef.current) return;

    const wager = Number(panel2Amount);
    if (isNaN(wager) || wager < 10) {
      showToast('Minimum bet amount is ₹10.', 'error');
      return;
    }

    const freshUser = storage.getCurrentUser();
    const currentBalance = freshUser ? Number(freshUser.walletBalance || 0) : 0;
    const panel1Queued = panel1QueuedBetRef.current ? Number(panel1QueuedBetRef.current) : 0;
    const availableForPanel2 = Math.max(0, currentBalance - panel1Queued);

    if (wager > availableForPanel2) {
      showToast(`Insufficient balance! Your total bets across both panels cannot exceed your wallet balance (₹${currentBalance.toFixed(2)}).`, 'error');
      return;
    }
    sounds.playClick();

    if (gameStateRef.current === 'WAITING') {
      modifyBalance(-wager, 'Aviator Bet Panel 2');
      const active = { amount: wager, cashedOut: false };
      panel2ActiveBetRef.current = active;
      setPanel2ActiveBet(active);
    } else {
      panel2QueuedBetRef.current = wager;
      setPanel2QueuedBet(wager);
    }
  };

  // High-DPI 2D Animated Jet Rendering with Banking Tilt, Thruster Particles & Glowing Trajectory
  const drawPlaneScene = (ctx, w, h, mult, elapsed, state = 'FLYING') => {
    ctx.clearRect(0, 0, w, h);

    // Subtle Radar Grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (state === 'WAITING') {
      particlesRef.current = [];
      return;
    }

    const progress = Math.min(1, Math.max(0, elapsed / 8.5));
    const floatWobble = Math.sin(elapsed * 4.5) * 3.5;
    const originX = 20;
    const originY = h - 22;
    const planeX = originX + (w - 64) * Math.min(0.9, progress * 0.95);
    const planeY = Math.max(26, Math.min(originY - 6, originY - (h - 60) * Math.pow(progress, 1.22) + floatWobble));

    const isCrashed = state === 'CRASHED';
    const curveColor = isCrashed ? '#EF4444' : '#10B981';

    // Glowing Curve Trail
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.quadraticCurveTo(w * 0.36, originY, planeX, planeY);
    ctx.strokeStyle = curveColor;
    ctx.lineWidth = 3;
    ctx.shadowColor = isCrashed ? 'rgba(239, 68, 68, 0.75)' : 'rgba(16, 185, 129, 0.85)';
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Gradient Fill Underneath Curve
    ctx.lineTo(planeX, originY);
    ctx.lineTo(originX, originY);
    const grad = ctx.createLinearGradient(0, planeY, 0, originY);
    grad.addColorStop(0, isCrashed ? 'rgba(239, 68, 68, 0.24)' : 'rgba(6, 182, 212, 0.22)');
    grad.addColorStop(0.55, isCrashed ? 'rgba(239, 68, 68, 0.08)' : 'rgba(16, 185, 129, 0.14)');
    grad.addColorStop(1, 'rgba(11, 14, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Thruster Exhaust Particles
    if (!isCrashed) {
      particlesRef.current.push({
        x: planeX - 14,
        y: planeY + 4,
        vx: -1.6 - Math.random() * 1.4,
        vy: 0.5 + (Math.random() - 0.5) * 0.9,
        life: 1,
        size: 1.5 + Math.random() * 2.2
      });
      if (particlesRef.current.length > 26) particlesRef.current.shift();
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.05;
        if (p.life > 0) {
          ctx.fillStyle = `rgba(245, 158, 11, ${p.life * 0.75})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Sleek Vector Aircraft with Banking Tilt
    ctx.save();
    ctx.translate(planeX, planeY);
    const bankTilt = isCrashed ? 0.45 : -0.34 + Math.sin(elapsed * 4.5) * 0.06;
    ctx.rotate(bankTilt);

    // Thruster Flame
    if (!isCrashed) {
      const flameLen = 10 + Math.random() * 8;
      const flameGrad = ctx.createLinearGradient(-14, 0, -14 - flameLen, 0);
      flameGrad.addColorStop(0, '#FEF08A');
      flameGrad.addColorStop(0.5, '#F59E0B');
      flameGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-13, -3);
      ctx.lineTo(-14 - flameLen, 0);
      ctx.lineTo(-13, 3);
      ctx.closePath();
      ctx.fill();
    }

    // Lower Wing
    ctx.fillStyle = '#5B21B6';
    ctx.beginPath();
    ctx.moveTo(4, 1);
    ctx.lineTo(-9, 16);
    ctx.lineTo(-3, 16);
    ctx.lineTo(10, 2);
    ctx.closePath();
    ctx.fill();

    // Fuselage
    const bodyGrad = ctx.createLinearGradient(-16, -6, 24, 6);
    bodyGrad.addColorStop(0, '#7C3AED');
    bodyGrad.addColorStop(0.6, '#EC4899');
    bodyGrad.addColorStop(1, '#F43F5E');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.quadraticCurveTo(14, -5, -12, -5);
    ctx.lineTo(-16, -2);
    ctx.lineTo(-16, 3);
    ctx.lineTo(-10, 5);
    ctx.quadraticCurveTo(12, 5, 24, 0);
    ctx.closePath();
    ctx.fill();

    // Upper Wing
    ctx.fillStyle = '#A855F7';
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.lineTo(-10, -17);
    ctx.lineTo(-4, -17);
    ctx.lineTo(8, -2);
    ctx.closePath();
    ctx.fill();

    // Tail Stabilizer
    ctx.fillStyle = '#06B6D4';
    ctx.beginPath();
    ctx.moveTo(-9, -3);
    ctx.lineTo(-16, -11);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-5, -3);
    ctx.closePath();
    ctx.fill();

    // Cockpit Canopy
    ctx.fillStyle = '#67E8F9';
    ctx.beginPath();
    ctx.ellipse(9, -1.5, 5.5, 2.1, -0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  const applyQuickChip = (panelNum, chip) => {
    const balance = Number(storage.getCurrentUser()?.walletBalance ?? user?.walletBalance ?? 0);
    const setter = panelNum === 1 ? setPanel1Amount : setPanel2Amount;
    setter((prev) => {
      const cur = Math.max(0, Number(prev) || 0);
      if (chip === '2x') return String(Math.min(Math.max(10, Math.floor(balance)), Math.max(10, Math.floor(cur * 2))));
      if (chip === 'MAX') return String(Math.max(10, Math.floor(balance)));
      return String(Math.max(10, cur + Number(chip)));
    });
  };

  const renderBetCard = (panelNum) => {
    const isP1 = panelNum === 1;
    const amount = isP1 ? panel1Amount : panel2Amount;
    const setAmount = isP1 ? setPanel1Amount : setPanel2Amount;
    const autoBet = isP1 ? panel1AutoBet : panel2AutoBet;
    const setAutoBet = isP1 ? setPanel1AutoBet : setPanel2AutoBet;
    const autoCashout = isP1 ? panel1AutoCashout : panel2AutoCashout;
    const setAutoCashout = isP1 ? setPanel1AutoCashout : setPanel2AutoCashout;
    const autoCashoutTarget = isP1 ? panel1AutoCashoutTarget : panel2AutoCashoutTarget;
    const setAutoCashoutTarget = isP1 ? setPanel1AutoCashoutTarget : setPanel2AutoCashoutTarget;
    const activeBet = isP1 ? panel1ActiveBet : panel2ActiveBet;
    const queuedBet = isP1 ? panel1QueuedBet : panel2QueuedBet;
    const handleBetClick = isP1 ? handleBetClickPanel1 : handleBetClickPanel2;

    return (
      <div className="fintech-card rounded-2xl p-3 space-y-2 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-white">
            <span className={`w-2 h-2 rounded-full ${isP1 ? 'bg-[#10B981]' : 'bg-[#06B6D4]'}`} />
            <span>Panel {panelNum}</span>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoBet(!autoBet)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border transition ${
                autoBet
                  ? 'bg-[#7C3AED]/25 border-[#7C3AED] text-white'
                  : 'bg-[#121726] border-white/10 text-slate-400'
              }`}
            >
              Auto Bet
            </button>
            <button
              type="button"
              onClick={() => setAutoCashout(!autoCashout)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border transition ${
                autoCashout
                  ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                  : 'bg-[#121726] border-white/10 text-slate-400'
              }`}
            >
              Auto Cash
            </button>
            {autoCashout && (
              <div className="flex items-center bg-[#121726] border border-white/10 rounded-lg px-1.5 py-0.5">
                <input
                  type="number"
                  aria-label={`Panel ${panelNum} auto cashout multiplier`}
                  step="0.1"
                  value={autoCashoutTarget}
                  onChange={(e) => setAutoCashoutTarget(e.target.value)}
                  className="w-11 bg-transparent text-[11px] tabular-nums-mono font-bold text-center text-[#10B981] focus:outline-none"
                />
                <span className="text-[11px] text-slate-400">x</span>
              </div>
            )}
          </div>
        </div>

        {/* Amount Stepper + Quick Chips */}
        <div className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-5 flex items-center bg-[#121726] border border-white/10 rounded-xl overflow-hidden focus-within:border-[#06B6D4]">
            <button
              type="button"
              aria-label={`Decrease Panel ${panelNum} bet`}
              onClick={() => setAmount((p) => String(Math.max(10, Number(p) - 10)))}
              className="px-2 py-2 text-slate-400 hover:text-white"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              aria-label={`Panel ${panelNum} bet amount`}
              min="10"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full text-center bg-transparent py-1.5 text-sm font-black text-white tabular-nums-mono focus:outline-none"
            />
            <button
              type="button"
              aria-label={`Increase Panel ${panelNum} bet`}
              onClick={() => setAmount((p) => String(Number(p) + 10))}
              className="px-2 py-2 text-slate-400 hover:text-white"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="col-span-7 grid grid-cols-5 gap-1">
            {[10, 50, 100, '2x', 'MAX'].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => applyQuickChip(panelNum, chip)}
                className="py-2 rounded-lg bg-[#121726] hover:bg-[#1E263D] border border-white/10 text-[11px] font-bold tabular-nums-mono text-slate-200 active:scale-95 transition"
              >
                {typeof chip === 'number' ? `+${chip}` : chip}
              </button>
            ))}
          </div>
        </div>

        {/* Action CTA */}
        <div>
          {gameState === 'FLYING' && activeBet && !activeBet.cashedOut ? (
            <button
              type="button"
              onClick={() => handleCashoutPanel(panelNum)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition active:scale-[0.97] flex items-center justify-center gap-2"
            >
              <span>CASH OUT</span>
              <span className="tabular-nums-mono">₹{(activeBet.amount * multiplier).toFixed(2)} ({multiplier.toFixed(2)}x)</span>
            </button>
          ) : gameState === 'FLYING' ? (
            <button
              type="button"
              onClick={handleBetClick}
              className={`w-full py-2.5 rounded-xl font-black text-xs transition active:scale-[0.97] flex items-center justify-center gap-2 ${
                queuedBet
                  ? 'bg-[#7C3AED]/25 border border-[#A855F7] text-purple-200'
                  : 'btn-danger'
              }`}
            >
              <span>{queuedBet ? 'QUEUED FOR NEXT' : 'BET (NEXT ROUND)'}</span>
              <span className="tabular-nums-mono">₹{queuedBet || amount}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleBetClick}
              disabled={activeBet !== null}
              className={`w-full py-2.5 rounded-xl font-black text-sm transition active:scale-[0.97] flex items-center justify-center gap-2 ${
                activeBet
                  ? 'bg-[#10B981]/15 border border-[#10B981]/60 text-[#10B981]'
                  : 'btn-success'
              }`}
            >
              <span>{activeBet ? 'BET PLACED ✓' : 'PLACE BET'}</span>
              <span className="tabular-nums-mono">₹{activeBet ? activeBet.amount : amount}</span>
            </button>
          )}
        </div>

        {activeBet && activeBet.cashedOut && (
          <div className="text-[11px] font-bold text-[#10B981] text-center tabular-nums-mono">
            ✓ Cashed Out +₹{activeBet.winAmount} ({activeBet.cashoutMult}x)
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="game-viewport-shell flex flex-col px-2.5 sm:px-4 pt-2 selection:bg-[#10B981] selection:text-black">
      <div className="max-w-5xl w-full mx-auto flex-1 min-h-0 flex flex-col gap-2">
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
                <h1 className="text-sm sm:text-base font-black text-white tracking-tight">AVIATOR</h1>
                <span className="text-[10px] bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 px-1.5 py-0.5 rounded-full font-bold">
                  LIVE
                </span>
                <span className="hidden xs:inline-block text-[10px] bg-[#121726] text-slate-400 border border-white/10 px-1.5 py-0.5 rounded-full tabular-nums-mono">
                  {currentRoundId}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setShowRulesModal(true);
              }}
              aria-label="View Aviator rules and provable fairness"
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

        {/* Single-Row Crash History Strip */}
        <div className="fintech-card rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto select-none no-scrollbar shrink-0">
          <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {crashHistory.map((mult, idx) => (
            <span
              key={idx}
              className={`px-2 py-0.5 rounded-lg text-[11px] tabular-nums-mono font-black shrink-0 ${
                mult < 2.0
                  ? 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30'
                  : mult < 10.0
                  ? 'bg-[#A855F7]/15 text-[#A855F7] border border-[#A855F7]/30'
                  : 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35'
              }`}
            >
              {mult.toFixed(2)}x
            </span>
          ))}
        </div>

        {/* Single-Screen Split: Top ~50% Stage / Bottom ~50% Betting Controls */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2.5">
          {/* Flight Stage */}
          <div className="flex-[1.05] min-h-[165px] lg:col-span-7 flex flex-col">
            <div className={`relative fintech-card rounded-2xl h-full overflow-hidden flex items-center justify-center transition-all duration-300 ${
              gameState === 'CRASHED' ? 'border-[#EF4444]/70 shadow-[0_0_28px_-8px_rgba(239,68,68,0.5)]' :
              gameState === 'FLYING' ? 'border-[#10B981]/35' : ''
            }`}>
              <canvas
                ref={canvasRef}
                aria-label="Aviator live multiplier trajectory canvas"
                className="absolute inset-0 w-full h-full"
              />

              {gameState === 'CRASHED' && (
                <div className="absolute inset-0 bg-[#EF4444]/15 animate-pulse pointer-events-none" />
              )}

              <div className="relative z-10 text-center select-none pointer-events-none px-4">
                {gameState === 'WAITING' ? (
                  <div className="animate-pop-in">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400 block mb-0.5">
                      NEXT FLIGHT IN
                    </span>
                    <span className="text-4xl sm:text-5xl font-black tabular-nums-mono text-white tracking-wider">
                      {countdown}s
                    </span>
                    <p className="text-[11px] text-[#06B6D4] font-bold mt-1.5 bg-[#121726]/90 px-3 py-0.5 rounded-full border border-white/10">
                      Place bets below before takeoff
                    </p>
                  </div>
                ) : gameState === 'FLYING' ? (
                  <span className={`text-5xl sm:text-6xl font-black tabular-nums-mono tracking-tight transition-colors duration-150 ${
                    multiplier >= 10.0
                      ? 'text-[#F59E0B] drop-shadow-[0_0_26px_rgba(245,158,11,0.85)]'
                      : multiplier >= 5.0
                      ? 'text-[#A855F7] drop-shadow-[0_0_24px_rgba(168,85,247,0.8)]'
                      : multiplier >= 2.0
                      ? 'text-[#10B981] drop-shadow-[0_0_22px_rgba(16,185,129,0.75)]'
                      : 'text-white drop-shadow-[0_0_16px_rgba(255,255,255,0.45)]'
                  }`}>
                    {multiplier.toFixed(2)}x
                  </span>
                ) : (
                  <div className="animate-bomb-shake">
                    <span className="text-[11px] font-black uppercase tracking-widest text-[#EF4444] block mb-0.5">
                      FLEW AWAY AT
                    </span>
                    <span className="text-4xl sm:text-5xl font-black tabular-nums-mono text-[#EF4444] drop-shadow-[0_0_24px_rgba(239,68,68,0.8)]">
                      {multiplier.toFixed(2)}x
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Betting Controls (Dual switcher on mobile for zero-scroll, side-by-side on desktop) */}
          <div className="lg:col-span-5 flex flex-col gap-2 shrink-0">
            <div className="grid grid-cols-2 gap-1.5 lg:hidden fintech-card p-1 rounded-xl">
              {[1, 2].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setActiveMobilePanel(num)}
                  className={`py-1.5 rounded-lg text-xs font-bold transition ${
                    activeMobilePanel === num
                      ? 'bg-[#7C3AED] text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Bet Panel {num}
                </button>
              ))}
            </div>

            <div className="lg:hidden">
              {renderBetCard(activeMobilePanel)}
            </div>
            <div className="hidden lg:flex lg:flex-col lg:gap-2.5">
              {renderBetCard(1)}
              {renderBetCard(2)}
            </div>
          </div>
        </div>

        {/* Game Rules & Provable Fairness Modal */}
        <AccessibleModal
          isOpen={showRulesModal}
          onClose={() => setShowRulesModal(false)}
          labelledBy="aviator-rules-title"
          backdropClassName="bg-black/80 backdrop-blur-sm"
          containerClassName="fintech-card border-slate-700 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto animate-modal-in"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2">
              <span className="text-xl">✈</span>
              <h3 id="aviator-rules-title" className="text-base font-black text-white">Aviator Rules &amp; Provable Fairness</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              aria-label="Close Aviator rules dialog"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
            >
              ✕
            </button>
          </div>

          <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
            <div className="p-3 rounded-2xl bg-[#0b1220] border border-slate-800">
              <h4 className="font-black text-rose-400 uppercase tracking-wider mb-1">How To Play</h4>
              <p>1. Place one or two bets before the round starts during the 5-second countdown.</p>
              <p>2. Watch the plane climb — the multiplier starts at 1.00x and increases exponentially.</p>
              <p>3. Hit <strong className="text-amber-400">Cash Out</strong> before the plane crashes to lock in your winnings.</p>
            </div>

            <div className="p-3 rounded-2xl bg-[#0b1220] border border-slate-800">
              <h4 className="font-black text-cyan-400 uppercase tracking-wider mb-1">Provable Fairness &amp; Synchronicity</h4>
              <p>Every round is generated deterministically using a cryptographic non-linear avalanche hash combined with synchronized global atomic UTC time. Outcomes are completely identical on every device across the world in real-time, mathematically unmanipulated, and protected from prediction.</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            className="btn-primary w-full py-3 rounded-xl font-black text-xs"
          >
            I Understand
          </button>
        </AccessibleModal>
      </div>
    </div>
  );
}
