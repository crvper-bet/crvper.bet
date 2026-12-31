import type { GuardrailConfig, GuardrailState } from './types.ts';
import { floorInr, MAX_STAKE_INR, MIN_STAKE_INR } from './math.ts';

export function createInitialGuardrailConfig(baseStakeInr = 20): GuardrailConfig {
  return {
    enabled: false,
    maxRounds: 10,
    stopOnProfitInr: 0,
    stopOnLossInr: 0,
    onWinMultiplier: 1,
    onLossMultiplier: 1,
    baseStakeInr,
    maxConsecutiveErrors: 3
  };
}

export function createInitialGuardrailState(baseStakeInr = 20): GuardrailState {
  return {
    roundsPlayed: 0,
    netProfitInr: 0,
    currentStakeInr: baseStakeInr,
    consecutiveErrors: 0,
    haltedReason: null
  };
}

export function stepGuardrailAfterRound(
  config: GuardrailConfig,
  state: GuardrailState,
  roundProfitInr: number,
  won: boolean
): GuardrailState {
  const roundsPlayed = state.roundsPlayed + 1;
  const netProfitInr = Number((state.netProfitInr + roundProfitInr).toFixed(2));
  const scale = won ? config.onWinMultiplier : config.onLossMultiplier;
  const scaled = Math.min(
    MAX_STAKE_INR,
    Math.max(MIN_STAKE_INR, floorInr(state.currentStakeInr * (scale > 0 ? scale : 1)))
  );
  const nextStake = scale === 1 ? config.baseStakeInr : scaled;

  let haltedReason: string | null = null;
  if (config.maxRounds > 0 && roundsPlayed >= config.maxRounds) {
    haltedReason = `Auto-play completed ${roundsPlayed} rounds.`;
  } else if (config.stopOnProfitInr > 0 && netProfitInr >= config.stopOnProfitInr) {
    haltedReason = `Take-profit target reached (+₹${netProfitInr.toFixed(2)}).`;
  } else if (config.stopOnLossInr > 0 && netProfitInr <= -Math.abs(config.stopOnLossInr)) {
    haltedReason = `Stop-loss limit reached (-₹${Math.abs(netProfitInr).toFixed(2)}).`;
  }

  return {
    roundsPlayed,
    netProfitInr,
    currentStakeInr: nextStake,
    consecutiveErrors: 0,
    haltedReason
  };
}

export function stepGuardrailOnError(
  config: GuardrailConfig,
  state: GuardrailState,
  errorMessage: string
): GuardrailState {
  const consecutiveErrors = state.consecutiveErrors + 1;
  const haltedReason =
    consecutiveErrors >= Math.max(1, config.maxConsecutiveErrors)
      ? `Auto-play paused after ${consecutiveErrors} consecutive errors: ${errorMessage}`
      : null;

  return {
    ...state,
    consecutiveErrors,
    haltedReason
  };
}
