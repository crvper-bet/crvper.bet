import React, { useEffect, useRef, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  deriveRollerSpin777,
  MAX_STAKE_INR,
  MIN_STAKE_INR,
  ROLLER_DRUM_STRIP,
  ROLLER_PAIR_PAYOUT,
  ROLLER_TRIPLE_PAYOUT,
  type RollerPaylines,
  type RollerSymbol
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

const SYMBOL_STYLE: Record<RollerSymbol, string> = {
  '777': 'text-amber-300 border-amber-400/70 bg-amber-500/20',
  '3X': 'text-sky-300 border-sky-400/60 bg-sky-500/15',
  GEM: 'text-emerald-300 border-emerald-400/60 bg-emerald-500/15',
  BELL: 'text-indigo-300 border-indigo-400/60 bg-indigo-500/15',
  BAR: 'text-slate-100 border-slate-500/60 bg-slate-700/35',
  STAR: 'text-slate-300 border-slate-600/60 bg-slate-800/45'
};

const INITIAL_GRID: [RollerSymbol[], RollerSymbol[], RollerSymbol[]] = [
  ['BAR', '777', 'STAR'],
  ['GEM', '777', 'BELL'],
  ['STAR', '777', 'BAR']
];

export default function RollerSpin777Game({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('roller-spin-777', user, refreshUser);

  const [paylines, setPaylines] = useState<RollerPaylines>(3);
  const [turbo, setTurbo] = useState(false);
  const [paytableOpen, setPaytableOpen] = useState(false);
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [grid, setGrid] = useState<[RollerSymbol[], RollerSymbol[], RollerSymbol[]]>(INITIAL_GRID);
  const [drumStates, setDrumStates] = useState<[number, number, number]>([1, 1, 1]); // 0=spinning, 1=locked
  const [winningLines, setWinningLines] = useState<number[]>([]);
  const [statusLine, setStatusLine] = useState('Align 3 drums across active laser paylines');
  const [lastMult, setLastMult] = useState(0);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handleMaxBet = () => {
    if (phase === 'ACTIVE') return;
    audioHaptics3D.play('chip');
    const clamped = Math.max(MIN_STAKE_INR, Math.min(MAX_STAKE_INR, Math.floor(s.balance || MAX_STAKE_INR)));
    s.setStakeInput(String(clamped));
  };

  const handleSpin = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { paylines, turbo });
    if (!rec) return;

    const outcome = deriveRollerSpin777(rec.serverSeed, rec.clientSeed, rec.nonce, paylines);
    s.commit(
      rec.idempotencyKey,
      outcome.multiplier,
      `777 Roller (${paylines}L) ${outcome.winningLines.length > 0 ? `${outcome.multiplier.toFixed(2)}×` : 'Miss'}`
    );

    setPhase('ACTIVE');
    setWinningLines([]);
    setLastMult(0);
    setDrumStates([0, 0, 0]);
    setStatusLine('Drums spinning at high torque...');
    audioHaptics3D.play('reelTick', 1);
    setRendererEvent({ type: 'spin_start', intensity: 1.3 });

    const delays = turbo ? [320, 480, 650] : [900, 1350, 1800];

    const spinTicker = window.setInterval(() => {
      audioHaptics3D.play('reelTick', Math.floor(Math.random() * 4));
      setGrid((prev) =>
        prev.map((col, idx) => {
          const offset = Math.floor(Math.random() * ROLLER_DRUM_STRIP.length);
          return [
            ROLLER_DRUM_STRIP[offset % ROLLER_DRUM_STRIP.length],
            ROLLER_DRUM_STRIP[(offset + 1) % ROLLER_DRUM_STRIP.length],
            ROLLER_DRUM_STRIP[(offset + 2) % ROLLER_DRUM_STRIP.length]
          ];
        }) as [RollerSymbol[], RollerSymbol[], RollerSymbol[]]
      );
    }, 95);

    const stopCol = (colIdx: 0 | 1 | 2, ms: number) =>
      new Promise<void>((resolve) => {
        const tid = window.setTimeout(() => {
          if (colIdx === 2) window.clearInterval(spinTicker);
          setDrumStates((prev) => {
            const next = [...prev] as [number, number, number];
            next[colIdx] = 1;
            return next;
          });
          setGrid((prev) => {
            const next = [...prev] as [RollerSymbol[], RollerSymbol[], RollerSymbol[]];
            next[colIdx] = outcome.grid[colIdx];
            return next;
          });
          audioHaptics3D.play('reelLock', colIdx + 1);
          resolve();
        }, ms);
        timersRef.current.push(tid);
      });

    await Promise.all([stopCol(0, delays[0]), stopCol(1, delays[1]), stopCol(2, delays[2])]);

    setGrid(outcome.grid);
    setWinningLines(outcome.winningLines);
    setLastMult(outcome.multiplier);

    if (outcome.multiplier > 0) {
      setStatusLine(
        outcome.hasJackpot777
          ? `TRIPLE 777 JACKPOT • ${outcome.multiplier.toFixed(2)}×!`
          : `${outcome.winningLines.length} Payline Hit • ${outcome.multiplier.toFixed(2)}×`
      );
      audioHaptics3D.play(outcome.hasJackpot777 ? 'jackpot' : 'win');
      setRendererEvent({ type: 'cashout', intensity: outcome.hasJackpot777 ? 2.0 : 1.5 });
    } else {
      setStatusLine('No active payline alignment');
      audioHaptics3D.play('bust');
      setRendererEvent({ type: 'bust', intensity: 1.1 });
    }

    await s.settle(
      rec.idempotencyKey,
      outcome.multiplier,
      `777 Roller (${paylines}L): Lines ${outcome.winningLines.join(',') || 'None'}`
    );
    setPhase('SETTLED');
  };

  return (
    <Game3DShell
      gameId="roller-spin-777"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: lastMult,
        progress: phase === 'ACTIVE' ? 0.65 : 0,
        secondaryValue: lastMult > 0 ? 1 : phase === 'SETTLED' ? -1 : 0,
        accentHex: '#eab308',
        gridStates: drumStates
      }}
      rendererEvent={rendererEvent}
      stakeInput={s.stakeInput}
      onStakeChange={s.setStakeInput}
      disableStakeEdit={phase === 'ACTIVE'}
      errorMsg={s.errorMsg}
      winReceipt={s.winReceipt}
      history={s.history}
      clientSeed={s.clientSeed}
      onClientSeedChange={s.setClientSeed}
      serverSeedHash={s.serverSeedHash}
      nonce={s.nonce}
      guardrailConfig={s.guardConfig}
      guardrailState={s.guardState}
      onGuardrailChange={s.setGuardConfig}
      onBack={onBack}
      onGoToDeposit={onGoToDeposit}
      onReconciled={s.handleReconciled}
      stageOverlay={
        <div className="w-full max-w-xs sm:max-w-[360px] flex flex-col items-center gap-2.5">
          <div className="grid grid-cols-3 gap-2 w-full">
            {[0, 1, 2].map((col) => {
              const isSpinning = drumStates[col] === 0;
              return (
                <div
                  key={col}
                  className={`relative rounded-2xl border p-1.5 space-y-1.5 backdrop-blur-md shadow-[0_12px_28px_-10px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.16)] motion-safe:transition-all motion-safe:duration-200 ${
                    isSpinning
                      ? 'bg-[#070b12]/72 border-sky-400/80 shadow-[0_0_18px_rgba(56,189,248,0.3)]'
                      : 'bg-[#070b12]/62 border-amber-400/55'
                  }`}
                >
                  {/* Top & bottom cylindrical drum shadow masks */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-5 rounded-t-2xl bg-gradient-to-b from-[#070b12]/80 to-transparent z-10"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-5 rounded-b-2xl bg-gradient-to-t from-[#070b12]/80 to-transparent z-10"
                  />
                  {[0, 1, 2].map((row) => {
                    const sym = grid[col][row];
                    const isCenter = row === 1;
                    const lineActive =
                      isCenter || (paylines >= 3 && (row === 0 || row === 2));
                    return (
                      <div
                        key={row}
                        className={`relative h-9 sm:h-10 rounded-xl border flex items-center justify-center text-xs sm:text-sm font-black tracking-tight num-slashed motion-safe:transition-transform ${
                          SYMBOL_STYLE[sym]
                        } ${
                          isSpinning
                            ? 'opacity-75 blur-[0.8px] motion-safe:scale-y-105'
                            : isCenter
                            ? 'ring-2 ring-emerald-400/75 shadow-[0_0_14px_rgba(16,185,129,0.28)] scale-[1.03]'
                            : lineActive
                            ? 'opacity-90 border-sky-400/40'
                            : 'opacity-55 scale-[0.95]'
                        }`}
                      >
                        {sym}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <div className="px-3.5 py-1 rounded-full bg-[#070b12]/88 backdrop-blur-sm border border-slate-700/85 text-[11px] font-extrabold text-slate-100 num-slashed shadow-lg">
            {statusLine} {winningLines.length > 0 ? `(L${winningLines.join(',L')})` : ''}
          </div>
        </div>
      }
    >
      {/* Paylines & Modifiers */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid grid-cols-3 gap-1.5 flex-1 min-w-[200px]">
          {([1, 3, 5] as const).map((lines) => (
            <button
              key={lines}
              type="button"
              disabled={phase === 'ACTIVE'}
              onClick={() => {
                audioHaptics3D.play('chip');
                setPaylines(lines);
              }}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold border whitespace-nowrap transition ${
                paylines === lines
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-[#192538] border-slate-700 text-slate-300'
              }`}
            >
              {lines} {lines === 1 ? 'LINE' : 'LINES'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            audioHaptics3D.play('tap');
            setTurbo((v) => !v);
          }}
          className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold border whitespace-nowrap transition ${
            turbo
              ? 'bg-sky-500/20 border-sky-400 text-sky-200'
              : 'bg-[#192538] border-slate-700 text-slate-300'
          }`}
        >
          TURBO {turbo ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          onClick={() => {
            audioHaptics3D.play('tap');
            setPaytableOpen((v) => !v);
          }}
          className="min-h-[40px] px-3 rounded-xl game3d-elevated text-xs font-extrabold text-slate-200 whitespace-nowrap"
        >
          PAYTABLE
        </button>
      </div>

      {paytableOpen && (
        <div className="rounded-xl bg-[#070b12] border border-slate-700/80 p-3 text-[11px] space-y-1.5 num-slashed">
          <div className="font-extrabold text-amber-300 uppercase tracking-wider">
            777 Roller Spin Paytable (Exact 97.0% EV per Line)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-slate-300">
            <div>777 ×3: <span className="text-amber-300 font-bold">{ROLLER_TRIPLE_PAYOUT['777']}×</span></div>
            <div>3X ×3: <span className="text-sky-300 font-bold">{ROLLER_TRIPLE_PAYOUT['3X']}×</span></div>
            <div>GEM ×3: <span className="text-emerald-300 font-bold">{ROLLER_TRIPLE_PAYOUT.GEM}×</span></div>
            <div>BELL ×3: <span className="text-indigo-300 font-bold">{ROLLER_TRIPLE_PAYOUT.BELL}×</span></div>
            <div>BAR ×3: <span className="text-white font-bold">{ROLLER_TRIPLE_PAYOUT.BAR}×</span></div>
            <div>STAR ×3: <span className="text-slate-200 font-bold">{ROLLER_TRIPLE_PAYOUT.STAR}×</span></div>
            <div>Any 2×777: <span className="text-amber-300 font-bold">{ROLLER_PAIR_PAYOUT['777']}×</span></div>
            <div>Any 2×3X: <span className="text-sky-300 font-bold">{ROLLER_PAIR_PAYOUT['3X']}×</span></div>
            <div>Left-2 GEM/BELL/BAR/STAR: <span className="text-emerald-300 font-bold">1.4×–4×</span></div>
          </div>
        </div>
      )}

      {/* Primary Action Row */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          disabled={phase === 'ACTIVE'}
          onClick={handleMaxBet}
          className="min-h-[48px] rounded-xl game3d-elevated hover:border-amber-400/60 text-amber-300 font-extrabold text-xs whitespace-nowrap disabled:opacity-50"
        >
          MAX BET
        </button>
        <button
          type="button"
          disabled={phase === 'ACTIVE'}
          onClick={handleSpin}
          className="col-span-3 min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60"
        >
          {phase === 'ACTIVE' ? 'SPINNING DRUMS...' : 'SPIN 777'}
        </button>
      </div>
    </Game3DShell>
  );
}
