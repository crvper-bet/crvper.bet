import React, { useMemo, useRef, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, ReservationRecord, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  computeTectonicRidgeMultiplier,
  deriveTectonicRidgeFractures,
  type TectonicMode
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

export default function TectonicRidgeGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('tectonic-ridge', user, refreshUser);

  const [mode, setMode] = useState<TectonicMode>('4-SLAB');
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [clearedTiers, setClearedTiers] = useState<number[]>([]);
  const [collapsedCol, setCollapsedCol] = useState<number | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const resRef = useRef<ReservationRecord | null>(null);
  const fracturesRef = useRef<number[]>([]);

  const colsPerTier = mode === '3-SLAB' ? 3 : 4;
  const currentTier = clearedTiers.length;
  const currentMult = currentTier > 0 ? computeTectonicRidgeMultiplier(mode, currentTier) : 1.0;

  const gridStates = useMemo(() => {
    const arr: number[] = [];
    for (let t = 0; t < 8; t++) {
      for (let c = 0; c < colsPerTier; c++) {
        if (clearedTiers[t] === c) arr.push(1);
        else if (t === currentTier && collapsedCol === c) arr.push(2);
        else arr.push(0);
      }
    }
    return arr;
  }, [colsPerTier, clearedTiers, currentTier, collapsedCol]);

  const handleStart = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { mode });
    if (!rec) return;

    resRef.current = rec;
    fracturesRef.current = deriveTectonicRidgeFractures(rec.serverSeed, rec.clientSeed, rec.nonce, mode);
    s.commit(rec.idempotencyKey, 0, `Tectonic Ridge (${mode})`);
    setClearedTiers([]);
    setCollapsedCol(null);
    audioHaptics3D.play('chip');
    setRendererEvent({ type: 'bet_placed', intensity: 1 });
    setPhase('ACTIVE');
  };

  const handleStep = async (tierIdx: number, colIdx: number) => {
    if (phase !== 'ACTIVE' || tierIdx !== currentTier || !resRef.current) return;
    if (fracturesRef.current[tierIdx] === colIdx) {
      setCollapsedCol(colIdx);
      setPhase('SETTLED');
      audioHaptics3D.play('bust');
      setRendererEvent({ type: 'bust', intensity: 1.7 });
      await s.settle(resRef.current.idempotencyKey, 0, `Collapsed at Tier ${tierIdx + 1}`);
      resRef.current = null;
      return;
    }

    const nextCleared = [...clearedTiers, colIdx];
    setClearedTiers(nextCleared);
    audioHaptics3D.play('stone_step', nextCleared.length);
    setRendererEvent({ type: 'step_safe', intensity: 1.15 });

    const m = computeTectonicRidgeMultiplier(mode, nextCleared.length);
    s.commit(resRef.current.idempotencyKey, m, `Climbed Tier ${nextCleared.length}/8`);
    if (nextCleared.length >= 8) {
      await handleBank(m, 8);
    }
  };

  const handleBank = async (overrideM?: number, tiersDone?: number) => {
    const rec = resRef.current;
    if (!rec || phase !== 'ACTIVE') return;
    const count = tiersDone ?? currentTier;
    if (count <= 0) return;

    const finalM = overrideM ?? computeTectonicRidgeMultiplier(mode, count);
    setPhase('SETTLED');
    audioHaptics3D.play('cashout');
    setRendererEvent({ type: 'cashout', intensity: 1.6 });
    await s.settle(rec.idempotencyKey, finalM, `Summit banked at Tier ${count}/8 (${mode})`);
    resRef.current = null;
  };

  return (
    <Game3DShell
      gameId="tectonic-ridge"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: currentMult,
        progress: currentTier / 8,
        secondaryValue: collapsedCol !== null ? -1 : currentTier,
        accentHex: '#38bdf8',
        gridStates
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
      onBack={onBack}
      onGoToDeposit={onGoToDeposit}
      onReconciled={s.handleReconciled}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          Slab Density
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {(['3-SLAB', '4-SLAB'] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={phase === 'ACTIVE'}
              onClick={() => {
                audioHaptics3D.play('chip');
                setMode(m);
              }}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold whitespace-nowrap border ${
                mode === m
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#192538] border-slate-700 text-slate-300'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* 8-Tier Fault-Line Ladder (top tier 8 down to tier 1) */}
      <div className="space-y-1.5">
        {Array.from({ length: 8 }, (_, idx) => 7 - idx).map((tierIdx) => {
          const isCurrent = phase === 'ACTIVE' && tierIdx === currentTier;
          const mult = computeTectonicRidgeMultiplier(mode, tierIdx + 1);
          return (
            <div key={tierIdx} className="flex items-center gap-2">
              <span className="w-14 text-[11px] font-extrabold num-slashed text-slate-400 shrink-0">
                {mult.toFixed(2)}×
              </span>
              <div className={`flex-1 grid ${colsPerTier === 3 ? 'grid-cols-3' : 'grid-cols-4'} gap-1.5`}>
                {Array.from({ length: colsPerTier }, (_, colIdx) => {
                  const chosen = clearedTiers[tierIdx] === colIdx;
                  const fractured = collapsedCol === colIdx && tierIdx === currentTier;
                  return (
                    <button
                      key={colIdx}
                      type="button"
                      disabled={!isCurrent}
                      onClick={() => handleStep(tierIdx, colIdx)}
                      aria-label={`Tier ${tierIdx + 1} Slab ${colIdx + 1}`}
                      className={`min-h-[38px] rounded-xl text-xs font-extrabold border transition ${
                        chosen
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : fractured
                          ? 'bg-rose-500/25 border-rose-500 text-rose-300'
                          : isCurrent
                          ? 'bg-[#192538] border-sky-400/70 text-sky-200 hover:bg-sky-500/20'
                          : 'bg-[#0c121d] border-slate-800 text-slate-500 opacity-75'
                      }`}
                    >
                      {chosen ? 'SAFE' : fractured ? 'FAULT' : `T${tierIdx + 1}`}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {phase === 'ACTIVE' ? (
        <button
          type="button"
          disabled={currentTier === 0}
          onClick={() => handleBank()}
          className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm num-slashed whitespace-nowrap disabled:opacity-50"
        >
          BANK ASCENT ({currentMult.toFixed(2)}×)
        </button>
      ) : (
        <button
          type="button"
          onClick={handleStart}
          className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97]"
        >
          START RIDGE CLIMB
        </button>
      )}
    </Game3DShell>
  );
}
