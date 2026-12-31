import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Info,
  Volume2,
  VolumeX,
  Plus,
  Zap,
  RotateCw,
  Square,
  Sparkles,
  ShieldCheck,
  X,
  AlertCircle,
  CheckCircle2,
  History
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import GameResultNotification, {
  useGameResultNotification
} from '../components/game/GameResultNotification.tsx';
import { TempleGemSymbol } from '../components/game/TempleGemsSymbols';
import {
  EXTRA_BET_MULTIPLIER,
  MULTIPLIER_VALUES,
  MULTIPLIER_WEIGHTS_EXTRA,
  MULTIPLIER_WEIGHTS_STANDARD,
  PAYLINES,
  STAKE_PRESETS,
  SYMBOL_IDS,
  SYMBOLS,
  TEMPLE_GEMS_NAME,
  computeExpectedMultiplier,
  getSymbolPayoutForDisplay,
  getTempleGemsHistory,
  getTotalBetCost,
  lockTempleGemsSpin,
  makeTempleGemsRoundId,
  randomSeedHex,
  reconcileTempleGemsSpins,
  settleTempleGemsSpin,
  sha256Hex
} from '../services/templeGemsEngine';

const INITIAL_GRID = [
  ['RUBY', 'EMERALD', 'AMETHYST'],
  ['EMERALD', 'WILD', 'RUBY'],
  ['SAPPHIRE', 'SAPPHIRE', 'EMERALD']
];

const INITIAL_MULT_REEL = [3, 5, 2];
const AUTO_COUNTS = [10, 25, 50, Infinity];

// Lightweight Web Audio API Synthesizer for Temple Gems 3X
class TempleGemsSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem('crvper_tg_muted_v1') === 'true';
    } catch {}
  }

  ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(next) {
    this.muted = Boolean(next);
    try {
      localStorage.setItem('crvper_tg_muted_v1', String(this.muted));
    } catch {}
  }

  tone(fStart, fEnd, dur, type = 'sine', gain = 0.08, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(fStart, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur);
    } catch {}
  }

  tick() {
    this.tone(620, 410, 0.025, 'triangle', 0.04);
  }

  reelStop(idx) {
    const base = 180 + idx * 55;
    this.tone(base, 95, 0.085, 'triangle', 0.11);
    if (idx === 3) {
      this.tone(540, 880, 0.12, 'sine', 0.08, 0.02);
    }
  }

  multChime(mult) {
    const boost = Math.min(800, mult * 48);
    this.tone(440 + boost * 0.4, 880 + boost * 0.5, 0.22, 'triangle', 0.11);
  }

  win(big = false) {
    const notes = big
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => this.tone(f, f * 1.015, big ? 0.24 : 0.17, 'triangle', 0.12, idx * 0.055));
  }
}

const synth = new TempleGemsSynth();

