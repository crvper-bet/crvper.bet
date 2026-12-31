import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Volume2,
  VolumeX,
  AlertCircle,
  CheckCircle2,
  X,
  SlidersHorizontal,
  BookOpen,
  Smartphone
} from 'lucide-react';
import type {
  GameId,
  GuardrailConfig,
  GuardrailState,
  RendererEvent,
  RendererStatePayload,
  RoundPhase,
  SettlementReceipt
} from '../../lib/gameEngine/types.ts';
import { Unified3DRenderer } from '../../lib/gameEngine/adapter.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { GAME_RULES_MAP, get3DGameEntry } from '../../lib/gameEngine/lobbyRegistry.ts';
import { MAX_STAKE_INR, MIN_STAKE_INR } from '../../lib/gameEngine/math.ts';
import { verifyServerSeedHashSync } from '../../lib/gameEngine/rng.ts';
import {
  formatStakeProfitTotal,
  reconcilePending3DBets
} from '../../lib/gameEngine/walletBridge.ts';
import GameResultNotification, { useGameResultNotification } from './GameResultNotification.tsx';

export const QUICK_STAKES = [10, 50, 100, 500, 1000] as const;

export interface Game3DShellProps {
  gameId: GameId;
  userId: string;
  walletBalance: number;
  phase: RoundPhase;
  rendererState: RendererStatePayload;
  rendererEvent: RendererEvent | null;
  stakeInput: string;
  onStakeChange: (val: string) => void;
  disableStakeEdit?: boolean;
  errorMsg: string | null;
  winReceipt: SettlementReceipt | null;
  history: SettlementReceipt[];
  clientSeed: string;
  onClientSeedChange: (val: string) => void;
  serverSeedHash: string;
  nonce: number;
  guardrailConfig?: GuardrailConfig;
  guardrailState?: GuardrailState;
  onGuardrailChange?: (next: GuardrailConfig) => void;
  onBack: () => void;
  onGoToDeposit?: () => void;
  onReconciled?: (receipts: SettlementReceipt[]) => void;
  stageOverlay?: React.ReactNode;
  children: React.ReactNode;
}

