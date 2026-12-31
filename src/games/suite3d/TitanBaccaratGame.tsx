import React, { useState } from 'react';
import Game3DShell from '../../components/game/Game3DShell.tsx';
import { useAuth } from '../../context/AuthContext.jsx';
import type { RendererEvent, RoundPhase } from '../../lib/gameEngine/types.ts';
import {
  deriveTitanBaccaratRound,
  evaluateTitanBaccaratPayout,
  type BaccaratZone,
  type PlayingCard
} from '../../lib/gameEngine/math.ts';
import { audioHaptics3D } from '../../lib/gameEngine/audioHaptics.ts';
import { use3DGameSession } from './use3DGameSession.ts';

const ZONES: { zone: BaccaratZone; odds: string }[] = [
  { zone: 'PLAYER', odds: '2.00×' },
  { zone: 'TIE', odds: '9.00×' },
  { zone: 'BANKER', odds: '1.95×' }
];

function CardPill({ card }: { card: PlayingCard }) {
  const isRed = card.suit === 'H' || card.suit === 'D';
  const symbol = card.suit === 'S' ? '♠' : card.suit === 'H' ? '♥' : card.suit === 'D' ? '♦' : '♣';
  return (
    <span
      className={`inline-flex items-center justify-center w-9 h-12 rounded-lg bg-slate-100 border border-slate-300 shadow text-xs font-black num-slashed ${
        isRed ? 'text-rose-600' : 'text-slate-900'
      }`}
    >
      {card.rank}
      {symbol}
    </span>
  );
}

export default function TitanBaccaratGame({
  onBack,
  onGoToDeposit
}: {
  onBack: () => void;
  onGoToDeposit?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const s = use3DGameSession('titan-baccarat-3d', user, refreshUser);

  const [betZone, setBetZone] = useState<BaccaratZone>('BANKER');
  const [lastZone, setLastZone] = useState<BaccaratZone>('BANKER');
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [shoeRemaining, setShoeRemaining] = useState(416);
  const [handState, setHandState] = useState<{
    playerCards: PlayingCard[];
    bankerCards: PlayingCard[];
    playerTotal: number;
    bankerTotal: number;
    winner: BaccaratZone | null;
    natural: boolean;
  }>({
    playerCards: [],
    bankerCards: [],
    playerTotal: 0,
    bankerTotal: 0,
    winner: null,
    natural: false
  });
  const [rendererEvent, setRendererEvent] = useState<RendererEvent | null>(null);

  const handleDeal = async () => {
    if (phase === 'ACTIVE') return;
    const rec = await s.reserve(undefined, { betZone });
    if (!rec) return;

    setLastZone(betZone);
    setPhase('ACTIVE');
    const round = deriveTitanBaccaratRound(rec.serverSeed, rec.clientSeed, rec.nonce);
    const outcome = evaluateTitanBaccaratPayout(round.winner, betZone, rec.stakeInr);
    s.commit(rec.idempotencyKey, outcome.multiplier, `${round.winner} (${round.playerTotal} vs ${round.bankerTotal})`);

    setHandState({
      playerCards: [],
      bankerCards: [],
      playerTotal: 0,
      bankerTotal: 0,
      winner: null,
      natural: false
    });

    await new Promise((r) => setTimeout(r, 180));
    audioHaptics3D.play('card_snap');
    setHandState((prev) => ({ ...prev, playerCards: round.playerCards.slice(0, 2) }));

    await new Promise((r) => setTimeout(r, 200));
    audioHaptics3D.play('card_snap');
    setHandState({
      playerCards: round.playerCards,
      bankerCards: round.bankerCards,
      playerTotal: round.playerTotal,
      bankerTotal: round.bankerTotal,
      winner: round.winner,
      natural: round.natural
    });

    setShoeRemaining((prev) => (prev - round.shoeCardsConsumed < 52 ? 416 : prev - round.shoeCardsConsumed));
    audioHaptics3D.play(outcome.won ? 'win' : 'bust');
    setRendererEvent({ type: outcome.won ? 'cashout' : 'bust', intensity: 1.4 });
    await s.settle(
      rec.idempotencyKey,
      outcome.multiplier,
      `${round.winner} won • P:${round.playerTotal} vs B:${round.bankerTotal}`
    );
    setPhase('SETTLED');
  };

  return (
    <Game3DShell
      gameId="titan-baccarat-3d"
      userId={user?.id || ''}
      walletBalance={s.balance}
      phase={phase}
      rendererState={{
        phase,
        elapsedSec: 0,
        multiplier: handState.winner === betZone ? 2 : 1,
        progress: (416 - shoeRemaining) / 416,
        secondaryValue: handState.winner === betZone ? 1 : 0,
        accentHex: '#eab308'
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
        <div className="w-full max-w-sm space-y-2">
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 px-1">
            <span>PLAYER ({handState.playerTotal})</span>
            <span className="text-amber-300 num-slashed">Shoe: {shoeRemaining}/416</span>
            <span>BANKER ({handState.bankerTotal})</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="min-h-[54px] flex items-center justify-center gap-1 rounded-xl bg-[#070b12]/70 border border-slate-700/70 p-1.5">
              {handState.playerCards.length > 0
                ? handState.playerCards.map((c, idx) => <CardPill key={idx} card={c} />)
                : <span className="text-[11px] text-slate-500">Player Hand</span>}
            </div>
            <div className="min-h-[54px] flex items-center justify-center gap-1 rounded-xl bg-[#070b12]/70 border border-slate-700/70 p-1.5">
              {handState.bankerCards.length > 0
                ? handState.bankerCards.map((c, idx) => <CardPill key={idx} card={c} />)
                : <span className="text-[11px] text-slate-500">Banker Hand</span>}
            </div>
          </div>
          {handState.winner && (
            <div className="text-center text-xs font-black text-emerald-300">
              {handState.winner} WINS {handState.natural ? '• NATURAL' : ''}
            </div>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {ZONES.map((z) => (
          <button
            key={z.zone}
            type="button"
            disabled={phase === 'ACTIVE'}
            onClick={() => {
              audioHaptics3D.play('chip');
              setBetZone(z.zone);
            }}
            className={`min-h-[50px] rounded-xl border flex flex-col items-center justify-center transition ${
              betZone === z.zone
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-[#192538] border-slate-700 text-slate-200'
            }`}
          >
            <span className="text-xs font-black">{z.zone}</span>
            <span className="text-[10px] font-bold text-emerald-400 num-slashed">{z.odds}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          disabled={phase === 'ACTIVE'}
          onClick={() => {
            audioHaptics3D.play('tap');
            setBetZone(lastZone);
          }}
          className="min-h-[48px] rounded-xl game3d-elevated text-xs font-extrabold text-slate-200 disabled:opacity-50"
        >
          REBET
        </button>
        <button
          type="button"
          disabled={phase === 'ACTIVE'}
          onClick={handleDeal}
          className="col-span-3 min-h-[48px] rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#04140e] font-black text-sm whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60"
        >
          {phase === 'ACTIVE' ? 'DEALING PUNTO BANCO...' : `DEAL (${betZone})`}
        </button>
      </div>
    </Game3DShell>
  );
}
