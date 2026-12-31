import React, { useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  deriveMagmaSluiceDrop,
  MAGMA_EXACT_PAYTABLES,
  type MagmaRisk
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

const RISKS: readonly MagmaRisk[] = ['LOW', 'MED', 'HIGH'];
const BALL_COUNTS = [1, 5, 10] as const;

export default function MagmaSluiceGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('magma-sluice', user, refreshUser);

  const [risk, setRisk] = useState<MagmaRisk>('MED');
  const [ballCount, setBallCount] = useState<1 | 5 | 10>(1);
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [activePath, setActivePath] = useState<number[]>([]);
  const [progress, setProgress] = useState(0);
  const [lastBucket, setLastBucket] = useState<number | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const paytable = MAGMA_EXACT_PAYTABLES[risk];

  const handleDrop = async () => {
    if (phase === 'ACTIVE') return;
    const perBallStake = Number(s.stakeInput);
    const totalStake = perBallStake * ballCount;
    const rec = await s.reserve(totalStake, { risk, ballCount });
    if (!rec) return;

    setPhase('ACTIVE');
    setProgress(0);
    setLastBucket(null);

    let multSum = 0;
    let firstDirs: number[] = [];
    let finalBucket = 5;

    for (let b = 0; b < ballCount; b++) {
      const drop = deriveMagmaSluiceDrop(rec.serverSeed, rec.clientSeed, rec.nonce, risk, b * 12);
      multSum += drop.multiplier;
      if (b === 0) {
        firstDirs = drop.directions;
        finalBucket = drop.bucket;
      }
    }

    const avgMult = Number((multSum / ballCount).toFixed(4));
    s.commit(rec.idempotencyKey, avgMult, `${ballCount} ball(s) on ${risk}`);
    setActivePath(firstDirs);

    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      await new Promise((r) => setTimeout(r, 75));
      setProgress(i / steps);
      audioHaptics3D.play('bumper', i);
    }

    setLastBucket(finalBucket);
    setRendererEvent({ type: avgMult >= 1 ? 'cashout' : 'bust', intensity: 1.3 });
    audioHaptics3D.play(avgMult >= 1 ? 'win' : 'click');
    await s.settle(
      rec.idempotencyKey,
      avgMult,
      `${ballCount}× drop • ${risk} • Bucket ${finalBucket} (${avgMult.toFixed(2)}× avg)`
    );
    setPhase('SETTLED');
  };

  return (
    <Game3DShell
      gameId="magma-sluice"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: paytable[lastBucket ?? 5] ?? 1,
        progress,
        secondaryValue: lastBucket ?? 5,
        accentHex: '#f43f5e',
        pathHistory: activePath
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
      stageOverlay={
        <div className="self-end w-full">
          <div className="grid grid-cols-11 gap-1">
            {paytable.map((mult, idx) => {
              const hit = lastBucket === idx;
              return (
                <div
                  key={idx}
                  className={`py-1 rounded-md text-center text-[9px] sm:text-[10px] font-black num-slashed border ${
                    hit
                      ? 'bg-[#10b981] text-[#04140e] border-emerald-200 scale-105'
                      : 'bg-[#121b2a]/90 text-slate-200 border-slate-700/80'
                  }`}
                >
                  {mult >= 10 ? mult.toFixed(0) : mult.toFixed(1)}×
                </div>
              );
            })}
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 block mb-1.5">
            Risk Tier
          </span>
          <div className="grid grid-cols-3 gap-1">
            {RISKS.map((r) => (
              <button
                key={r}
                type="button"
                disabled={phase === 'ACTIVE'}
                onClick={() => {
                  audioHaptics3D.play('chip');
                  setRisk(r);
                }}
                className={`min-h-[42px] rounded-xl text-xs font-extrabold whitespace-nowrap border transition ${
                  risk === r
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#192538] border-slate-700/70 text-slate-300'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 block mb-1.5">
            Balls
          </span>
          <div className="grid grid-cols-3 gap-1">
            {BALL_COUNTS.map((cnt) => (
              <button
                key={cnt}
                type="button"
                disabled={phase === 'ACTIVE'}
                onClick={() => {
                  audioHaptics3D.play('chip');
                  setBallCount(cnt);
                }}
                className={`min-h-[42px] rounded-xl text-xs font-extrabold num-slashed whitespace-nowrap border transition ${
                  ballCount === cnt
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#192538] border-slate-700/70 text-slate-300'
                }`}
              >
                {cnt}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={phase === 'ACTIVE'}
        onClick={handleDrop}
        className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm num-slashed whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60"
      >
        {phase === 'ACTIVE'
          ? 'DROPPING INTO SLUICE...'
          : `DROP ${ballCount} BALL${ballCount > 1 ? 'S' : ''} (₹${((Number(s.stakeInput) || 0) * ballCount).toFixed(0)})`}
      </button>
    </Game3DShell>
  );
}
