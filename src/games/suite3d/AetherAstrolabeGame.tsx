import React, { useMemo, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  computeAstrolabeOdds,
  deriveAetherAstrolabe,
  type AstrolabeDirection
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

export default function AetherAstrolabeGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('aether-astrolabe', user, refreshUser);

  const [direction, setDirection] = useState<AstrolabeDirection>('UNDER');
  const [target, setTarget] = useState(50);
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const [lastWon, setLastWon] = useState<boolean | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const odds = useMemo(() => computeAstrolabeOdds(direction, target), [direction, target]);

  const handleSpin = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { direction, target: odds.clampedTarget });
    if (!rec) return;

    setPhase('ACTIVE');
    setLastWon(null);
    audioHaptics3D.play('rotor_tick');
    setRendererEvent({ type: 'spin_start', intensity: 1.3 });

    const out = deriveAetherAstrolabe(
      rec.serverSeed,
      rec.clientSeed,
      rec.nonce,
      direction,
      odds.clampedTarget
    );
    s.commit(rec.idempotencyKey, out.multiplier, `Azimuth ${out.roll.toFixed(2)}`);

    await new Promise((r) => setTimeout(r, 420));

    setLastRoll(out.roll);
    setLastWon(out.won);
    audioHaptics3D.play(out.won ? 'win' : 'bust');
    setRendererEvent({ type: out.won ? 'cashout' : 'bust', intensity: 1.5 });
    await s.settle(
      rec.idempotencyKey,
      out.multiplier,
      `Rolled ${out.roll.toFixed(2)} (${direction} ${odds.clampedTarget})`
    );
    setPhase('SETTLED');
  };

  return (
    <Game3DShell
      gameId="aether-astrolabe"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: odds.multiplier,
        progress: (lastRoll ?? odds.clampedTarget) / 100,
        secondaryValue: lastWon === false ? -1 : lastRoll ?? odds.clampedTarget,
        accentHex: '#38bdf8'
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
        <div className="text-center">
          <div
            className={`text-4xl sm:text-5xl font-black num-slashed ${
              lastWon === true
                ? 'text-emerald-400'
                : lastWon === false
                ? 'text-rose-400'
                : 'text-sky-300'
            }`}
          >
            {lastRoll !== null ? lastRoll.toFixed(2) : `${odds.clampedTarget}.00`}
          </div>
          <span className="text-xs font-bold text-slate-300 mt-1 block num-slashed">
            {lastRoll !== null
              ? `${lastWon ? 'HIT' : 'MISS'} • Target ${direction} ${odds.clampedTarget}`
              : '0.00 – 99.99 Armillary Azimuth'}
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="game3d-elevated rounded-xl p-2">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Win Chance</span>
          <span className="text-sm font-extrabold text-sky-300 num-slashed">{odds.winChancePct}%</span>
        </div>
        <div className="game3d-elevated rounded-xl p-2">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Multiplier</span>
          <span className="text-sm font-extrabold text-emerald-400 num-slashed">{odds.multiplier.toFixed(2)}×</span>
        </div>
        <div className="game3d-elevated rounded-xl p-2">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Target</span>
          <span className="text-sm font-extrabold text-slate-100 num-slashed">{odds.clampedTarget}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(['UNDER', 'OVER'] as const).map((dir) => (
          <button
            key={dir}
            type="button"
            disabled={phase === 'ACTIVE'}
            onClick={() => {
              audioHaptics3D.play('chip');
              setDirection(dir);
            }}
            className={`min-h-[44px] rounded-xl text-xs font-extrabold border whitespace-nowrap ${
              direction === dir
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-[#192538] border-slate-700 text-slate-300'
            }`}
          >
            ROLL {dir} {odds.clampedTarget}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <label htmlFor="astrolabe-slider" className="sr-only">
          Azimuth target slider
        </label>
        <input
          id="astrolabe-slider"
          type="range"
          min={2}
          max={97}
          disabled={phase === 'ACTIVE'}
          value={odds.clampedTarget}
          onChange={(e) => setTarget(Number(e.target.value))}
          className="flex-1 accent-sky-400 cursor-pointer"
        />
        <label htmlFor="astrolabe-target-num" className="sr-only">
          Target number
        </label>
        <input
          id="astrolabe-target-num"
          type="number"
          inputMode="numeric"
          min={2}
          max={97}
          disabled={phase === 'ACTIVE'}
          value={odds.clampedTarget}
          onChange={(e) => setTarget(Math.min(97, Math.max(2, Number(e.target.value) || 50)))}
          className="w-16 min-h-[40px] px-2 rounded-xl bg-[#070b12] border border-slate-700 text-slate-100 text-center font-extrabold text-sm num-slashed"
        />
      </div>

      <button
        type="button"
        disabled={phase === 'ACTIVE'}
        onClick={handleSpin}
        className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60"
      >
        {phase === 'ACTIVE' ? 'ROTATING RINGS...' : 'ROLL AZIMUTH'}
      </button>
    </Game3DShell>
  );
}
