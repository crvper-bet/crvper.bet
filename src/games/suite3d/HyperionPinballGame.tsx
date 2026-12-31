import React, { useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, RoundPhase } from '../../lib/gameEngine/types.ts';
import { deriveHyperionPinball } from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

const TARGET_PIPS = ['2× Slingshot', '3× Coil', '5× Spinner', '10×+ Vault'] as const;

export default function HyperionPinballGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('hyperion-pinball', user, refreshUser);

  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [litBumpers, setLitBumpers] = useState<number[]>([0, 0, 0, 0]);
  const [outcomeLabel, setOutcomeLabel] = useState('Pull plunger to launch silver orb');
  const [currentMult, setCurrentMult] = useState(0);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const handleLaunch = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve();
    if (!rec) return;

    setPhase('ACTIVE');
    setLitBumpers([0, 0, 0, 0]);
    setCurrentMult(0);
    setOutcomeLabel('Orb launched into bumper chamber...');

    const outcome = deriveHyperionPinball(rec.serverSeed, rec.clientSeed, rec.nonce);
    s.commit(rec.idempotencyKey, outcome.multiplier, outcome.label);

    for (let i = 0; i < outcome.bumpers.length; i++) {
      const idx = outcome.bumpers[i];
      await new Promise((r) => setTimeout(r, 240));
      setLitBumpers((prev) => prev.map((v, pIdx) => (pIdx === idx ? 1 : v)));
      audioHaptics3D.play('bumper', i + 1);
      setRendererEvent({ type: 'bumper_hit', index: idx, intensity: 1.4 });
    }

    await new Promise((r) => setTimeout(r, 260));
    setCurrentMult(outcome.multiplier);
    setOutcomeLabel(`${outcome.label} (${outcome.multiplier.toFixed(2)}×)`);
    audioHaptics3D.play(outcome.multiplier > 0 ? 'win' : 'bust');
    setRendererEvent({ type: outcome.multiplier > 0 ? 'cashout' : 'bust', intensity: 1.6 });
    await s.settle(rec.idempotencyKey, outcome.multiplier, outcome.label);
    setPhase('SETTLED');
  };

  return (
    <Game3DShell
      gameId="hyperion-pinball"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: currentMult,
        progress: phase === 'ACTIVE' ? 0.6 : 0,
        secondaryValue: currentMult > 0 ? 1 : phase === 'SETTLED' ? -1 : 0,
        accentHex: '#eab308',
        gridStates: litBumpers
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
        <div className="self-end w-full flex flex-col items-center gap-2">
          <div className="px-3 py-1 rounded-full bg-[#070b12]/85 border border-amber-400/40 text-xs font-extrabold text-amber-200 num-slashed">
            {outcomeLabel}
          </div>
          <div className="grid grid-cols-4 gap-1.5 w-full">
            {TARGET_PIPS.map((label, idx) => (
              <div
                key={label}
                className={`py-1 px-1.5 rounded-lg text-center text-[10px] font-bold border transition ${
                  litBumpers[idx] === 1
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-[#121b2a]/80 border-slate-700 text-slate-400'
                }`}
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      }
    >
      <button
        type="button"
        disabled={phase === 'ACTIVE'}
        onClick={handleLaunch}
        className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60"
      >
        {phase === 'ACTIVE' ? 'BALL IN CABINET...' : 'LAUNCH PINBALL'}
      </button>
    </Game3DShell>
  );
}
