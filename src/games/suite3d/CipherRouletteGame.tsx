import React, { useMemo, useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  deriveCipherRoulettePocket,
  evaluateRouletteBet,
  getRouletteColor,
  type RouletteBetType,
  type RouletteChipBet
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

const OUTSIDE_BETS: { type: RouletteBetType; label: string; odds: string }[] = [
  { type: 'RED', label: 'RED', odds: '2×' },
  { type: 'BLACK', label: 'BLACK', odds: '2×' },
  { type: 'EVEN', label: 'EVEN', odds: '2×' },
  { type: 'ODD', label: 'ODD', odds: '2×' },
  { type: 'LOW', label: '1–18', odds: '2×' },
  { type: 'HIGH', label: '19–36', odds: '2×' },
  { type: 'DOZEN_1', label: '1st 12', odds: '3×' },
  { type: 'DOZEN_2', label: '2nd 12', odds: '3×' },
  { type: 'DOZEN_3', label: '3rd 12', odds: '3×' }
];

export default function CipherRouletteGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('cipher-roulette', user, refreshUser);

  const [selectedType, setSelectedType] = useState<RouletteBetType>('RED');
  const [straightNum, setStraightNum] = useState(17);
  const [chips, setChips] = useState<RouletteChipBet[]>([]);
  const [lastChips, setLastChips] = useState<RouletteChipBet[]>([]);
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [landedPocket, setLandedPocket] = useState<number | null>(null);
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const totalChipStake = useMemo(
    () => chips.reduce((sum, c) => sum + c.stakeInr, 0),
    [chips]
  );

  const addChip = (type: RouletteBetType, number?: number) => {
    if (phase === 'ACTIVE') return;
    const chipAmt = Math.max(10, Number(s.stakeInput) || 10);
    audioHaptics3D.play('chip');
    setChips((prev) => [...prev, { type, number, stakeInr: chipAmt }]);
  };

  const handleSpin = async () => {
    if (phase === 'ACTIVE') return;
    const activeBets: RouletteChipBet[] =
      chips.length > 0
        ? chips
        : [
            {
              type: selectedType,
              number: selectedType === 'STRAIGHT' ? straightNum : undefined,
              stakeInr: Number(s.stakeInput) || 20
            }
          ];
    const sumStake = activeBets.reduce((acc, b) => acc + b.stakeInr, 0);
    const rec = await s.reserve(sumStake, { bets: activeBets.length });
    if (!rec) return;

    setLastChips(activeBets);
    setPhase('ACTIVE');
    audioHaptics3D.play('rotor_tick');
    setRendererEvent({ type: 'spin_start', intensity: 1.4 });

    const pocket = deriveCipherRoulettePocket(rec.serverSeed, rec.clientSeed, rec.nonce);
    let totalReturn = 0;
    for (const b of activeBets) {
      totalReturn += evaluateRouletteBet(pocket, b).totalReturnInr;
    }
    const netMult = Number((totalReturn / sumStake).toFixed(4));
    s.commit(rec.idempotencyKey, netMult, `Pocket #${pocket} (${getRouletteColor(pocket)})`);

    await new Promise((r) => setTimeout(r, 520));

    setLandedPocket(pocket);
    const won = totalReturn > 0;
    audioHaptics3D.play(won ? 'win' : 'bust');
    setRendererEvent({ type: won ? 'cashout' : 'bust', intensity: 1.6 });
    await s.settle(
      rec.idempotencyKey,
      netMult,
      `Pocket ${pocket} (${getRouletteColor(pocket)}) • ${activeBets.length} bet(s)`
    );
    setPhase('SETTLED');
  };

  const landedColor = landedPocket !== null ? getRouletteColor(landedPocket) : null;

  return (
    <Game3DShell
      gameId="cipher-roulette"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: landedPocket ?? 0,
        progress: landedPocket !== null ? landedPocket / 36 : 0,
        secondaryValue: landedPocket ?? 0,
        accentHex: '#10b981'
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
        <div className="flex flex-col items-center gap-1.5 text-center">
          <div
            className={`inline-flex items-center justify-center w-16 h-16 rounded-full border-2 font-black text-2xl num-slashed ${
              landedColor === 'RED'
                ? 'bg-rose-600/85 border-rose-300 text-white'
                : landedColor === 'GREEN'
                ? 'bg-emerald-600/85 border-emerald-300 text-white'
                : landedColor === 'BLACK'
                ? 'bg-[#070b12]/90 border-sky-400 text-white'
                : 'bg-[#121b2a]/85 border-slate-600 text-slate-200'
            }`}
          >
            {landedPocket !== null ? landedPocket : '37'}
          </div>
          <span className="inline-block px-3 py-0.5 rounded-full bg-[#070b12]/80 backdrop-blur-sm border border-slate-700/70 text-[11px] font-bold text-slate-100 shadow">
            {landedPocket !== null ? `Landed ${landedPocket} • ${landedColor}` : '37-Pocket European Rotor'}
          </span>
        </div>
      }
    >
      {/* Outside Bet Quick Grid */}
      <div className="grid grid-cols-3 gap-1.5">
        {OUTSIDE_BETS.map((b) => {
          const active = chips.length === 0 && selectedType === b.type;
          const count = chips.filter((c) => c.type === b.type).length;
          return (
            <button
              key={b.type}
              type="button"
              disabled={phase === 'ACTIVE'}
              onClick={() => {
                setSelectedType(b.type);
                addChip(b.type);
              }}
              className={`min-h-[42px] px-2 rounded-xl text-xs font-extrabold border flex items-center justify-between whitespace-nowrap ${
                active || count > 0
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#192538] border-slate-700 text-slate-200'
              }`}
            >
              <span>{b.label}</span>
              <span className="text-[10px] text-emerald-400 num-slashed">
                {count > 0 ? `(${count})` : b.odds}
              </span>
            </button>
          );
        })}
      </div>

      {/* Straight Number + Clear/2x/Rebet Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 items-center">
        <div className="col-span-2 flex items-center gap-1.5">
          <label htmlFor="roulette-straight" className="text-[11px] font-bold text-slate-300 whitespace-nowrap">
            Straight #
          </label>
          <input
            id="roulette-straight"
            type="number"
            min={0}
            max={36}
            value={straightNum}
            onChange={(e) => setStraightNum(Math.min(36, Math.max(0, Number(e.target.value) || 0)))}
            className="w-16 min-h-[38px] px-2 rounded-lg bg-[#070b12] border border-slate-700 text-slate-100 font-bold text-xs num-slashed"
          />
          <button
            type="button"
            disabled={phase === 'ACTIVE'}
            onClick={() => {
              setSelectedType('STRAIGHT');
              addChip('STRAIGHT', straightNum);
            }}
            className="flex-1 min-h-[38px] px-2.5 rounded-lg game3d-elevated text-xs font-bold text-amber-300 whitespace-nowrap"
          >
            +Chip (36×)
          </button>
        </div>

        <button
          type="button"
          disabled={phase === 'ACTIVE' || chips.length === 0}
          onClick={() => setChips((prev) => prev.map((c) => ({ ...c, stakeInr: c.stakeInr * 2 })))}
          className="min-h-[38px] rounded-lg game3d-elevated text-xs font-bold text-slate-200 disabled:opacity-50"
        >
          Double 2×
        </button>

        <button
          type="button"
          disabled={phase === 'ACTIVE'}
          onClick={() => (chips.length > 0 ? setChips([]) : setChips(lastChips))}
          className="min-h-[38px] rounded-lg game3d-elevated text-xs font-bold text-slate-200"
        >
          {chips.length > 0 ? 'Clear' : 'Rebet'}
        </button>
      </div>

      <button
        type="button"
        disabled={phase === 'ACTIVE'}
        onClick={handleSpin}
        className="w-full min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm num-slashed whitespace-nowrap transition active:scale-[0.97]"
      >
        {phase === 'ACTIVE'
          ? 'ROTOR SPINNING...'
          : `SPIN ROTOR (₹${(totalChipStake > 0 ? totalChipStake : Number(s.stakeInput) || 20).toFixed(0)})`}
      </button>
    </Game3DShell>
  );
}
