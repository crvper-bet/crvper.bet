import React, { useMemo, useRef, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, ReservationRecord, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  computeChronosVaultMultiplier,
  deriveChronosVaultAlarms
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

export default function ChronosVaultGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('chronos-vault', user, refreshUser);

  const [alarmCount, setAlarmCount] = useState(3);
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [revealedSafe, setRevealedSafe] = useState<number[]>([]);
  const [alarmHitIndex, setAlarmHitIndex] = useState<number | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const resRef = useRef<ReservationRecord | null>(null);
  const alarmsSetRef = useRef<Set<number>>(new Set());
  const pickingRef = useRef(false);

  const currentMult = useMemo(
    () => (revealedSafe.length > 0 ? computeChronosVaultMultiplier(alarmCount, revealedSafe.length) : 1.0),
    [alarmCount, revealedSafe.length]
  );
  const nextMult = useMemo(
    () => computeChronosVaultMultiplier(alarmCount, revealedSafe.length + 1),
    [alarmCount, revealedSafe.length]
  );

  const gridStates = useMemo(() => {
    const arr = Array<number>(25).fill(0);
    revealedSafe.forEach((idx) => {
      arr[idx] = 1;
    });
    if (alarmHitIndex !== null) {
      alarmsSetRef.current.forEach((idx) => {
        arr[idx] = 2;
      });
    }
    return arr;
  }, [revealedSafe, alarmHitIndex]);

  const handleArmVault = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { alarmCount });
    if (!rec) return;

    resRef.current = rec;
    alarmsSetRef.current = deriveChronosVaultAlarms(rec.serverSeed, rec.clientSeed, rec.nonce, alarmCount);
    s.commit(rec.idempotencyKey, 0, `Vault armed (${alarmCount} alarms)`);

    setRevealedSafe([]);
    setAlarmHitIndex(null);
    pickingRef.current = false;
    audioHaptics3D.play('chip');
    setRendererEvent({ type: 'bet_placed', intensity: 1 });
    setPhase('ACTIVE');
  };

  const handlePickTile = async (idx: number) => {
    if (phase !== 'ACTIVE' || pickingRef.current) return;
    if (revealedSafe.includes(idx)) return;
    pickingRef.current = true;

    try {
      if (alarmsSetRef.current.has(idx)) {
        setAlarmHitIndex(idx);
        setPhase('SETTLED');
        audioHaptics3D.play('bust');
        setRendererEvent({ type: 'bust', index: idx, intensity: 1.7 });
        if (resRef.current) {
          await s.settle(resRef.current.idempotencyKey, 0, `Alarm triggered on tumbler #${idx + 1}`);
          resRef.current = null;
        }
        return;
      }

      const nextSafe = [...revealedSafe, idx];
      setRevealedSafe(nextSafe);
      audioHaptics3D.play('vault_click', nextSafe.length);
      setRendererEvent({ type: 'step_safe', index: idx, intensity: 1.1 });

      const multNow = computeChronosVaultMultiplier(alarmCount, nextSafe.length);
      if (resRef.current) {
        s.commit(resRef.current.idempotencyKey, multNow, `Vault safe ${nextSafe.length} tumblers`);
      }

      // Auto-cashout if all safe tumblers uncovered
      if (nextSafe.length >= 25 - alarmCount) {
        await handleBankVault(multNow, nextSafe.length);
      }
    } finally {
      pickingRef.current = false;
    }
  };

  const handleBankVault = async (overrideMult?: number, overrideCount?: number) => {
    const rec = resRef.current;
    if (!rec || phase !== 'ACTIVE') return;
    const safeCount = overrideCount ?? revealedSafe.length;
    if (safeCount <= 0) return;

    const finalMult = overrideMult ?? computeChronosVaultMultiplier(alarmCount, safeCount);
    setPhase('SETTLED');
    audioHaptics3D.play('cashout');
    setRendererEvent({ type: 'cashout', intensity: 1.6 });
    await s.settle(rec.idempotencyKey, finalMult, `Vault banked (${safeCount} safe, ${alarmCount} alarms)`);
    resRef.current = null;
  };

  const handleRandomTile = () => {
    if (phase !== 'ACTIVE') return;
    const unrevealed = Array.from({ length: 25 }, (_, i) => i).filter((i) => !revealedSafe.includes(i));
    if (unrevealed.length > 0) {
      const pick = unrevealed[Math.floor(Math.random() * unrevealed.length)];
      void handlePickTile(pick);
    }
  };

  return (
    <Game3DShell
      gameId="chronos-vault"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: currentMult,
        progress: revealedSafe.length / Math.max(1, 25 - alarmCount),
        secondaryValue: alarmHitIndex !== null ? -1 : revealedSafe.length,
        accentHex: '#10b981',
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
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <label htmlFor="vault-alarms" className="font-bold text-slate-300 uppercase text-[11px]">
            Alarms (1–12)
          </label>
          <select
            id="vault-alarms"
            disabled={phase === 'ACTIVE'}
            value={alarmCount}
            onChange={(e) => setAlarmCount(Number(e.target.value))}
            className="min-h-[38px] px-2.5 rounded-lg bg-[#070b12] border border-slate-700 text-slate-100 font-bold num-slashed"
          >
            {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
              <option key={n} value={n}>{n} Alarms</option>
            ))}
          </select>
        </div>
        <div className="text-right num-slashed">
          <span className="text-[11px] text-slate-400">Next: </span>
          <span className="font-extrabold text-sky-300">{nextMult.toFixed(2)}×</span>
        </div>
      </div>

      {/* 5×5 Titanium Tumbler Grid */}
      <div className="grid grid-cols-5 gap-1.5">
        {Array.from({ length: 25 }, (_, idx) => {
          const isSafe = revealedSafe.includes(idx);
          const isAlarmShown = alarmHitIndex !== null && alarmsSetRef.current.has(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={phase !== 'ACTIVE' || isSafe}
              onClick={() => handlePickTile(idx)}
              aria-label={`Vault tumbler ${idx + 1}`}
              className={`min-h-[46px] rounded-xl font-black text-xs num-slashed border transition active:scale-95 ${
                isSafe
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : isAlarmShown
                  ? 'bg-rose-500/25 border-rose-500 text-rose-300'
                  : 'bg-[#192538] border-slate-700/80 text-slate-300 hover:border-sky-400/60 disabled:opacity-65'
              }`}
            >
              {isSafe ? '◆' : isAlarmShown ? '✕' : `#${idx + 1}`}
            </button>
          );
        })}
      </div>

      {phase === 'ACTIVE' ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleRandomTile}
            className="min-h-[46px] rounded-xl game3d-elevated hover:border-sky-400 text-sky-200 font-extrabold text-xs whitespace-nowrap"
          >
            RANDOM TILE
          </button>
          <button
            type="button"
            disabled={revealedSafe.length === 0}
            onClick={() => handleBankVault()}
            className="min-h-[46px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-xs num-slashed whitespace-nowrap disabled:opacity-50"
          >
            BANK VAULT ({currentMult.toFixed(2)}×)
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleArmVault}
          className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97]"
        >
          ARM VAULT
        </button>
      )}
    </Game3DShell>
  );
}