function formatInr(num) {
  return Number(num || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function getLastStake() {
  try {
    const v = Number(localStorage.getItem('crvper_tg_stake_v1'));
    if (STAKE_PRESETS.includes(v)) return v;
  } catch {}
  return 40;
}

export default function TempleGemsGame({ onBack, onGoToDeposit }) {
  const { user, refreshUser } = useAuth();
  const { notificationProps, notify } = useGameResultNotification();

  // State machine: IDLE -> VALIDATING_BET -> SPINNING -> REEL_SETTLING -> EVALUATING_WINS -> CELEBRATING -> AUTO_SPIN_DELAY -> IDLE
  const [phase, setPhase] = useState('IDLE');
  const [grid, setGrid] = useState(INITIAL_GRID);
  const [multReel, setMultReel] = useState(INITIAL_MULT_REEL);
  const [reelSpinning, setReelSpinning] = useState([false, false, false, false]); // [col0, col1, col2, multReel]
  const [reelBounced, setReelBounced] = useState([false, false, false, false]);
  const [winningCells, setWinningCells] = useState([]);
  const [winningLines, setWinningLines] = useState([]);
  const [displayWin, setDisplayWin] = useState(0);
  const [flyingMult, setFlyingMult] = useState(null);
  const [anticipation, setAnticipation] = useState(false);

  const [baseStake, setBaseStake] = useState(getLastStake);
  const [extraBet, setExtraBet] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [muted, setMuted] = useState(() => synth.muted);

  const [autoRemaining, setAutoRemaining] = useState(0);
  const [autoMenuOpen, setAutoMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [verifyRound, setVerifyRound] = useState(null);
  const [insufModal, setInsufModal] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [clientSeed, setClientSeed] = useState(() => randomSeedHex(8));
  const [nonce, setNonce] = useState(() => (user?.id ? getTempleGemsHistory(user.id, 1)[0]?.nonce + 1 || 1 : 1));
  const [serverSeedHash, setServerSeedHash] = useState(() => sha256Hex(randomSeedHex(16)));
  const [history, setHistory] = useState(() => (user?.id ? getTempleGemsHistory(user.id, 18) : []));
  const [particles, setParticles] = useState([]);

  const autoRef = useRef(0);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const timersRef = useRef([]);
  const spinTickIntervalRef = useRef(null);
  const countUpRafRef = useRef(null);

  const balance = Number(user?.walletBalance || 0);
  const totalBet = getTotalBetCost(baseStake, extraBet);
  const isBusy = phase !== 'IDLE' && phase !== 'AUTO_SPIN_DELAY';
  const expectedMult = useMemo(() => computeExpectedMultiplier(extraBet), [extraBet]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      if (spinTickIntervalRef.current) window.clearInterval(spinTickIntervalRef.current);
      if (countUpRafRef.current) cancelAnimationFrame(countUpRafRef.current);
    };
  }, []);

  // Reconnect recovery: settle any interrupted LOCKED rounds once on mount
  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    reconcileTempleGemsSpins(user.id, storage)
      .then((recs) => {
        if (!alive) return;
        if (recs.length > 0) {
          refreshUser?.();
          setHistory(getTempleGemsHistory(user.id, 18));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const schedule = (fn, ms) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  };

  const stopAutoSpin = () => {
    autoRef.current = 0;
    setAutoRemaining(0);
  };

  const spawnBurst = (count = 16) => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const items = Array.from({ length: count }, (_, i) => ({
      id: `${Date.now()}-${i}`,
      x: 15 + Math.random() * 70,
      y: 25 + Math.random() * 45,
      color: i % 2 === 0 ? '#22c55e' : '#f59e0b',
      size: 4 + (i % 4) * 2
    }));
    setParticles(items);
    schedule(() => setParticles([]), 950);
  };

  const animateWinCounter = (target) => {
    if (countUpRafRef.current) cancelAnimationFrame(countUpRafRef.current);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || target <= 0) {
      setDisplayWin(target);
      return;
    }
    const start = performance.now();
    const dur = Math.min(820, Math.max(360, target * 2.5));
    const step = (now) => {
      if (!mountedRef.current) return;
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayWin(Number((target * eased).toFixed(2)));
      if (p < 1) countUpRafRef.current = requestAnimationFrame(step);
      else setDisplayWin(target);
    };
    countUpRafRef.current = requestAnimationFrame(step);
  };

  const runSpin = async (overrideAutoRemaining) => {
    if (inFlightRef.current) return;
    if (!user?.id) {
      setErrorMsg('Please sign in to spin Temple Gems 3X.');
      stopAutoSpin();
      return;
    }

    inFlightRef.current = true;
    setErrorMsg('');
    setWinningCells([]);
    setWinningLines([]);
    setDisplayWin(0);
    setFlyingMult(null);
    setAnticipation(false);
    setPhase('VALIDATING_BET');

    const roundId = makeTempleGemsRoundId(nonce);
    let locked;
    try {
      locked = await lockTempleGemsSpin({
        idempotencyKey: roundId,
        userId: user.id,
        baseStakeInr: baseStake,
        extraBet,
        clientSeed,
        nonce,
        walletBalanceInr: Number(user.walletBalance || 0),
        storageAdapter: storage
      });
      refreshUser?.();
      setServerSeedHash(locked.serverSeedHash);
    } catch (err) {
      inFlightRef.current = false;
      setPhase('IDLE');
      stopAutoSpin();
      if (err?.code === 'INSUFFICIENT_BALANCE') {
        setInsufModal({ needed: totalBet, available: Number(user.walletBalance || 0) });
      } else {
        setErrorMsg(err?.message || 'Could not start spin.');
      }
      return;
    }

    const out = locked.outcome;
    setPhase('SPINNING');
    setReelSpinning([true, true, true, true]);
    setReelBounced([false, false, false, false]);

    // Rapid motion-blur scroll previews while reels spin
    if (spinTickIntervalRef.current) window.clearInterval(spinTickIntervalRef.current);
    spinTickIntervalRef.current = window.setInterval(() => {
      synth.tick();
      setGrid([
        [0, 1, 2].map(() => SYMBOL_IDS[Math.floor(Math.random() * SYMBOL_IDS.length)]),
        [0, 1, 2].map(() => SYMBOL_IDS[Math.floor(Math.random() * SYMBOL_IDS.length)]),
        [0, 1, 2].map(() => SYMBOL_IDS[Math.floor(Math.random() * SYMBOL_IDS.length)])
      ]);
      setMultReel([
        MULTIPLIER_VALUES[Math.floor(Math.random() * MULTIPLIER_VALUES.length)],
        MULTIPLIER_VALUES[Math.floor(Math.random() * MULTIPLIER_VALUES.length)],
        MULTIPLIER_VALUES[Math.floor(Math.random() * MULTIPLIER_VALUES.length)]
      ]);
    }, turbo ? 55 : 80);

    const stopTimes = turbo ? [180, 290, 410, 560] : [480, 760, 1060, 1460];

    const stopReel = (colIdx, ms) =>
      new Promise((resolve) => {
        schedule(() => {
          if (colIdx < 3) {
            setGrid((prev) => {
              const next = prev.map((c) => [...c]);
              next[colIdx] = out.grid[colIdx];
              return next;
            });
            if (colIdx === 2 && out.grid.flat().includes('WILD')) {
              setAnticipation(true);
            }
          } else {
            if (spinTickIntervalRef.current) {
              window.clearInterval(spinTickIntervalRef.current);
              spinTickIntervalRef.current = null;
            }
            setMultReel(out.multiplierReel);
            if (out.hasHighMult) {
              setAnticipation(true);
              synth.multChime(out.activeMultiplier);
            }
          }

          setPhase('REEL_SETTLING');
          setReelSpinning((prev) => prev.map((v, i) => (i === colIdx ? false : v)));
          setReelBounced((prev) => prev.map((v, i) => (i === colIdx ? true : v)));
          synth.reelStop(colIdx);
          schedule(
            () => setReelBounced((prev) => prev.map((v, i) => (i === colIdx ? false : v))),
            260
          );
          resolve();
        }, ms);
      });

    await Promise.all([
      stopReel(0, stopTimes[0]),
      stopReel(1, stopTimes[1]),
      stopReel(2, stopTimes[2]),
      stopReel(3, stopTimes[3])
    ]);

    setPhase('EVALUATING_WINS');
    const settled = await settleTempleGemsSpin({
      idempotencyKey: locked.idempotencyKey,
      storageAdapter: storage
    });
    refreshUser?.();
    setHistory(getTempleGemsHistory(user.id, 18));
    setNonce((n) => n + 1);

    if (out.payoutInr > 0) {
      setWinningCells(out.winningCells);
      setWinningLines(out.winningLines);
      setFlyingMult(`${out.activeMultiplier}×`);
      setPhase('CELEBRATING');
      animateWinCounter(out.payoutInr);
      const isBig = out.effectiveMultiplier >= 4 || out.payoutInr >= 250;
      synth.win(isBig);
      spawnBurst(isBig ? 24 : 12);

      if (isBig || out.hasWildWin) {
        notify({
          variant: 'green',
          title: out.hasHighMult ? `${out.activeMultiplier}× Temple Strike!` : 'Winning Spin!',
          periodLabel: `Round #${locked.nonce} • ${TEMPLE_GEMS_NAME}`,
          tags: [
            { label: `${out.activeMultiplier}× Reel`, tone: 'accent' },
            { label: `${out.winningLines.length} Line${out.winningLines.length > 1 ? 's' : ''}`, tone: 'surface' }
          ],
          betAmount: out.totalBetInr,
          multiplier: out.effectiveMultiplier,
          payoutAmount: out.payoutInr,
          summary: `₹${out.totalBetInr.toFixed(2)} + ₹${Math.max(0, out.profitInr).toFixed(2)} = ₹${out.payoutInr.toFixed(2)}`,
          durationMs: 2800
        });
      }

      await new Promise((r) => schedule(r, turbo ? 520 : 1250));
      setFlyingMult(null);
    }

    inFlightRef.current = false;

    // Handle Auto Spin continuation cleanly
    const remaining =
      typeof overrideAutoRemaining === 'number' ? overrideAutoRemaining : autoRef.current;
    if (remaining > 0) {
      const nextRem = remaining === Infinity ? Infinity : remaining - 1;
      autoRef.current = nextRem;
      setAutoRemaining(nextRem);
      if (nextRem > 0) {
        setPhase('AUTO_SPIN_DELAY');
        schedule(() => {
          if (autoRef.current > 0) {
            void runSpin(autoRef.current);
          } else {
            setPhase('IDLE');
          }
        }, turbo ? 260 : 540);
        return;
      }
    }

    setPhase('IDLE');
  };

  const handleStakePick = (amt) => {
    setBaseStake(amt);
    try {
      localStorage.setItem('crvper_tg_stake_v1', String(amt));
    } catch {}
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    synth.setMuted(next);
  };

  const startAutoSpin = (count) => {
    setAutoMenuOpen(false);
    autoRef.current = count;
    setAutoRemaining(count);
    if (!isBusy) {
      void runSpin(count);
    }
  };

  const activeWeightTable = extraBet ? MULTIPLIER_WEIGHTS_EXTRA : MULTIPLIER_WEIGHTS_STANDARD;

  return (
    <div className="min-h-[100dvh] w-full bg-[#07090d] text-slate-100 flex flex-col select-none pb-6">
      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 bg-[#07090d]/95 backdrop-blur-md border-b border-slate-800/80 px-3 py-2">
        <div className="max-w-[460px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                stopAutoSpin();
                onBack();
              }}
              aria-label="Back to lobby"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#0e131b] border border-slate-700/80 hover:border-emerald-400/60 flex items-center justify-center text-slate-100 shrink-0 transition active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-sm font-extrabold text-white tracking-tight leading-tight">
                  {TEMPLE_GEMS_NAME}
                </h1>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-extrabold text-emerald-300 whitespace-nowrap">
                  97.5% RTP
                </span>
              </div>
              <p className="text-[10px] text-amber-300/90 font-semibold">
                3×3 Grid • Multiplier Reel
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1.5 w-full shrink-0">
            <div className="flex items-center justify-between gap-2 flex-1 rounded-xl bg-[#0e131b] border border-slate-700/80 px-2.5 py-1 min-h-[40px]">
              <div className="text-left">
                <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block leading-none">
                  Balance
                </span>
                <span className="text-xs font-extrabold text-emerald-400 tabular-nums leading-tight block">
                  ₹{formatInr(balance)}
                </span>
              </div>
              {onGoToDeposit && (
                <button
                  type="button"
                  onClick={onGoToDeposit}
                  aria-label="Deposit funds"
                  className="w-7 h-7 rounded-lg bg-[#16a34a] hover:bg-[#22c55e] text-[#04140e] flex items-center justify-center transition active:scale-95"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#0e131b] border border-slate-700/80 flex items-center justify-center text-slate-200 hover:border-amber-400/50 transition"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
            </button>

            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="Paytable and rules"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#0e131b] border border-slate-700/80 flex items-center justify-center text-amber-300 hover:border-amber-400/50 transition"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Portrait Game Cabinet */}
      <main className="flex-1 w-full max-w-[460px] mx-auto px-3 pt-3 space-y-3">
        {/* Win Banner Strip / Anticipation Aura */}
        <div
          className={`relative rounded-3xl p-2.5 sm:p-3 border bg-gradient-to-b from-[#0f241c] via-[#0b1218] to-[#07090d] transition-all duration-300 overflow-hidden ${
            anticipation
              ? 'border-amber-400 shadow-[0_0_28px_rgba(234,179,8,0.32)] motion-safe:scale-[1.01]'
              : winningCells.length > 0
              ? 'border-[#22c55e] shadow-[0_0_26px_rgba(34,197,94,0.28)]'
              : 'border-amber-500/35 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)]'
          }`}
        >
          {/* Particle burst overlay */}
          {particles.length > 0 && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
              {particles.map((pt) => (
                <span
                  key={pt.id}
                  className="absolute rounded-full animate-ping"
                  style={{
                    left: `${pt.x}%`,
                    top: `${pt.y}%`,
                    width: pt.size,
                    height: pt.size,
                    backgroundColor: pt.color
                  }}
                />
              ))}
            </div>
          )}

          {/* Top Status Row inside Cabinet */}
          <div className="flex items-center justify-between mb-2 px-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isBusy ? 'bg-amber-400 animate-pulse' : 'bg-[#22c55e]'
                }`}
              />
              <span>{phase.replace(/_/g, ' ')}</span>
              <span className="text-slate-500 tabular-nums">• #{nonce}</span>
            </div>

            <div className="text-xs font-extrabold tabular-nums">
              {displayWin > 0 ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[#16a34a] text-white shadow-[0_0_12px_rgba(34,197,94,0.5)]">
                  WIN ₹{formatInr(displayWin)}
                </span>
              ) : (
                <span className="text-amber-300/90 text-[11px]">
                  5 Lines • Up to 15× Rail
                </span>
              )}
            </div>
          </div>

          {/* 3×3 Main Grid + Column 4 Multiplier Reel */}
          <div className="relative grid grid-cols-[1fr_1fr_1fr_0.78fr] gap-1.5 sm:gap-2 items-stretch">
            {/* Active Center Row Highlight Guide */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[-4px] top-1/3 bottom-1/3 rounded-xl border border-amber-400/50 bg-amber-400/[0.04] z-10"
            />

            {/* SVG Payline Highlight Overlay when winning */}
            {winningLines.length > 0 && (
              <svg
                aria-hidden="true"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-[78%] h-full z-20"
              >
                {winningLines.map((wl) => {
                  const yFor = (r) => (r === 0 ? 17 : r === 1 ? 50 : 83);
                  return (
                    <polyline
                      key={wl.id}
                      points={`17,${yFor(wl.rows[0])} 50,${yFor(wl.rows[1])} 83,${yFor(wl.rows[2])}`}
                      fill="none"
                      stroke="#22c55e"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.9"
                    />
                  );
                })}
              </svg>
            )}

            {/* Main 3 Columns (3×3 Symbols) */}
            {[0, 1, 2].map((col) => {
              const spinning = reelSpinning[col];
              const bounced = reelBounced[col];
              return (
                <div
                  key={col}
                  className={`rounded-2xl border p-1 space-y-1.5 bg-[#070b0f]/90 transition-transform duration-200 ${
                    spinning
                      ? 'border-emerald-400/50 blur-[1.2px]'
                      : bounced
                      ? 'border-amber-400/80 motion-safe:translate-y-1'
                      : 'border-slate-700/80'
                  }`}
                >
                  {[0, 1, 2].map((row) => {
                    const symId = grid[col][row];
                    const isWinCell = winningCells.includes(`${col}-${row}`);
                    return (
                      <div
                        key={row}
                        className={`relative aspect-square rounded-xl border flex items-center justify-center overflow-hidden transition-all duration-200 ${
                          isWinCell
                            ? 'bg-emerald-500/20 border-[#22c55e] shadow-[inset_0_0_14px_rgba(34,197,94,0.45)] motion-safe:scale-[1.04]'
                            : row === 1
                            ? 'bg-[#0e161b] border-amber-500/30'
                            : 'bg-[#0b1015] border-slate-800/90'
                        }`}
                      >
                        <TempleGemSymbol
                          symbolId={symId}
                          isWinning={isWinCell}
                          isWildHighlight={symId === 'WILD' && !spinning}
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Column 4: Multiplier Reel Rail (locked pixel-for-pixel to main 3 rows) */}
            <div
              className={`relative rounded-2xl border p-1 grid grid-rows-3 gap-1.5 bg-gradient-to-b from-[#1e1606] via-[#0d1216] to-[#1e1606] transition-transform duration-200 ${
                reelSpinning[3]
                  ? 'border-amber-400/75 blur-[1.1px]'
                  : reelBounced[3]
                  ? 'border-amber-300 motion-safe:translate-y-1'
                  : 'border-amber-500/60'
              }`}
            >
              {[0, 1, 2].map((row) => {
                const multVal = multReel[row];
                const isActive = row === 1;
                const isHigh = multVal >= 10;
                return (
                  <div
                    key={row}
                    className={`w-full h-full rounded-xl border flex flex-col items-center justify-center transition-all ${
                      isActive
                        ? isHigh
                          ? 'bg-gradient-to-b from-amber-400 to-amber-600 border-yellow-200 text-[#1b1002] shadow-[0_0_18px_rgba(234,179,8,0.65)] scale-[1.03]'
                          : 'bg-gradient-to-b from-[#1f2c1b] to-[#0f1d14] border-amber-400 text-amber-300 shadow-[inset_0_0_10px_rgba(234,179,8,0.35)]'
                        : 'bg-[#0b1015]/80 border-slate-800 text-slate-400 opacity-75'
                    }`}
                  >
                    <span className={`font-black tabular-nums leading-none ${isActive ? 'text-xl sm:text-2xl' : 'text-base'}`}>
                      {multVal}×
                    </span>
                    {isActive && (
                      <span className={`text-[8px] font-extrabold uppercase tracking-wider mt-0.5 ${isHigh ? 'text-[#2b1a02]' : 'text-emerald-400'}`}>
                        MULT
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Flying multiplier pop badge */}
              {flyingMult && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-8 top-1/2 -translate-y-1/2 z-30 px-2.5 py-1 rounded-full bg-amber-400 text-[#140d02] font-black text-sm shadow-[0_0_20px_rgba(234,179,8,0.8)] animate-bounce"
                >
                  {flyingMult}
                </div>
              )}
            </div>
          </div>

          {/* Winning Lines Breakdown Pill */}
          {winningLines.length > 0 && (
            <div className="mt-2.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-between text-[11px] text-emerald-100">
              <div className="flex items-center gap-1.5 font-bold min-w-0 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e] shrink-0" />
                <span className="truncate">
                  {winningLines.length} Line{winningLines.length > 1 ? 's' : ''} × {multReel[1]}× Reel
                </span>
              </div>
              <span className="font-black text-[#22c55e] tabular-nums shrink-0">
                +₹{formatInr(displayWin)}
              </span>
            </div>
          )}
        </div>

        {/* Inline Error Alert */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/15 border border-rose-500/45 px-3 py-2 flex items-center gap-2 text-xs font-semibold text-rose-100"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Controls Panel */}
        <section className="rounded-3xl bg-[#0e131b] border border-slate-800/90 p-3.5 space-y-3">
          {/* Extra Bet Toggle */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#07090d] border border-slate-800">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-xs font-extrabold text-white">Extra Bet Boost</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black">
                  +50%
                </span>
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                Avg Reel: {extraBet ? `${expectedMult.toFixed(2)}× (Boosted 3×–15×)` : `${expectedMult.toFixed(2)}× (Standard)`} • Total ₹{totalBet.toFixed(2)}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={extraBet}
              disabled={isBusy}
              onClick={() => setExtraBet((v) => !v)}
              className={`min-w-[54px] min-h-[32px] rounded-full p-1 transition flex items-center disabled:opacity-60 ${
                extraBet ? 'bg-amber-500 justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <span className="w-6 h-6 rounded-full bg-white shadow block" />
            </button>
          </div>

          {/* Stake Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
              <span className="uppercase tracking-wider">Base Stake (₹)</span>
              <span className="tabular-nums text-slate-300">
                Total Spin: <span className="text-amber-300 font-extrabold">₹{totalBet.toFixed(2)}</span>
                {extraBet && <span className="text-slate-500"> ({EXTRA_BET_MULTIPLIER}×)</span>}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {STAKE_PRESETS.map((amt) => {
                const active = baseStake === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleStakePick(amt)}
                    className={`min-h-[40px] rounded-xl text-[11px] font-extrabold tabular-nums border transition disabled:opacity-50 ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#07090d] border-slate-700/80 text-slate-300 hover:text-white'
                    }`}
                  >
                    ₹{amt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Action Bar: Turbo | SPIN | Auto Spin */}
          <div className="grid grid-cols-[auto_1fr_auto] gap-2 items-stretch">
            <button
              type="button"
              onClick={() => setTurbo((v) => !v)}
              aria-pressed={turbo}
              className={`min-w-[60px] min-h-[54px] px-2.5 rounded-2xl border flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold transition ${
                turbo
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-[#07090d] border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>TURBO</span>
            </button>

            {autoRemaining > 0 ? (
              <button
                type="button"
                onClick={stopAutoSpin}
                className="min-h-[54px] rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(225,29,72,0.4)] transition active:scale-[0.97]"
              >
                <Square className="w-4 h-4 fill-current" />
                <span className="tabular-nums">
                  STOP ({autoRemaining === Infinity ? '∞' : autoRemaining})
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void runSpin(0)}
                className="min-h-[54px] rounded-2xl bg-gradient-to-b from-[#22c55e] to-[#16a34a] hover:brightness-110 text-[#04140e] font-black text-base tracking-wide flex items-center justify-center gap-2 shadow-[0_10px_28px_-6px_rgba(34,197,94,0.65)] transition active:scale-[0.97] disabled:opacity-65"
              >
                <RotateCw className={`w-5 h-5 ${isBusy ? 'animate-spin' : ''}`} />
                <span>{isBusy ? 'SPINNING...' : `SPIN ₹${totalBet.toFixed(0)}`}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => (autoRemaining > 0 ? stopAutoSpin() : setAutoMenuOpen((v) => !v))}
              className={`min-w-[60px] min-h-[54px] px-2.5 rounded-2xl border flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold transition ${
                autoMenuOpen || autoRemaining > 0
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-[#07090d] border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              <RotateCw className="w-4 h-4" />
              <span>AUTO</span>
            </button>
          </div>

          {/* Auto Spin Count Selector */}
          {autoMenuOpen && (
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {AUTO_COUNTS.map((cnt) => (
                <button
                  key={String(cnt)}
                  type="button"
                  onClick={() => startAutoSpin(cnt)}
                  className="min-h-[40px] rounded-xl bg-[#07090d] border border-emerald-500/40 hover:bg-emerald-500/20 text-xs font-extrabold text-emerald-300 tabular-nums"
                >
                  {cnt === Infinity ? '∞ Spins' : `${cnt} Spins`}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Recent Spin History */}
        {history.length > 0 && (
          <section className="rounded-2xl bg-[#0e131b] border border-slate-800/90 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <h2 className="font-extrabold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                <History className="w-3.5 h-3.5 text-amber-400" />
                <span>Recent Spins</span>
              </h2>
              <span className="text-[10px] text-slate-400 tabular-nums">{history.length} saved</span>
            </div>
            <div className="divide-y divide-slate-800/80 max-h-52 overflow-y-auto">
              {history.slice(0, 8).map((item) => {
                const payout = Number(item.outcome?.payoutInr || 0);
                const won = payout > 0;
                return (
                  <div key={item.roundId} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-100 block truncate tabular-nums">
                        #{item.nonce} • {item.outcome?.activeMultiplier || 1}× Reel {item.extraBet ? '(Extra)' : ''}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums block truncate">
                        Bet ₹{item.totalBetInr.toFixed(2)} • {item.outcome?.winningLines?.length || 0} line win
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`font-extrabold tabular-nums ${won ? 'text-[#22c55e]' : 'text-slate-400'}`}>
                        {won ? `+₹${formatInr(payout)}` : `-₹${item.totalBetInr.toFixed(2)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setVerifyRound(item)}
                        className="px-2 py-1 rounded-lg bg-[#07090d] border border-slate-700 hover:border-amber-400/60 text-[10px] font-bold text-amber-300"
                      >
                        Verify
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Insufficient Balance Modal */}
      {insufModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-3xl bg-[#0e131b] border border-slate-700 p-5 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Insufficient Balance</h3>
              <p className="text-xs text-slate-300 mt-1 tabular-nums">
                You need <strong>₹{insufModal.needed.toFixed(2)}</strong> to spin, with{' '}
                <strong>₹{insufModal.available.toFixed(2)}</strong> available.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInsufModal(null)}
                className="min-h-[44px] rounded-xl bg-[#07090d] border border-slate-700 text-xs font-bold text-slate-200"
              >
                Lower Stake
              </button>
              <button
                type="button"
                onClick={() => {
                  setInsufModal(null);
                  onGoToDeposit?.();
                }}
                className="min-h-[44px] rounded-xl bg-[#16a34a] hover:bg-[#22c55e] text-white text-xs font-black"
              >
                + Deposit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paytable, Rules & Provably Fair Modal */}
      {(rulesOpen || verifyRound) && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl bg-[#0e131b] border border-slate-700 p-5 space-y-4 text-xs text-slate-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span>{verifyRound ? `Proof • Round #${verifyRound.nonce}` : `${TEMPLE_GEMS_NAME} Paytable & Rules`}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setRulesOpen(false);
                  setVerifyRound(null);
                }}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl bg-[#07090d] border border-slate-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {verifyRound ? (
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-[#07090d] border border-slate-800 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Server Seed Hash (SHA-256)</span>
                  <div className="font-mono text-[10px] break-all text-emerald-300">{verifyRound.serverSeedHash}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#07090d] border border-slate-800 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Revealed Server Seed</span>
                  <div className="font-mono text-[10px] break-all text-amber-300">{verifyRound.serverSeed}</div>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#07090d] border border-slate-800 tabular-nums">
                  <span className="text-slate-400">Client Seed / Nonce</span>
                  <span className="font-mono text-white">{verifyRound.clientSeed} • #{verifyRound.nonce}</span>
                </div>
                <div className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Hash Match:{' '}
                    {sha256Hex(verifyRound.serverSeed) === verifyRound.serverSeedHash ? 'VALID' : 'MISMATCH'}
                  </span>
                </div>
              </div>
            ) : (
              <>
                <p className="text-slate-300 leading-relaxed">
                  Match 3 symbols on any of the <strong>5 paylines</strong> (3 horizontal rows + 2 diagonals). The middle slot on the <strong>Column 4 Multiplier Reel</strong> multiplies every winning line. <strong>Golden Mask WILD</strong> substitutes for all gems and royals.
                </p>

                <div className="rounded-2xl bg-[#07090d] border border-slate-800 p-3 space-y-1.5">
                  <div className="text-[10px] uppercase font-bold tracking-wider text-amber-300 mb-1">
                    3-of-a-Kind Line Payout (× Base Stake, before Multiplier Reel)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                    {SYMBOL_IDS.map((id) => (
                      <div key={id} className="rounded-lg bg-[#0e131b] border border-slate-800 p-1.5 flex items-center justify-between">
                        <span className="font-bold text-white">{SYMBOLS[id].short}</span>
                        <span className="text-emerald-400 font-extrabold">{getSymbolPayoutForDisplay(id, extraBet)}×</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#07090d] border border-slate-800 p-3 space-y-1.5">
                  <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-300">
                    Column 4 Multiplier Weights ({extraBet ? 'Extra Bet Boosted' : 'Standard'})
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                    {activeWeightTable.map((w) => (
                      <div key={w.value} className="rounded-lg bg-[#0e131b] border border-slate-800 px-2 py-1 flex items-center justify-between">
                        <span className="font-extrabold text-amber-300">{w.value}×</span>
                        <span className="text-slate-300">{w.weight}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#07090d] border border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">Target RTP</span>
                    <span className="font-extrabold text-emerald-400 tabular-nums">97.5%</span>
                  </div>
                  <div>
                    <label htmlFor="tg-client-seed" className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Client Seed (Provably Fair)
                    </label>
                    <input
                      id="tg-client-seed"
                      type="text"
                      value={clientSeed}
                      onChange={(e) => setClientSeed(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#0e131b] border border-slate-700 font-mono text-xs text-white"
                    />
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 break-all">
                    Next Hash: {serverSeedHash}
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setRulesOpen(false);
                setVerifyRound(null);
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#16a34a] hover:bg-[#22c55e] text-white font-black"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <GameResultNotification {...notificationProps} />
    </div>
  );
}
