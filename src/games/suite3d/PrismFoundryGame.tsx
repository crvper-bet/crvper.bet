import React, { useMemo, useRef, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, ReservationRecord, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  computePrismFoundryMultiplier,
  derivePrismFoundryOverloads,
  PRISM_CONFIG,
  type PrismTier
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

const PRISM_TIERS: readonly PrismTier[] = ['CONVERGENT', 'SPECTRUM', 'OVERDRIVE'];

export default function PrismFoundryGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('prism-foundry', user, refreshUser);

  const [tier, setTier] = useState<PrismTier>('SPECTRUM');
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [routed, setRouted] = useState<number[]>([]);
  const [overloadedCol, setOverloadedCol] = useState<number | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const resRef = useRef<ReservationRecord | null>(null);
  const overloadsRef = useRef<Set<number>[]>([]);

  const cols = PRISM_CONFIG[tier].cols;
  const stageIndex = routed.length;
  const currentMult = stageIndex > 0 ? computePrismFoundryMultiplier(tier, stageIndex) : 1.0;

  const gridStates = useMemo(() => {
    const arr: number[] = [];
    for (let st = 0; st < 6; st++) {
      for (let c = 0; c < cols; c++) {
        if (routed[st] === c) arr.push(1);
        else if (st === stageIndex && overloadedCol === c) arr.push(2);
        else arr.push(0);
      }
    }
    return arr;
  }, [cols, routed, stageIndex, overloadedCol]);

  const handleStart = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { tier });
    if (!rec) return;

    resRef.current = rec;
    overloadsRef.current = derivePrismFoundryOverloads(rec.serverSeed, rec.clientSeed, rec.nonce, tier);
    s.commit(rec.idempotencyKey, 0, `Prism beam armed (${tier})`);
    setRouted([]);
    setOverloadedCol(null);
    audioHaptics3D.play('chip');
    setRendererEvent({ type: 'bet_placed', intensity: 1 });
    setPhase('ACTIVE');
  };

  const handleNodeClick = async (stageIdx: number, colIdx: number) => {
    if (phase !== 'ACTIVE' || stageIdx !== stageIndex || !resRef.current) return;
    if (overloadsRef.current[stageIdx]?.has(colIdx)) {
      setOverloadedCol(colIdx);
      setPhase('SETTLED');
      audioHaptics3D.play('bust');
      setRendererEvent({ type: 'bust', intensity: 1.7 });
      await s.settle(resRef.current.idempotencyKey, 0, `Optical overload at Stage ${stageIdx + 1}`);
      resRef.current = null;
      return;
    }

    const nextRouted = [...routed, colIdx];
    setRouted(nextRouted);
    audioHaptics3D.play('prism_charge', nextRouted.length);
    setRendererEvent({ type: 'step_safe', intensity: 1.25 });

    const m = computePrismFoundryMultiplier(tier, nextRouted.length);
    s.commit(resRef.current.idempotencyKey, m, `Prism routed ${nextRouted.length}/6`);
    if (nextRouted.length >= 6) {
      await handleLockBeam(m, 6);
    }
  };

  const handleLockBeam = async (overrideM?: number, stagesDone?: number) => {
    const rec = resRef.current;
    if (!rec || phase !== 'ACTIVE') return;
    const count = stagesDone ?? stageIndex;
    if (count <= 0) return;

    const finalM = overrideM ?? computePrismFoundryMultiplier(tier, count);
    setPhase('SETTLED');
    audioHaptics3D.play('cashout');
    setRendererEvent({ type: 'cashout', intensity: 1.6 });
    await s.settle(rec.idempotencyKey, finalM, `Beam locked at Stage ${count}/6 (${tier})`);
    resRef.current = null;
  };

  return (
    <Game3DShell
      gameId="prism-foundry"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: currentMult,
        progress: stageIndex / 6,
        secondaryValue: overloadedCol !== null ? -1 : stageIndex,
        accentHex: '#818cf8',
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
      <div className="grid grid-cols-3 gap-1.5">
        {PRISM_TIERS.map((t) => (
          <button
            key={t}
            type="button"
            disabled={phase === 'ACTIVE'}
            onClick={() => {
              audioHaptics3D.play('chip');
              setTier(t);
            }}
            className={`min-h-[40px] rounded-xl text-[11px] font-extrabold border whitespace-nowrap ${
              tier === t
                ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                : 'bg-[#192538] border-slate-700 text-slate-300'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* 6 Optical Condenser Columns */}
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: 6 }, (_, st) => {
          const isCurrent = phase === 'ACTIVE' && st === stageIndex;
          const mult = computePrismFoundryMultiplier(tier, st + 1);
          return (
            <div key={st} className="space-y-1">
              <div className="text-center text-[10px] font-extrabold num-slashed text-indigo-300">
                {mult.toFixed(1)}×
              </div>
              <div className="space-y-1">
                {Array.from({ length: cols }, (_, c) => {
                  const isSafe = routed[st] === c;
                  const isOverload = st === stageIndex && overloadedCol === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      disabled={!isCurrent}
                      onClick={() => handleNodeClick(st, c)}
                      aria-label={`Prism stage ${st + 1} node ${c + 1}`}
                      className={`w-full min-h-[38px] rounded-lg text-[10px] font-black border transition ${
                        isSafe
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : isOverload
                          ? 'bg-rose-500/25 border-rose-500 text-rose-200'
                          : isCurrent
                          ? 'bg-[#192538] border-indigo-400 text-indigo-200 hover:bg-indigo-500/25'
                          : 'bg-[#0c121d] border-slate-800 text-slate-600'
                      }`}
                    >
                      {isSafe ? '◈' : isOverload ? '✕' : `N${c + 1}`}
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
          disabled={stageIndex === 0}
          onClick={() => handleLockBeam()}
          className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm num-slashed whitespace-nowrap disabled:opacity-50"
        >
          LOCK BEAM ({currentMult.toFixed(2)}×)
        </button>
      ) : (
        <button
          type="button"
          onClick={handleStart}
          className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97]"
        >
          IGNITE CONDENSER
        </button>
      )}
    </Game3DShell>
  );
}