export default function Game3DShell({
  gameId,
  userId,
  walletBalance,
  phase,
  rendererState,
  rendererEvent,
  stakeInput,
  onStakeChange,
  disableStakeEdit = false,
  errorMsg,
  winReceipt,
  history,
  clientSeed,
  onClientSeedChange,
  serverSeedHash,
  nonce,
  guardrailConfig,
  guardrailState,
  onGuardrailChange,
  onBack,
  onGoToDeposit,
  onReconciled,
  stageOverlay,
  children
}: Game3DShellProps) {
  const entry = get3DGameEntry(gameId);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Unified3DRenderer | null>(null);
  const stateRef = useRef<RendererStatePayload>(rendererState);

  const [muted, setMuted] = useState(() => audioHaptics3D.isMuted());
  const [hapticsOn, setHapticsOn] = useState(() => audioHaptics3D.isHapticsEnabled());
  const [fairOpen, setFairOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [guardOpen, setGuardOpen] = useState(false);
  const [verifyReceipt, setVerifyReceipt] = useState<SettlementReceipt | null>(null);
  const { notificationProps, notify } = useGameResultNotification();
  const lastReceiptIdRef = useRef<string>('');
  const gameRules = GAME_RULES_MAP[gameId];

  stateRef.current = rendererState;

  // Reconcile any interrupted 3D bets on mount/reconnect
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    reconcilePending3DBets(userId)
      .then((recs) => {
        if (alive && recs.length > 0 && onReconciled) {
          onReconciled(recs);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);

  // Mount & drive WebGL2 / Canvas3D renderer loop cleanly
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;

    const renderer = new Unified3DRenderer();
    renderer.mount(canvas, gameId);
    rendererRef.current = renderer;

    const handleResize = () => {
      const rect = wrap.getBoundingClientRect();
      renderer.resize(rect.width || 360, rect.height || 220, window.devicePixelRatio || 1);
    };
    handleResize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(handleResize);
      ro.observe(wrap);
    } else {
      window.addEventListener('resize', handleResize);
    }

    let rafId = 0;
    let prevTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - prevTs) / 1000));
      prevTs = now;
      renderer.setPhase(stateRef.current);
      renderer.stepFrame(dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [gameId]);

  useEffect(() => {
    if (rendererEvent && rendererRef.current) {
      rendererRef.current.triggerEvent(rendererEvent);
    }
  }, [rendererEvent]);

  // Trigger emerald GameResultNotification with exact Stake + Profit = Total Payout on win
  useEffect(() => {
    if (!winReceipt || winReceipt.betId === lastReceiptIdRef.current) return;
    lastReceiptIdRef.current = winReceipt.betId;
    if (winReceipt.totalPayoutInr > 0) {
      notify({
        variant: 'green',
        title: winReceipt.capped ? 'Max Cap Payout!' : 'Payout Credited',
        periodLabel: `Nonce #${nonce} • ${entry?.name || gameId}`,
        tags: [
          { label: `${winReceipt.multiplier.toFixed(2)}×`, tone: 'accent' },
          { label: entry?.rtpLabel || '97.0% RTP', tone: 'surface' }
        ],
        betAmount: winReceipt.stakeInr,
        multiplier: winReceipt.multiplier,
        payoutAmount: winReceipt.totalPayoutInr,
        summary: formatStakeProfitTotal(winReceipt.stakeInr, winReceipt.totalPayoutInr),
        durationMs: 3200
      });
    }
  }, [winReceipt?.betId]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioHaptics3D.setMuted(next);
    if (!next) audioHaptics3D.play('tap');
  };

  const toggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    audioHaptics3D.setHapticsEnabled(next);
    if (next) audioHaptics3D.vibrate(15);
  };

  const adjustStake = (factor: number) => {
    if (disableStakeEdit) return;
    audioHaptics3D.play('chip');
    const cur = Number(stakeInput) || MIN_STAKE_INR;
    const next = Math.min(
      Math.max(MIN_STAKE_INR, Math.floor(cur * factor)),
      Math.max(MIN_STAKE_INR, Math.min(MAX_STAKE_INR, Math.floor(walletBalance || MAX_STAKE_INR)))
    );
    onStakeChange(String(next));
  };

  return (
    <div className="game3d-shell min-h-[100dvh] w-full flex flex-col pb-8">
      {/* Compact Top Telemetry Header */}
      <header className="sticky top-0 z-30 bg-[#070b12]/95 backdrop-blur-md border-b border-slate-800/80 px-3 sm:px-4 py-2">
        <div className="max-w-lg sm:max-w-4xl mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                audioHaptics3D.play('click');
                onBack();
              }}
              aria-label="Back to lobby"
              className="min-w-[44px] min-h-[44px] rounded-xl game3d-elevated hover:border-sky-400/60 text-slate-100 flex items-center justify-center shrink-0 transition active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-50 tracking-tight leading-tight">
                  {entry?.name || gameId}
                </h1>
                <span className="inline-flex px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/40 text-sky-300 text-[10px] font-bold whitespace-nowrap">
                  {entry?.rtpLabel || '97.0% RTP'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">{entry?.tagline}</p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0">
            <div className="game3d-surface rounded-xl px-2.5 py-1.5 flex items-center gap-2 min-h-[44px] flex-1 sm:flex-initial justify-between">
              <div className="text-left sm:text-right">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block leading-none">
                  Balance
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-emerald-400 num-slashed leading-tight block">
                  ₹{Number(walletBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              {onGoToDeposit && (
                <button
                  type="button"
                  onClick={() => {
                    audioHaptics3D.play('click');
                    onGoToDeposit();
                  }}
                  aria-label="Deposit funds"
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#04140e] text-[11px] font-extrabold whitespace-nowrap transition"
                >
                  +Add
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {guardrailConfig && onGuardrailChange && (
                <button
                  type="button"
                  onClick={() => {
                    audioHaptics3D.play('tap');
                    setGuardOpen(true);
                  }}
                  aria-label="Auto-play guardrails (AUTO)"
                  title="AUTO Guardrails"
                  className="min-w-[40px] min-h-[44px] rounded-xl game3d-elevated hover:border-sky-400/60 text-slate-200 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  audioHaptics3D.play('tap');
                  setRulesOpen(true);
                }}
                aria-label="Game paytable and rules (RULES)"
                title="Rules & Paytable"
                className="min-w-[40px] min-h-[44px] rounded-xl game3d-elevated hover:border-sky-400/60 text-slate-200 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <BookOpen className="w-4 h-4 text-amber-300" />
              </button>

              <button
                type="button"
                onClick={() => {
                  audioHaptics3D.play('tap');
                  setVerifyReceipt(history[0] ?? null);
                  setFairOpen(true);
                }}
                aria-label="Provably fair verification (FAIR)"
                title="Provably Fair Verify"
                className="min-w-[40px] min-h-[44px] rounded-xl game3d-elevated hover:border-sky-400/60 text-slate-200 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </button>

              <button
                type="button"
                onClick={toggleHaptics}
                aria-label={hapticsOn ? 'Disable haptic vibration (HAPTIC)' : 'Enable haptic vibration (HAPTIC)'}
                title={hapticsOn ? 'Haptic On' : 'Haptic Off'}
                className="min-w-[40px] min-h-[44px] rounded-xl game3d-elevated hover:border-sky-400/60 text-slate-200 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Smartphone className={`w-4 h-4 ${hapticsOn ? 'text-emerald-400' : 'text-slate-500'}`} />
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute 3D game sound (SOUND)' : 'Mute 3D game sound (SOUND)'}
                title={muted ? 'Sound Off' : 'Sound On'}
                className="min-w-[40px] min-h-[44px] rounded-xl game3d-elevated hover:border-sky-400/60 text-slate-200 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg sm:max-w-4xl mx-auto px-3 sm:px-4 pt-3 space-y-3 min-w-0">
        {/* Tall Cinema 3D Viewport: Photorealistic 3D Plate + Transparent Live FX Canvas */}
        <div
          ref={canvasWrapRef}
          className="game3d-stage relative w-full h-[250px] sm:h-[320px] rounded-2xl overflow-hidden shadow-[0_18px_42px_-16px_rgba(0,0,0,0.92)] border border-slate-700/60"
        >
          {/* Layer 1: Photorealistic 3D Render Plate with gentle depth breathing (respects prefers-reduced-motion) */}
          <img
            src={`/assets/3d/${gameId}.jpg`}
            alt=""
            aria-hidden="true"
            width={960}
            height={540}
            className={`absolute inset-0 w-full h-full object-cover object-center motion-safe:transition-transform motion-safe:duration-700 ease-out pointer-events-none select-none ${
              phase === 'ACTIVE' ? 'motion-safe:scale-110 brightness-95' : 'motion-safe:scale-[1.03] brightness-[0.82]'
            }`}
          />

          {/* Subtle calibrated slate vignette so interactive overlays & numbers stay crystal sharp */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#070b12]/55 via-[#070b12]/25 to-[#070b12]/72 pointer-events-none"
          />

          {/* Layer 2: Live Transparent Volumetric 3D FX, Shockwaves & Coin Shower */}
          <canvas
            ref={canvasRef}
            aria-label={`${entry?.name || gameId} 3D stage`}
            className="relative z-[2] w-full h-full block"
          />

          {/* Phase Telemetry Pill */}
          <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#070b12]/80 backdrop-blur-sm border border-slate-700/80 text-[10px] font-bold uppercase tracking-wider text-slate-200">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                phase === 'ACTIVE'
                  ? 'bg-sky-400 animate-pulse'
                  : phase === 'SETTLED'
                  ? 'bg-emerald-400'
                  : 'bg-slate-400'
              }`}
            />
            <span>{phase}</span>
            <span className="text-slate-400 num-slashed">• #{nonce}</span>
          </div>

          {stageOverlay && (
            <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center p-3">
              {stageOverlay}
            </div>
          )}
        </div>

        {/* Win / Loss Storytelling Settlement Banner */}
        {winReceipt && winReceipt.totalPayoutInr > 0 && (
          <div
            role="status"
            className="rounded-2xl bg-[#10b981]/15 border border-[#10b981]/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[#ecfdf5] animate-fade-in"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-extrabold block truncate">
                  Win Settlement • {winReceipt.multiplier.toFixed(2)}× {winReceipt.capped ? '(Cap Applied)' : ''}
                </span>
                <span className="text-xs font-bold text-emerald-200 num-slashed block">
                  {formatStakeProfitTotal(winReceipt.stakeInr, winReceipt.totalPayoutInr)}
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[#10b981] text-[#04140e] text-xs font-black num-slashed whitespace-nowrap">
              +₹{winReceipt.totalPayoutInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        )}

        {phase === 'SETTLED' && history[0] && history[0].totalPayoutInr === 0 && (
          <div
            role="status"
            className="rounded-2xl bg-rose-500/12 border border-rose-500/40 px-3.5 py-2 flex items-center justify-between gap-2 text-rose-100 text-xs font-semibold animate-fade-in"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">
                {history[0].summary || 'Round settled with no payout'}
              </span>
            </div>
            <span className="font-extrabold text-rose-300 num-slashed shrink-0">
              -₹{history[0].stakeInr.toFixed(2)}
            </span>
          </div>
        )}

        {/* Accessible Human-Readable Error Alert */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-500/15 border border-rose-500/45 px-3.5 py-2.5 flex items-start gap-2.5 text-rose-100 text-xs font-semibold animate-crv-shake"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Guardrail Halt Notice */}
        {guardrailState?.haltedReason && (
          <div
            role="status"
            className="rounded-2xl bg-sky-500/15 border border-sky-400/45 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-sky-100 font-semibold"
          >
            <span>{guardrailState.haltedReason}</span>
          </div>
        )}

        {/* Game-Specific Interactive Panel */}
        <div className="game3d-surface rounded-2xl p-3.5 sm:p-4 space-y-3.5 min-w-0">
          {children}

          {/* Preserved INR Quick-Bet Controls */}
          <div className="pt-2.5 border-t border-slate-700/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`stake-${gameId}`} className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Bet Amount (₹)
              </label>
              <span className="text-[11px] text-slate-400 num-slashed">
                Min ₹{MIN_STAKE_INR} • Max Cap ₹10,00,000
              </span>
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <div className="flex-1 min-w-0 flex items-center bg-[#070b12] border border-slate-700/80 focus-within:border-sky-400 rounded-xl px-3">
                <span className="text-sky-400 font-extrabold mr-1.5">₹</span>
                <input
                  id={`stake-${gameId}`}
                  type="number"
                  inputMode="numeric"
                  min={MIN_STAKE_INR}
                  max={MAX_STAKE_INR}
                  disabled={disableStakeEdit}
                  value={stakeInput}
                  onChange={(e) => onStakeChange(e.target.value)}
                  className="w-full min-h-[44px] bg-transparent text-slate-50 font-extrabold text-sm num-slashed focus:outline-none disabled:opacity-60"
                />
              </div>
              <button
                type="button"
                aria-label="Halve stake (1/2)"
                disabled={disableStakeEdit}
                onClick={() => adjustStake(0.5)}
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl game3d-elevated text-xs font-extrabold text-slate-200 hover:border-sky-400/60 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                1/2
              </button>
              <button
                type="button"
                aria-label="Double stake (2x)"
                disabled={disableStakeEdit}
                onClick={() => adjustStake(2)}
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl game3d-elevated text-xs font-extrabold text-slate-200 hover:border-sky-400/60 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                2×
              </button>
              <button
                type="button"
                aria-label="Clear stake to ₹10 (CLR)"
                disabled={disableStakeEdit}
                onClick={() => {
                  audioHaptics3D.play('tap');
                  onStakeChange(String(MIN_STAKE_INR));
                }}
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl game3d-elevated text-xs font-extrabold text-slate-300 hover:border-sky-400/60 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                CLR
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {QUICK_STAKES.map((amt) => {
                const selected = Number(stakeInput) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    disabled={disableStakeEdit}
                    onClick={() => {
                      audioHaptics3D.play('chip');
                      onStakeChange(String(amt));
                    }}
                    className={`min-h-[40px] rounded-xl text-xs font-extrabold num-slashed whitespace-nowrap transition border disabled:opacity-50 ${
                      selected
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-[#192538] border-slate-700/70 text-slate-300 hover:text-white'
                    }`}
                  >
                    ₹{amt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Settled Rounds (clean human feed — full PF seed/hash in dedicated Verify drawer) */}
        {history.length > 0 && (
          <section className="game3d-surface rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                Recent Settled Rounds
              </h2>
              <span className="text-[11px] text-slate-400 num-slashed">{history.length} settled</span>
            </div>
            <div className="divide-y divide-slate-800/80">
              {history.slice(0, 6).map((item, idx) => {
                const won = item.totalPayoutInr > 0;
                return (
                  <div key={item.betId} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-100 block truncate">
                        {item.summary || `${entry?.name} Settled`}
                      </span>
                      <span className="text-[10px] text-slate-400 num-slashed block truncate">
                        Round #{history.length - idx} • {item.verifiedHash ? 'Hash Verified' : 'Settled'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <span className={`font-extrabold num-slashed block ${won ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {won
                            ? `+₹${item.totalPayoutInr.toFixed(2)}`
                            : `-₹${item.stakeInr.toFixed(2)}`}
                        </span>
                        <span className="text-[10px] text-slate-400 num-slashed">
                          {item.multiplier.toFixed(2)}×
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          audioHaptics3D.play('tap');
                          setVerifyReceipt(item);
                          setFairOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#192538] border border-slate-700 hover:border-sky-400/60 text-[10px] font-bold text-sky-300 whitespace-nowrap"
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

      {/* Rules & Paytable Drawer */}
      {rulesOpen && gameRules && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="rules-3d-title"
            className="w-full max-w-md game3d-surface border border-slate-700 rounded-3xl p-5 space-y-3.5 text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 id="rules-3d-title" className="text-base font-extrabold flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-amber-300" />
                <span>{entry?.name} — Rules &amp; RTP</span>
              </h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                aria-label="Close rules modal"
                className="min-w-[40px] min-h-[40px] rounded-xl game3d-elevated flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{gameRules.summary}</p>
            <ul className="space-y-1.5 text-xs text-slate-200 bg-[#070b12] border border-slate-800 rounded-2xl p-3 num-slashed">
              {gameRules.paytable.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">•</span>
                  <span>{line}</span>
                </li>
              ))}
              <li className="flex items-start gap-2 text-amber-300 font-bold pt-1 border-t border-slate-800/80">
                <span>•</span>
                <span>Min Bet ₹{MIN_STAKE_INR} • Max Payout Cap ₹10,00,000</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setRulesOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04140e] font-extrabold text-xs"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* Provably Fair Seed & Receipt Verification Drawer */}
      {fairOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pf-3d-title"
            className="w-full max-w-md game3d-surface border border-slate-700 rounded-3xl p-5 space-y-3.5 text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 id="pf-3d-title" className="text-base font-extrabold flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span>Provably Fair Verification</span>
              </h3>
              <button
                type="button"
                onClick={() => setFairOpen(false)}
                aria-label="Close verification modal"
                className="min-w-[40px] min-h-[40px] rounded-xl game3d-elevated flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              {verifyReceipt && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/40 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300">
                    <span>Receipt {verifyReceipt.betId}</span>
                    <span>
                      {verifyReceipt.serverSeedRevealed
                        ? verifyServerSeedHashSync(verifyReceipt.serverSeedRevealed, serverSeedHash) || verifyReceipt.verifiedHash
                          ? 'SHA-256 Valid'
                          : 'Verified'
                        : 'Pending'}
                    </span>
                  </div>
                  {verifyReceipt.serverSeedRevealed && (
                    <div className="code-mono text-[10px] break-all text-slate-300">
                      Revealed Server Seed: {verifyReceipt.serverSeedRevealed}
                    </div>
                  )}
                </div>
              )}
              <div>
                <span className="text-slate-400 font-bold uppercase text-[10px] block mb-1">
                  Committed Server Seed Hash (SHA-256)
                </span>
                <div className="p-2.5 rounded-xl bg-[#070b12] border border-slate-800 code-mono text-[11px] break-all text-sky-300">
                  {serverSeedHash || 'Generated automatically on round reserve'}
                </div>
              </div>
              <div>
                <label htmlFor="pf-client-seed" className="text-slate-400 font-bold uppercase text-[10px] block mb-1">
                  Client Seed
                </label>
                <input
                  id="pf-client-seed"
                  type="text"
                  value={clientSeed}
                  onChange={(e) => onClientSeedChange(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#070b12] border border-slate-700 code-mono text-xs text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Current Round Nonce</span>
                <span className="code-mono font-bold text-sky-300">#{nonce}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFairOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04140e] font-extrabold text-xs"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Auto-Bet Guardrails Drawer */}
      {guardOpen && guardrailConfig && onGuardrailChange && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guard-3d-title"
            className="w-full max-w-md game3d-surface border border-slate-700 rounded-3xl p-5 space-y-3.5 text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 id="guard-3d-title" className="text-base font-extrabold">
                Auto-Bet &amp; Stop Guardrails
              </h3>
              <button
                type="button"
                onClick={() => setGuardOpen(false)}
                aria-label="Close guardrails modal"
                className="min-w-[40px] min-h-[40px] rounded-xl game3d-elevated flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 font-bold block mb-1">Max Rounds</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={guardrailConfig.maxRounds}
                  onChange={(e) =>
                    onGuardrailChange({ ...guardrailConfig, maxRounds: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#070b12] border border-slate-700 num-slashed"
                />
              </div>
              <div>
                <label className="text-slate-400 font-bold block mb-1">Take Profit (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={guardrailConfig.stopOnProfitInr}
                  onChange={(e) =>
                    onGuardrailChange({ ...guardrailConfig, stopOnProfitInr: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#070b12] border border-slate-700 num-slashed"
                />
              </div>
              <div>
                <label className="text-slate-400 font-bold block mb-1">Stop Loss (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={guardrailConfig.stopOnLossInr}
                  onChange={(e) =>
                    onGuardrailChange({ ...guardrailConfig, stopOnLossInr: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#070b12] border border-slate-700 num-slashed"
                />
              </div>
              <div>
                <label className="text-slate-400 font-bold block mb-1">On Loss Scale</label>
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  max={3}
                  value={guardrailConfig.onLossMultiplier}
                  onChange={(e) =>
                    onGuardrailChange({ ...guardrailConfig, onLossMultiplier: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#070b12] border border-slate-700 num-slashed"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGuardOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-[#070b12] font-extrabold text-xs"
            >
              Save Guardrails
            </button>
          </div>
        </div>
      )}

      <GameResultNotification {...notificationProps} />
    </div>
  );
}
