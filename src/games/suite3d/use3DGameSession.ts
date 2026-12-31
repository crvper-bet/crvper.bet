import { useCallback, useEffect, useState } from 'react';
import type {
  GameId,
  GuardrailConfig,
  GuardrailState,
  ReservationRecord,
  SettlementReceipt
} from '../../lib/gameEngine/types.ts';
import { generateRandomSeedHex, sha256HexSync } from '../../lib/gameEngine/rng.ts';
import {
  commitBetOutcome,
  getRecent3DReceipts,
  makeBetIdempotencyKey,
  reserveBetAtomic,
  settleBetAtomic
} from '../../lib/gameEngine/walletBridge.ts';
import {
  createInitialGuardrailConfig,
  createInitialGuardrailState,
  stepGuardrailAfterRound,
  stepGuardrailOnError
} from '../../lib/gameEngine/guardrails.ts';

export function use3DGameSession(
  gameId: GameId,
  user: { id: string; walletBalance?: number } | null,
  refreshUser?: () => void
) {
  const [stakeInput, setStakeInput] = useState('20');
  const [clientSeed, setClientSeed] = useState(() => generateRandomSeedHex(8));
  const [nonce, setNonce] = useState(1);
  const [serverSeedHash, setServerSeedHash] = useState(() => sha256HexSync(generateRandomSeedHex(16)));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [winReceipt, setWinReceipt] = useState<SettlementReceipt | null>(null);
  const [history, setHistory] = useState<SettlementReceipt[]>(() =>
    getRecent3DReceipts(30).filter((r) => r.gameId === gameId)
  );
  const [guardConfig, setGuardConfig] = useState<GuardrailConfig>(() =>
    createInitialGuardrailConfig(20)
  );
  const [guardState, setGuardState] = useState<GuardrailState>(() =>
    createInitialGuardrailState(20)
  );

  // Pause auto-bet cleanly if user switches tabs
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        setGuardConfig((prev) => (prev.enabled ? { ...prev, enabled: false } : prev));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const balance = Number(user?.walletBalance || 0);

  const reserve = useCallback(
    async (
      stakeOverride?: number,
      modeParams: Record<string, number | string | boolean> = {}
    ): Promise<ReservationRecord | null> => {
      setErrorMsg(null);
      if (!user?.id) {
        setErrorMsg('Please sign in to place a bet.');
        return null;
      }
      const stake = stakeOverride ?? Number(stakeInput);
      const idempotencyKey = makeBetIdempotencyKey(gameId, nonce);
      try {
        const rec = await reserveBetAtomic({
          idempotencyKey,
          userId: user.id,
          gameId,
          stakeInr: stake,
          clientSeed,
          nonce,
          modeParams,
          walletBalanceInr: Number(user.walletBalance || 0)
        });
        setServerSeedHash(rec.serverSeedHash);
        refreshUser?.();
        return rec;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reserve bet stake.';
        setErrorMsg(msg);
        setGuardState((st) => stepGuardrailOnError(guardConfig, st, msg));
        return null;
      }
    },
    [user?.id, user?.walletBalance, stakeInput, gameId, nonce, clientSeed, refreshUser, guardConfig]
  );

  const commit = useCallback(
    (idempotencyKey: string, mult: number, summary?: string) => {
      return commitBetOutcome(idempotencyKey, mult, summary);
    },
    []
  );

  const settle = useCallback(
    async (idempotencyKey: string, multiplier: number, summary?: string) => {
      const receipt = await settleBetAtomic({
        idempotencyKey,
        multiplier,
        summary,
        source: 'live'
      });
      refreshUser?.();
      setHistory((prev) => [receipt, ...prev.filter((r) => r.betId !== receipt.betId)].slice(0, 20));
      if (receipt.totalPayoutInr > 0) {
        setWinReceipt(receipt);
      } else {
        setWinReceipt(null);
      }
      setNonce((n) => n + 1);
      setGuardState((st) =>
        stepGuardrailAfterRound(guardConfig, st, receipt.profitInr, receipt.totalPayoutInr > 0)
      );
      return receipt;
    },
    [refreshUser, guardConfig]
  );

  const handleReconciled = useCallback(
    (recs: SettlementReceipt[]) => {
      const mine = recs.filter((r) => r.gameId === gameId);
      if (mine.length > 0) {
        refreshUser?.();
        setHistory((prev) => [...mine, ...prev].slice(0, 20));
      }
    },
    [gameId, refreshUser]
  );

  return {
    balance,
    stakeInput,
    setStakeInput,
    clientSeed,
    setClientSeed,
    nonce,
    serverSeedHash,
    errorMsg,
    setErrorMsg,
    winReceipt,
    history,
    guardConfig,
    setGuardConfig,
    guardState,
    reserve,
    commit,
    settle,
    handleReconciled
  };
}
