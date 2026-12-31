import React, { useEffect, useRef, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, ReservationRecord, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  deriveHeliosPendulumBust,
  evaluateOrbitalSurgeCashout
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

export default function HeliosPendulumGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('helios-pendulum', user, refreshUser);

  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [liveMult, setLiveMult] = useState(1.0);
  const [autoLock, setAutoLock] = useState('2.50');
  const [shatteredAt, setShatteredAt] = useState<number | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const resRef = useRef<ReservationRecord | null>(null);
  const bustRef = useRef<{ bustMultiplier: number; instantBust: boolean }>({
    bustMultiplier: 1.0,
    instantBust: false
  });
  const lockedRef = useRef(false);
  const startMsRef = useRef(0);
  const nextTickRef = useRef(1.0);

  const finish = async (wonMult: number, summary: string, ev: 'cashout' | 'bust') => {
    const rec = resRef.current;
    if (!rec || lockedRef.current) return;
    lockedRef.current = true;
    setPhase('SETTLED');
    audioHaptics3D.play(ev);
    setRendererEvent({ type: ev, intensity: 1.5 });
    await s.settle(rec.idempotencyKey, wonMult, summary);
    resRef.current = null;
  };

  useEffect(() => {
    if (phase !== 'ACTIVE') return;
    let rafId = 0;

    const step = () => {
      const elapsedSec = (Date.now() - startMsRef.current) / 1000;
      const m = Number(Math.max(1.0, Math.pow(Math.E, 0.125 * elapsedSec)).toFixed(2));
      const { bustMultiplier, instantBust } = bustRef.current;

      if (instantBust || m >= bustMultiplier) {
        setLiveMult(bustMultiplier);
        setShatteredAt(bustMultiplier);
        void finish(0, `Arc shattered at ${bustMultiplier.toFixed(2)}×`, 'bust');
        return;
      }

      setLiveMult(m);
      if (m >= nextTickRef.current + 0.18) {
        nextTickRef.current = m;
        audioHaptics3D.play('pendulum_tick', m);
      }

      const target = Number(autoLock);
      if (target >= 1.05 && m >= target) {
        const res = evaluateOrbitalSurgeCashout(bustMultiplier, instantBust, target);
        if (res.won) {
          void finish(res.settledMultiplier, `Auto-lock at ${res.settledMultiplier.toFixed(2)}×`, 'cashout');
          return;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [phase, autoLock]);

  const handleStart = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { autoLock });
    if (!rec) return;

    lockedRef.current = false;
    resRef.current = rec;
    bustRef.current = deriveHeliosPendulumBust(rec.serverSeed, rec.clientSeed, rec.nonce);
    s.commit(rec.idempotencyKey, 0, 'Helios Pendulum swinging');

    setShatteredAt(null);
    setLiveMult(1.0);
    nextTickRef.current = 1.0;
    startMsRef.current = Date.now();
    audioHaptics3D.play('chip');
    setRendererEvent({ type: 'bet_placed', intensity: 1.0 });
    setPhase('ACTIVE');
  };

  const handleLock = async () => {
    if (phase !== 'ACTIVE' || lockedRef.current) return;
    const elapsedSec = (Date.now() - startMsRef.current) / 1000;
    const m = Number(Math.max(1.0, Math.pow(Math.E, 0.125 * elapsedSec)).toFixed(2));
    const { bustMultiplier, instantBust } = bustRef.current;
    const check = evaluateOrbitalSurgeCashout(bustMultiplier, instantBust, m);
    if (check.won) {
      await finish(check.settledMultiplier, `Gyro Locked at ${check.settledMultiplier.toFixed(2)}×`, 'cashout');
    } else {
      setShatteredAt(bustMultiplier);
      await finish(0, `Arc shattered at ${bustMultiplier.toFixed(2)}×`, 'bust');
    }
  };

  const velocityPct = Math.min(100, Math.round((Math.log2(liveMult) / 6) * 100));

  return (
    <Game3DShell
      gameId="helios-pendulum"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: phase === 'ACTIVE' ? (Date.now() - startMsRef.current) / 1000 : 0,
        multiplier: liveMult,
        progress: velocityPct / 100,
        secondaryValue: shatteredAt ? -1 : 0,
        accentHex: '#818cf8'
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
          <div className={`text-4xl sm:text-5xl font-black num-slashed ${shatteredAt ? 'text-rose-400' : 'text-indigo-300'}`}>
            {liveMult.toFixed(2)}×
          </div>
          <div className="mt-2 w-40 mx-auto h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-indigo-400 transition-all" style={{ width: `${velocityPct}%` }} />
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <div>
          <label htmlFor="helios-autolock" className="text-[11px] font-bold uppercase tracking-wider text-slate-300 block mb-1">
            Auto Lock (×)
          </label>
          <input
            id="helios-autolock"
            type="number"
            step="0.1"
            min="1.05"
            max="500"
            disabled={phase === 'ACTIVE'}
            value={autoLock}
            onChange={(e) => setAutoLock(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#070b12] border border-slate-700/80 text-slate-100 font-bold text-sm num-slashed"
          />
        </div>

        {phase === 'ACTIVE' ? (
          <button
            type="button"
            onClick={handleLock}
            className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm num-slashed whitespace-nowrap transition active:scale-[0.97]"
          >
            LOCK ARC (₹{Math.floor((Number(s.stakeInput) || 0) * liveMult)})
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStart}
            className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97]"
          >
            ENGAGE PENDULUM
          </button>
        )}
      </div>
    </Game3DShell>
  );
}
