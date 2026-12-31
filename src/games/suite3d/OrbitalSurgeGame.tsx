import React, { useEffect, useRef, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, ReservationRecord, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  deriveOrbitalSurgeBust,
  evaluateOrbitalSurgeCashout
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

export default function OrbitalSurgeGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('orbital-surge', user, refreshUser);

  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [liveMult, setLiveMult] = useState(1.0);
  const [autoCashout, setAutoCashout] = useState('2.00');
  const [bustedAt, setBustedAt] = useState<number | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const activeResRef = useRef<ReservationRecord | null>(null);
  const bustRef = useRef<{ bustMultiplier: number; instantBust: boolean }>({
    bustMultiplier: 1.0,
    instantBust: false
  });
  const cashedOutRef = useRef(false);
  const startedAtRef = useRef(0);
  const tickSoundRef = useRef(1.0);

  const settleRound = async (wonMult: number, summary: string, evType: 'cashout' | 'bust') => {
    const res = activeResRef.current;
    if (!res || cashedOutRef.current) return;
    cashedOutRef.current = true;
    setPhase('SETTLED');
    audioHaptics3D.play(evType);
    setRendererEvent({ type: evType, intensity: evType === 'cashout' ? 1.4 : 1.8 });
    await s.settle(res.idempotencyKey, wonMult, summary);
    activeResRef.current = null;
  };

  useEffect(() => {
    if (phase !== 'ACTIVE') return;
    let rafId = 0;

    const loop = () => {
      const elapsedSec = (Date.now() - startedAtRef.current) / 1000;
      const m = Number(Math.max(1.0, Math.pow(Math.E, 0.14 * elapsedSec)).toFixed(2));
      const { bustMultiplier, instantBust } = bustRef.current;

      if (instantBust || m >= bustMultiplier) {
        setLiveMult(bustMultiplier);
        setBustedAt(bustMultiplier);
        void settleRound(0, `Orbital Surge ruptured at ${bustMultiplier.toFixed(2)}×`, 'bust');
        return;
      }

      setLiveMult(m);
      if (m >= tickSoundRef.current + 0.15) {
        tickSoundRef.current = m;
        audioHaptics3D.play('surge_tick', m);
      }

      const target = Number(autoCashout);
      if (target >= 1.05 && m >= target) {
        const evalRes = evaluateOrbitalSurgeCashout(bustMultiplier, instantBust, target);
        if (evalRes.won) {
          void settleRound(
            evalRes.settledMultiplier,
            `Auto-cashout locked at ${evalRes.settledMultiplier.toFixed(2)}×`,
            'cashout'
          );
          return;
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [phase, autoCashout]);

  const handleLaunch = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { autoCashout });
    if (!rec) return;

    cashedOutRef.current = false;
    activeResRef.current = rec;
    const derived = deriveOrbitalSurgeBust(rec.serverSeed, rec.clientSeed, rec.nonce);
    bustRef.current = derived;
    s.commit(rec.idempotencyKey, 0, 'Orbital Surge active');

    setBustedAt(null);
    setLiveMult(1.0);
    tickSoundRef.current = 1.0;
    startedAtRef.current = Date.now();
    audioHaptics3D.play('chip');
    setRendererEvent({ type: 'bet_placed', intensity: 1.0 });
    setPhase('ACTIVE');
  };

  const handleManualCashout = async () => {
    if (phase !== 'ACTIVE' || cashedOutRef.current) return;
    const elapsedSec = (Date.now() - startedAtRef.current) / 1000;
    const curMult = Number(Math.max(1.0, Math.pow(Math.E, 0.14 * elapsedSec)).toFixed(2));
    const { bustMultiplier, instantBust } = bustRef.current;
    const check = evaluateOrbitalSurgeCashout(bustMultiplier, instantBust, curMult);
    if (check.won) {
      await settleRound(
        check.settledMultiplier,
        `Cashed out at ${check.settledMultiplier.toFixed(2)}×`,
        'cashout'
      );
    } else {
      setBustedAt(bustMultiplier);
      await settleRound(0, `Ruptured at ${bustMultiplier.toFixed(2)}×`, 'bust');
    }
  };

  return (
    <Game3DShell
      gameId="orbital-surge"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: phase === 'ACTIVE' ? (Date.now() - startedAtRef.current) / 1000 : 0,
        multiplier: liveMult,
        progress: Math.min(1, (liveMult - 1) / 8),
        secondaryValue: bustedAt ? -1 : 0,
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
      guardrailConfig={s.guardConfig}
      guardrailState={s.guardState}
      onGuardrailChange={s.setGuardConfig}
      onBack={onBack}
      onGoToDeposit={onGoToDeposit}
      onReconciled={s.handleReconciled}
      stageOverlay={
        <div className="text-center">
          <div
            className={`text-4xl sm:text-5xl font-black num-slashed tracking-tight ${
              bustedAt ? 'text-rose-400' : phase === 'ACTIVE' ? 'text-sky-300' : 'text-slate-100'
            }`}
          >
            {liveMult.toFixed(2)}×
          </div>
          <div className="inline-block px-3 py-0.5 rounded-full bg-[#070b12]/75 backdrop-blur-sm border border-slate-700/70 text-xs font-bold text-slate-100 mt-1.5 shadow">
            {bustedAt ? `Signal Ruptured at ${bustedAt.toFixed(2)}×` : phase === 'ACTIVE' ? 'Telemetry Ascending' : 'Ready to Launch'}
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <div>
          <label htmlFor="orbital-autocash" className="text-[11px] font-bold uppercase tracking-wider text-slate-300 block mb-1">
            Auto Cashout Target (×)
          </label>
          <input
            id="orbital-autocash"
            type="number"
            step="0.1"
            min="1.05"
            max="1000"
            disabled={phase === 'ACTIVE'}
            value={autoCashout}
            onChange={(e) => setAutoCashout(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#070b12] border border-slate-700/80 text-slate-100 font-bold text-sm num-slashed"
          />
        </div>

        {phase === 'ACTIVE' ? (
          <button
            type="button"
            onClick={handleManualCashout}
            className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm num-slashed whitespace-nowrap transition active:scale-[0.97]"
          >
            CASH OUT (₹{Math.floor((Number(s.stakeInput) || 0) * liveMult)})
          </button>
        ) : (
          <button
            type="button"
            onClick={handleLaunch}
            className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97]"
          >
            LAUNCH PROBE
          </button>
        )}
      </div>
    </Game3DShell>
  );
}
