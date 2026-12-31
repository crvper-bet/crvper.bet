import React, { useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  deriveHyperionPillar,
  type PillarPowerMode
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

const BUMPER_NODES = ['Slingshot L', 'Slingshot R', 'Core Coil', 'Vault Ring'] as const;

export default function HyperionPillarGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('hyperion-pillar', user, refreshUser);

  const [power, setPower] = useState<PillarPowerMode>('MED');
  const [vaultBoost, setVaultBoost] = useState(false);
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [litBumpers, setLitBumpers] = useState<number[]>([0, 0, 0, 0]);
  const [outcomeLabel, setOutcomeLabel] = useState('Set plunger power and launch into rotating pillar');
  const [currentMult, setCurrentMult] = useState(0);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const handleReset = () => {
    if (phase === 'ACTIVE') return;
    audioHaptics3D.play('tap');
    setPhase('IDLE');
    setLitBumpers([0, 0, 0, 0]);
    setCurrentMult(0);
    setOutcomeLabel('Cabinet reset — ready to launch');
  };

  const handleLaunch = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { power, vaultBoost });
    if (!rec) return;

    setPhase('ACTIVE');
    setLitBumpers([0, 0, 0, 0]);
    setCurrentMult(0);
    setOutcomeLabel(`Orb launched (${power} plunger)...`);

    const outcome = deriveHyperionPillar(rec.serverSeed, rec.clientSeed, rec.nonce);
    s.commit(rec.idempotencyKey, outcome.multiplier, outcome.label);

    const stepDelay = power === 'HIGH' ? 170 : power === 'LOW' ? 280 : 220;
    for (let i = 0; i < outcome.bumpers.length; i++) {
      const idx = outcome.bumpers[i];
      await new Promise((r) => setTimeout(r, stepDelay));
      setLitBumpers((prev) => prev.map((v, pIdx) => (pIdx === idx ? 1 : v)));
      audioHaptics3D.play('bumper', i + 1);
      setRendererEvent({ type: 'bumper_hit', index: idx, intensity: 1.4 });
    }

    await new Promise((r) => setTimeout(r, 240));
    setCurrentMult(outcome.multiplier);
    setOutcomeLabel(`${outcome.label} (${outcome.multiplier.toFixed(2)}×)`);
    audioHaptics3D.play(outcome.multiplier > 0 ? 'win' : 'bust');
    setRendererEvent({ type: outcome.multiplier > 0 ? 'cashout' : 'bust', intensity: 1.6 });
    await s.settle(rec.idempotencyKey, outcome.multiplier, `${outcome.label} (${power})`);
    setPhase('SETTLED');
  };

  return (
    <Game3DShell
      gameId="hyperion-pillar"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: currentMult,
        progress: phase === 'ACTIVE' ? 0.65 : 0,
        secondaryValue: currentMult > 0 ? 1 : phase === 'SETTLED' ? -1 : 0,
        accentHex: '#38bdf8',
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
      guardrailConfig={s.guardConfig}
      guardrailState={s.guardState}
      onGuardrailChange={s.setGuardConfig}
      onBack={onBack}
      onGoToDeposit={onGoToDeposit}
      onReconciled={s.handleReconciled}
      stageOverlay={
        <div className="self-end w-full flex flex-col items-center gap-2">
          <div className="px-3 py-1 rounded-full bg-[#070b12]/85 border border-sky-400/40 text-xs font-extrabold text-sky-200 num-slashed">
            {outcomeLabel}
          </div>
          <div className="grid grid-cols-4 gap-1.5 w-full">
            {BUMPER_NODES.map((label, idx) => (
              <div
                key={label}
                className={`py-1 px-1.5 rounded-lg text-center text-[10px] font-bold border transition ${
                  litBumpers[idx] === 1
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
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
      {/* Plunger Power + Vault Boost + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid grid-cols-3 gap-1.5 flex-1 min-w-[180px]">
          {(['LOW', 'MED', 'HIGH'] as const).map((p) => (
            <button
              key={p}
              type="button"
              disabled={phase === 'ACTIVE'}
              onClick={() => {
                audioHaptics3D.play('chip');
                setPower(p);
              }}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold border whitespace-nowrap ${
                power === p
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#192538] border-slate-700 text-slate-300'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={phase === 'ACTIVE'}
          onClick={() => {
            audioHaptics3D.play('tap');
            setVaultBoost((v) => !v);
          }}
          className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold border whitespace-nowrap ${
            vaultBoost
              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
              : 'bg-[#192538] border-slate-700 text-slate-300'
          }`}
        >
          VAULT BOOST {vaultBoost ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          disabled={phase === 'ACTIVE'}
          onClick={handleReset}
          className="min-h-[40px] px-3 rounded-xl game3d-elevated text-xs font-bold text-slate-300 disabled:opacity-50"
        >
          RESET
        </button>
      </div>

      <button
        type="button"
        disabled={phase === 'ACTIVE'}
        onClick={handleLaunch}
        className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60"
      >
        {phase === 'ACTIVE' ? 'ORB IN PILLAR...' : 'LAUNCH'}
      </button>
    </Game3DShell>
  );
}
