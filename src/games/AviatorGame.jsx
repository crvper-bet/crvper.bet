import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ArrowLeft, Plus, Minus, Menu, X, History } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import { sounds } from '../services/audio';
import { getLiveAviatorState, getAviatorHistory } from '../services/globalGameEngine';
import { AccessibleModal, showToast } from '../components/ui/DesignSystem';

const QUICK_CHIPS = [100, 200, 500, 1000];

const SIM_BETS = [
  { user: 'd***1', bet: 1000, mult: 2.15, win: 2150 },
  { user: 'r***8', bet: 500, mult: 1.80, win: 900 },
  { user: 'k***4', bet: 2000, mult: 3.42, win: 6840 },
  { user: 'v***9', bet: 250, mult: 1.45, win: 362.5 },
  { user: 'a***3', bet: 1500, mult: 4.10, win: 6150 },
  { user: 'm***7', bet: 300, mult: 1.62, win: 486 }
];

function multiplierPillClass(m) {
  if (m < 2.0) return 'text-[#38BDF8] bg-[#162032] border-[#253650]';
  if (m < 10.0) return 'text-[#C084FC] bg-[#241634] border-[#422360]';
  return 'text-[#F472B6] bg-[#30152A] border-[#5B214D]';
}

export default function AviatorGame({ onBack, onGoToDeposit }) {
  const { user, modifyBalance } = useAuth();

  const initial = getLiveAviatorState();
  const [gameState, setGameState] = useState(initial.gameState);
  const [multiplier, setMultiplier] = useState(initial.multiplier);
  const [countdown, setCountdown] = useState(initial.countdown);
  const [currentRoundId, setCurrentRoundId] = useState(initial.roundId);

  // Panel 1
  const [panel1Mode, setPanel1Mode] = useState('bet'); // 'bet' | 'auto'
  const [panel1Amount, setPanel1Amount] = useState('100');
  const [panel1AutoBet, setPanel1AutoBet] = useState(false);
  const [panel1AutoCashout, setPanel1AutoCashout] = useState(false);
  const [panel1AutoCashoutTarget, setPanel1AutoCashoutTarget] = useState('2.00');
  const [panel1ActiveBet, setPanel1ActiveBet] = useState(null);
  const [panel1QueuedBet, setPanel1QueuedBet] = useState(null);

  // Panel 2
  const [panel2Mode, setPanel2Mode] = useState('bet'); // 'bet' | 'auto'
  const [panel2Amount, setPanel2Amount] = useState('100');
  const [panel2AutoBet, setPanel2AutoBet] = useState(false);
  const [panel2AutoCashout, setPanel2AutoCashout] = useState(false);
  const [panel2AutoCashoutTarget, setPanel2AutoCashoutTarget] = useState('1.50');
  const [panel2ActiveBet, setPanel2ActiveBet] = useState(null);
  const [panel2QueuedBet, setPanel2QueuedBet] = useState(null);

  const [crashHistory, setCrashHistory] = useState(() => getAviatorHistory(18));
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [betsTab, setBetsTab] = useState('all'); // 'all' | 'previous' | 'top'

  const canvasRef = useRef(null);
  const requestRef = useRef(null);
  const currentMultiplierRef = useRef(initial.multiplier);
  const gameStateRef = useRef(initial.gameState);
  gameStateRef.current = gameState;

  const panel1ActiveBetRef = useRef(panel1ActiveBet); panel1ActiveBetRef.current = panel1ActiveBet;
  const panel2ActiveBetRef = useRef(panel2ActiveBet); panel2ActiveBetRef.current = panel2ActiveBet;
  const panel1AutoCashoutRef = useRef(panel1AutoCashout); panel1AutoCashoutRef.current = panel1AutoCashout;
  const panel2AutoCashoutRef = useRef(panel2AutoCashout); panel2AutoCashoutRef.current = panel2AutoCashout;
  const panel1AutoCashoutTargetRef = useRef(panel1AutoCashoutTarget); panel1AutoCashoutTargetRef.current = panel1AutoCashoutTarget;
  const panel2AutoCashoutTargetRef = useRef(panel2AutoCashoutTarget); panel2AutoCashoutTargetRef.current = panel2AutoCashoutTarget;
  const panel1QueuedBetRef = useRef(panel1QueuedBet); panel1QueuedBetRef.current = panel1QueuedBet;
  const panel2QueuedBetRef = useRef(panel2QueuedBet); panel2QueuedBetRef.current = panel2QueuedBet;
  const panel1AutoBetRef = useRef(panel1AutoBet); panel1AutoBetRef.current = panel1AutoBet;
  const panel2AutoBetRef = useRef(panel2AutoBet); panel2AutoBetRef.current = panel2AutoBet;
  const panel1AmountRef = useRef(panel1Amount); panel1AmountRef.current = panel1Amount;
  const panel2AmountRef = useRef(panel2Amount); panel2AmountRef.current = panel2Amount;

  // Global Synchronized Loop
  useEffect(() => {
    let lastRoundId = initial.roundId;
    let lastState = initial.gameState;

    const syncInterval = setInterval(() => {
      const live = getLiveAviatorState();
      setCurrentRoundId(live.roundId);

      if (live.roundId !== lastRoundId) {
        lastRoundId = live.roundId;
        setCrashHistory(getAviatorHistory(18));
      }

      if (live.gameState !== lastState) {
        lastState = live.gameState;
        setGameState(live.gameState);

        if (live.gameState === 'WAITING') {
          const freshUser = storage.getCurrentUser();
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
          const p1 = panel1ActiveBetRef.current;
          const p2 = panel2ActiveBetRef.current;
          if ((p1 && !p1.cashedOut) || (p2 && !p2.cashedOut)) {
            sounds.playLoss();
          }
          if (p1 && !p1.cashedOut) {
            setPanel1ActiveBet((prev) => (prev ? { ...prev, cashedOut: false, lost: true } : null));
          }
          if (p2 && !p2.cashedOut) {
            setPanel2ActiveBet((prev) => (prev ? { ...prev, cashedOut: false, lost: true } : null));
          }
        }
      }

      if (live.gameState === 'WAITING') {
        setCountdown(live.countdown);
        setMultiplier(1.00);
        currentMultiplierRef.current = 1.00;
      } else if (live.gameState === 'FLYING') {
        setMultiplier(live.multiplier);
        currentMultiplierRef.current = live.multiplier;

        const p1 = panel1ActiveBetRef.current;
        if (
          p1 && !p1.cashedOut && panel1AutoCashoutRef.current &&
          panel1AutoCashoutTargetRef.current &&
          live.multiplier >= Number(panel1AutoCashoutTargetRef.current)
        ) {
          handleCashoutPanel(1, Number(panel1AutoCashoutTargetRef.current));
        }
        const p2 = panel2ActiveBetRef.current;
        if (
          p2 && !p2.cashedOut && panel2AutoCashoutRef.current &&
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

  // Dedicated dark Canvas with radial rays, crisp red aircraft, & glowing red trajectory curve
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const drawScene = (live) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle dark base
      ctx.fillStyle = '#0B0D12';
      ctx.fillRect(0, 0, w, h);

      // Rotating soft radial rays originating from bottom-left launch corner
      ctx.save();
      ctx.translate(0, h);
      const rayAngle = (Date.now() / 12000) % (Math.PI * 2);
      ctx.rotate(rayAngle);
      const rayCount = 16;
      for (let i = 0; i < rayCount; i++) {
        const a0 = (i * Math.PI * 2) / rayCount;
        const a1 = a0 + Math.PI / (rayCount * 1.9);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, Math.max(w, h) * 1.6, a0, a1);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.008)';
        ctx.fill();
      }
      ctx.restore();

      // Axis hairline guides
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(22, 12);
      ctx.lineTo(22, h - 22);
      ctx.lineTo(w - 14, h - 22);
      ctx.stroke();

      if (live.gameState === 'WAITING') {
        return;
      }

      const elapsed = Math.max(0, live.elapsedFlight || 0);
      const progress = Math.min(1, elapsed / 7.5);
      const bob = Math.sin(elapsed * 5.0) * 4;

      const startX = 22;
      const startY = h - 22;
      const endX = startX + (w - 92) * Math.min(0.94, progress * 0.96);
      const endY = Math.max(46, startY - (h - 86) * Math.pow(progress, 1.35) + bob);

      const flyAwayOffset = live.gameState === 'CRASHED' ? 220 : 0;
      const planeX = endX + flyAwayOffset;
      const planeY = endY - flyAwayOffset * 0.55;

      // Glowing Red Trajectory Fill & Curve (reference matched!)
      if (live.gameState === 'FLYING') {
        const ctrlX = startX + (endX - startX) * 0.52;
        const ctrlY = startY;

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        ctx.lineTo(endX, startY);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, endY, 0, startY);
        grad.addColorStop(0, 'rgba(229, 9, 57, 0.52)');
        grad.addColorStop(1, 'rgba(229, 9, 57, 0.06)');
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        ctx.strokeStyle = '#FF1E4D';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255, 30, 77, 0.85)';
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Crisp Red Aircraft Sprite with banking & exhaust glow
      if (live.gameState === 'FLYING') {
        ctx.save();
        ctx.translate(planeX, planeY);
        const tilt = -0.26 + Math.sin(elapsed * 5.0) * 0.045;
        ctx.rotate(tilt);

        // Soft red glow halo
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
        halo.addColorStop(0, 'rgba(255,30,77,0.45)');
        halo.addColorStop(1, 'rgba(255,30,77,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fill();

        // Spinning propeller blur
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        const propH = 11 + Math.sin(Date.now() * 0.09) * 3;
        ctx.beginPath();
        ctx.moveTo(28, -propH);
        ctx.lineTo(28, propH);
        ctx.stroke();

        // Red fuselage
        ctx.fillStyle = '#E50939';
        ctx.beginPath();
        ctx.moveTo(27, 0);
        ctx.quadraticCurveTo(10, -8, -14, -7);
        ctx.lineTo(-26, -16);
        ctx.lineTo(-21, -2);
        ctx.lineTo(-28, 3);
        ctx.lineTo(-18, 6);
        ctx.quadraticCurveTo(6, 9, 27, 2);
        ctx.closePath();
        ctx.fill();

        // Lower wing accent
        ctx.fillStyle = '#FF335C';
        ctx.beginPath();
        ctx.moveTo(10, 1);
        ctx.lineTo(-10, 14);
        ctx.lineTo(-16, 12);
        ctx.lineTo(-2, 1);
        ctx.closePath();
        ctx.fill();

        // Cockpit highlight
        ctx.fillStyle = '#FFE4E6';
        ctx.beginPath();
        ctx.moveTo(13, -3);
        ctx.quadraticCurveTo(7, -6, 1, -4);
        ctx.lineTo(3, -1);
        ctx.closePath();
        ctx.fill();

        // Subtle 'X' tail emblem
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-21, -9);
        ctx.lineTo(-15, -3);
        ctx.moveTo(-15, -9);
        ctx.lineTo(-21, -3);
        ctx.stroke();

        ctx.restore();
      }
    };

    const animate = () => {
      drawScene(getLiveAviatorState());
      requestRef.current = requestAnimationFrame(animate);
    };
    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current);
  }, []);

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
      showToast(`Cashed out Panel 1: +₹${winAmount.toFixed(2)} (${multToAward}x)`, 'success');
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
      showToast(`Cashed out Panel 2: +₹${winAmount.toFixed(2)} (${multToAward}x)`, 'success');
    }
  };

  const placePanelBet = (panelNumber) => {
    const activeRef = panelNumber === 1 ? panel1ActiveBetRef : panel2ActiveBetRef;
    const queuedRef = panelNumber === 1 ? panel1QueuedBetRef : panel2QueuedBetRef;
    const otherQueuedRef = panelNumber === 1 ? panel2QueuedBetRef : panel1QueuedBetRef;
    const amount = panelNumber === 1 ? panel1Amount : panel2Amount;
    const setActive = panelNumber === 1 ? setPanel1ActiveBet : setPanel2ActiveBet;
    const setQueued = panelNumber === 1 ? setPanel1QueuedBet : setPanel2QueuedBet;

    if (activeRef.current && !activeRef.current.cashedOut && !activeRef.current.lost) return;
    if (queuedRef.current) return;

    const wager = Number(amount);
    if (Number.isNaN(wager) || wager < 10) {
      showToast('Minimum bet amount is ₹10.', 'error');
      return;
    }

    const freshUser = storage.getCurrentUser();
    const currentBalance = freshUser ? Number(freshUser.walletBalance || 0) : 0;
    const otherQueued = otherQueuedRef.current ? Number(otherQueuedRef.current) : 0;
    if (wager > Math.max(0, currentBalance - otherQueued)) {
      showToast(`Insufficient balance (₹${currentBalance.toFixed(2)} available).`, 'error');
      return;
    }
    sounds.playClick();

    if (gameStateRef.current === 'WAITING') {
      modifyBalance(-wager, `Aviator Bet Panel ${panelNumber}`);
      const active = { amount: wager, cashedOut: false };
      activeRef.current = active;
      setActive(active);
    } else {
      queuedRef.current = wager;
      setQueued(wager);
    }
  };

  const topMultipliers = useMemo(
    () => [...crashHistory].sort((a, b) => b - a).slice(0, 8),
    [crashHistory]
  );

  const renderBetCard = (num) => {
    const isP1 = num === 1;
    const mode = isP1 ? panel1Mode : panel2Mode;
    const setMode = isP1 ? setPanel1Mode : setPanel2Mode;
    const amount = isP1 ? panel1Amount : panel2Amount;
    const setAmount = isP1 ? setPanel1Amount : setPanel2Amount;
    const autoBet = isP1 ? panel1AutoBet : panel2AutoBet;
    const setAutoBet = isP1 ? setPanel1AutoBet : setPanel2AutoBet;
    const autoCashout = isP1 ? panel1AutoCashout : panel2AutoCashout;
    const setAutoCashout = isP1 ? setPanel1AutoCashout : setPanel2AutoCashout;
    const autoTarget = isP1 ? panel1AutoCashoutTarget : panel2AutoCashoutTarget;
    const setAutoTarget = isP1 ? setPanel1AutoCashoutTarget : setPanel2AutoCashoutTarget;
    const activeBet = isP1 ? panel1ActiveBet : panel2ActiveBet;
    const queuedBet = isP1 ? panel1QueuedBet : panel2QueuedBet;

    return (
      <div className="bg-[#181A20] border border-white/10 rounded-2xl p-2.5 space-y-2">
        {/* Segmented Bet / Auto Toggle */}
        <div className="flex items-center justify-center">
          <div className="inline-flex bg-[#0E1015] border border-white/10 rounded-full p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMode('bet')}
              className={`px-5 py-1 rounded-full transition ${mode === 'bet' ? 'bg-[#2C303A] text-white' : 'text-slate-400'}`}
            >
              Bet
            </button>
            <button
              type="button"
              onClick={() => setMode('auto')}
              className={`px-5 py-1 rounded-full transition ${mode === 'auto' ? 'bg-[#2C303A] text-white' : 'text-slate-400'}`}
            >
              Auto
            </button>
          </div>
        </div>

        {/* Amount Stepper + Big Green CTA side-by-side (fits BOTH cards in initial viewport!) */}
        <div className="grid grid-cols-12 gap-2 items-stretch">
          <div className="col-span-6 space-y-1.5">
            <div className="flex items-center justify-between bg-[#0E1015] border border-white/12 rounded-full px-1 py-0.5">
              <button
                type="button"
                aria-label={`Decrease panel ${num} bet`}
                onClick={() => setAmount((p) => String(Math.max(10, Number(p) - 10)))}
                className="w-6 h-6 rounded-full bg-[#242832] text-slate-300 hover:text-white flex items-center justify-center"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                aria-label={`Panel ${num} bet amount`}
                min="10"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full min-w-0 text-center bg-transparent text-sm font-extrabold text-white tabular-nums focus:outline-none"
              />
              <button
                type="button"
                aria-label={`Increase panel ${num} bet`}
                onClick={() => setAmount((p) => String(Number(p) + 10))}
                className="w-6 h-6 rounded-full bg-[#242832] text-slate-300 hover:text-white flex items-center justify-center"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAmount(String(c))}
                  className="py-0.5 rounded-full bg-[#242832] hover:bg-[#313644] text-[11px] font-bold text-slate-300 tabular-nums"
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="col-span-6 flex">
            {gameState === 'FLYING' && activeBet && !activeBet.cashedOut ? (
              <button
                type="button"
                onClick={() => handleCashoutPanel(num)}
                className="w-full rounded-2xl bg-gradient-to-b from-[#F59E0B] to-[#D97706] hover:brightness-105 text-slate-950 font-black flex flex-col items-center justify-center shadow-[0_6px_18px_-4px_rgba(245,158,11,0.5)] active:scale-[0.98] transition"
              >
                <span className="text-sm leading-tight uppercase">Cash Out</span>
                <span className="text-base tabular-nums leading-tight">
                  ₹{(activeBet.amount * multiplier).toFixed(2)}
                </span>
              </button>
            ) : gameState === 'FLYING' ? (
              <button
                type="button"
                onClick={() => placePanelBet(num)}
                className={`w-full rounded-2xl font-extrabold flex flex-col items-center justify-center active:scale-[0.98] transition ${
                  queuedBet
                    ? 'bg-[#CB011A] border border-rose-300/40 text-white'
                    : 'bg-gradient-to-b from-[#28A909] to-[#1D8006] text-white shadow-[0_6px_16px_-4px_rgba(40,169,9,0.55)]'
                }`}
              >
                <span className="text-sm uppercase leading-tight">{queuedBet ? 'Waiting' : 'Bet'}</span>
                <span className="text-base tabular-nums leading-tight">
                  {Number(queuedBet || amount).toFixed(2)} INR
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={Boolean(activeBet)}
                onClick={() => placePanelBet(num)}
                className={`w-full rounded-2xl font-extrabold flex flex-col items-center justify-center active:scale-[0.98] transition ${
                  activeBet
                    ? 'bg-[#1D3B17] border border-emerald-500/40 text-emerald-300'
                    : 'bg-gradient-to-b from-[#28A909] to-[#1D8006] text-white shadow-[0_6px_16px_-4px_rgba(40,169,9,0.55)]'
                }`}
              >
                <span className="text-sm uppercase leading-tight">{activeBet ? 'Placed' : 'Bet'}</span>
                <span className="text-base tabular-nums leading-tight">
                  {Number(activeBet ? activeBet.amount : amount).toFixed(2)} INR
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Auto Controls Row (Progressive disclosure when Auto tab selected) */}
        {mode === 'auto' && (
          <div className="pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] animate-fade-in">
            <label className="flex items-center gap-1.5 text-slate-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={autoBet}
                onChange={(e) => setAutoBet(e.target.checked)}
                className="rounded border-slate-600 bg-[#0E1015] text-emerald-500"
              />
              <span>Auto Bet</span>
            </label>
            <div className="flex items-center gap-1.5">
              <label className="flex items-center gap-1 text-slate-300 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCashout}
                  onChange={(e) => setAutoCashout(e.target.checked)}
                  className="rounded border-slate-600 bg-[#0E1015] text-emerald-500"
                />
                <span>Auto Cashout</span>
              </label>
              <input
                type="number"
                step="0.1"
                disabled={!autoCashout}
                value={autoTarget}
                onChange={(e) => setAutoTarget(e.target.value)}
                className="w-14 bg-[#0E1015] border border-white/15 rounded-lg px-1.5 py-0.5 text-center text-emerald-400 font-bold tabular-nums disabled:opacity-40"
              />
            </div>
          </div>
        )}

        {activeBet?.cashedOut && (
          <div className="text-[11px] text-center font-bold text-emerald-400 tabular-nums">
            ✓ Cashed out +₹{activeBet.winAmount.toFixed(2)} ({activeBet.cashoutMult}x)
          </div>
        )}
      </div>
    );
  };

  const balance = Number(user?.walletBalance || 0);

  return (
    <div className="theme-dark min-h-[100dvh] bg-[#0B0D12] text-slate-100 pb-6">
      <div className="max-w-lg lg:max-w-5xl mx-auto px-2.5 pt-2 space-y-2">
        {/* Top Dark Header Bar (Back | Wallet Pill | + | Menu) */}
        <header className="flex items-center justify-between gap-2 bg-[#16181F] border border-white/10 rounded-full px-2.5 py-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => { sounds.playClick(); onBack(); }}
              aria-label="Back to Home"
              title="Back"
              className="p-1.5 rounded-full bg-[#242832] hover:bg-[#313644] text-slate-200 transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-base font-black italic text-[#E50939] tracking-tight truncate">
              Aviator
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5 bg-[#0E1015] border border-white/10 rounded-full px-2.5 py-1">
              <span className="text-xs font-extrabold text-[#28A909] tabular-nums">
                {balance.toFixed(2)}
              </span>
              <span className="text-[10px] font-bold text-slate-400">INR</span>
            </div>
            {onGoToDeposit && (
              <button
                type="button"
                onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
                aria-label="Deposit Funds"
                title="Deposit"
                className="w-7 h-7 rounded-full bg-[#28A909] text-white flex items-center justify-center hover:brightness-110 active:scale-95 transition"
              >
                <Plus className="w-4 h-4 stroke-[2.75]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              aria-label="Aviator Rules & Menu"
              title="Rules"
              className="w-7 h-7 rounded-full bg-[#242832] text-slate-200 flex items-center justify-center hover:bg-[#313644]"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Compact Past Multipliers Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5 py-0.5">
          {crashHistory.map((m, idx) => (
            <span
              key={idx}
              className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border shrink-0 tabular-nums ${multiplierPillClass(m)}`}
            >
              {m.toFixed(2)}x
            </span>
          ))}
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            aria-label="Round history"
            className="p-1 rounded-full bg-[#1C1F28] border border-white/10 text-slate-400 shrink-0"
          >
            <History className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Main Viewport Layout: Flight Canvas + Dual Bet Cards visible together on first load */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* Dark Flight Canvas Stage */}
          <div className="lg:col-span-7">
            <div className="relative bg-[#0B0D12] border border-white/10 rounded-2xl overflow-hidden aspect-[16/10] sm:aspect-[16/9] lg:aspect-auto lg:h-full lg:min-h-[320px] flex items-center justify-center">
              <canvas
                ref={canvasRef}
                width={640}
                height={340}
                aria-label="Aviator live flight multiplier canvas"
                className="w-full h-full block"
              />

              {/* Centered Multiplier / Countdown / Flew Away */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none px-4">
                {gameState === 'WAITING' ? (
                  <div className="text-center animate-pop-in space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-rose-400 block">
                      Waiting for next round
                    </span>
                    <div className="text-4xl font-black text-white tabular-nums">
                      {countdown}s
                    </div>
                    <div className="w-32 h-1.5 rounded-full bg-white/10 overflow-hidden mx-auto">
                      <div className="h-full bg-[#E50939] animate-pulse w-2/3" />
                    </div>
                  </div>
                ) : gameState === 'FLYING' ? (
                  <div className="text-5xl sm:text-6xl font-black text-white tracking-tight tabular-nums drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
                    {multiplier.toFixed(2)}x
                  </div>
                ) : (
                  <div className="text-center animate-bomb-shake">
                    <span className="text-sm font-extrabold uppercase tracking-wider text-white/90 block">
                      Flew Away!
                    </span>
                    <div className="text-5xl sm:text-6xl font-black text-[#E50939] tabular-nums drop-shadow-[0_0_24px_rgba(229,9,57,0.7)]">
                      {multiplier.toFixed(2)}x
                    </div>
                  </div>
                )}
              </div>

              <span className="absolute top-2 right-2.5 text-[10px] font-bold text-slate-500 tabular-nums">
                {currentRoundId}
              </span>
            </div>
          </div>

          {/* Dual Bet / Auto Cards */}
          <div className="lg:col-span-5 space-y-2">
            {renderBetCard(1)}
            {renderBetCard(2)}
          </div>
        </div>

        {/* Below-the-fold: All Bets / Previous / Top */}
        <div className="pt-2 space-y-2">
          <div className="flex justify-center">
            <div className="inline-flex bg-[#16181F] border border-white/10 rounded-full p-1 text-xs font-bold">
              {[
                { id: 'all', label: 'All Bets' },
                { id: 'previous', label: 'Previous' },
                { id: 'top', label: 'Top' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBetsTab(t.id)}
                  className={`px-4 py-1 rounded-full transition ${
                    betsTab === t.id ? 'bg-[#2C303A] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#16181F] border border-white/10 rounded-2xl p-3">
            {betsTab === 'all' && (
              <div className="space-y-1.5 text-xs">
                <div className="grid grid-cols-4 text-[10px] text-slate-500 font-bold uppercase px-2 pb-1">
                  <span>Player</span>
                  <span className="text-right">Bet INR</span>
                  <span className="text-center">X</span>
                  <span className="text-right">Win INR</span>
                </div>
                {SIM_BETS.map((b, i) => (
                  <div key={i} className="grid grid-cols-4 items-center px-2 py-1.5 rounded-xl bg-[#0E1015] border border-white/5 tabular-nums">
                    <span className="font-semibold text-slate-300">{b.user}</span>
                    <span className="text-right text-slate-200 font-bold">{b.bet.toFixed(0)}</span>
                    <span className="text-center">
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${multiplierPillClass(b.mult)}`}>
                        {b.mult.toFixed(2)}x
                      </span>
                    </span>
                    <span className="text-right text-[#28A909] font-extrabold">{b.win.toFixed(0)}</span>
                  </div>
                ))}
              </div>
            )}

            {betsTab === 'previous' && (
              <div className="flex flex-wrap gap-1.5">
                {crashHistory.map((m, i) => (
                  <span key={i} className={`px-2.5 py-1 rounded-full text-xs font-extrabold border tabular-nums ${multiplierPillClass(m)}`}>
                    {m.toFixed(2)}x
                  </span>
                ))}
              </div>
            )}

            {betsTab === 'top' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {topMultipliers.map((m, i) => (
                  <div key={i} className="bg-[#0E1015] border border-white/10 rounded-xl p-2.5 text-center">
                    <span className="text-[10px] text-slate-500 font-bold block">#{i + 1}</span>
                    <span className="text-base font-black text-[#F472B6] tabular-nums">{m.toFixed(2)}x</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      <AccessibleModal
        isOpen={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        labelledBy="aviator-rules-title"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        containerClassName="theme-dark bg-[#181A20] border border-white/15 rounded-3xl p-5 max-w-md w-full space-y-3 text-slate-200 animate-modal-in"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <h3 id="aviator-rules-title" className="text-base font-extrabold text-white">
            Aviator Rules &amp; Fairness
          </h3>
          <button type="button" onClick={() => setShowRulesModal(false)} aria-label="Close rules" className="p-1 rounded-lg text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
          <p>1. Place bets on Panel 1 and/or Panel 2 before takeoff or queue for the next flight.</p>
          <p>2. Tap <strong>Cash Out</strong> before the red plane flies away to lock your multiplier.</p>
          <p>3. Switch to <strong>Auto</strong> inside either bet card for Auto Bet and Auto Cashout targets.</p>
        </div>
        <button type="button" onClick={() => setShowRulesModal(false)} className="w-full py-2.5 rounded-xl bg-[#28A909] text-white font-bold text-sm">
          Play Now
        </button>
      </AccessibleModal>
    </div>
  );
}
