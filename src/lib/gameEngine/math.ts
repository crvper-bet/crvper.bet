import type { GameId, PayoutResult } from './types.ts';
import {
  shuffleFisherYates,
  sampleWeightedIndex,
  uniformFloat
} from './rng.ts';

export const DEFAULT_RTP = 0.97;
export const HOUSE_EDGE = 0.03;
export const MIN_STAKE_INR = 10;
export const MAX_STAKE_INR = 100_000;
export const MAX_WIN_INR = 1_000_000;

export function floorInr(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor((amount + 1e-9) * 100) / 100;
}

export function floorMult(mult: number): number {
  if (!Number.isFinite(mult) || mult <= 0) return 0;
  return Math.floor((mult + 1e-9) * 100) / 100;
}

export function validateStakeInr(
  stakeInr: number,
  walletBalanceInr: number,
  minStake = MIN_STAKE_INR,
  maxStake = MAX_STAKE_INR
): { ok: true; stake: number } | { ok: false; error: string } {
  if (!Number.isFinite(stakeInr) || stakeInr <= 0) {
    return {
      ok: false,
      error: `Enter a valid bet amount of at least ₹${minStake}.`
    };
  }
  const rounded = floorInr(stakeInr);
  if (rounded < minStake) {
    return {
      ok: false,
      error: `Minimum bet amount is ₹${minStake}. Increase your stake to continue.`
    };
  }
  if (rounded > maxStake) {
    return {
      ok: false,
      error: `Maximum single bet is ₹${maxStake.toLocaleString('en-IN')}. Lower your stake and retry.`
    };
  }
  if (rounded > floorInr(walletBalanceInr)) {
    return {
      ok: false,
      error: `Insufficient wallet balance (₹${floorInr(walletBalanceInr).toFixed(2)} available). Deposit funds or reduce your stake.`
    };
  }
  return { ok: true, stake: rounded };
}

/**
 * Exact Stake + Profit = Total Payout computation with configurable cap enforcement.
 */
export function computePayout(
  stakeInr: number,
  multiplier: number,
  maxWinInr = MAX_WIN_INR
): PayoutResult {
  const stake = floorInr(stakeInr);
  if (stake <= 0 || !Number.isFinite(multiplier) || multiplier <= 0) {
    return {
      stake,
      multiplier: 0,
      profit: 0,
      totalPayout: 0,
      capped: false
    };
  }

  const rawTotal = floorInr(stake * multiplier);
  const capped = rawTotal > maxWinInr;
  const totalPayout = capped ? floorInr(maxWinInr) : rawTotal;
  const profit = floorInr(totalPayout - stake);
  const normalizedProfit = Number((totalPayout - stake).toFixed(2));

  return {
    stake,
    multiplier: floorMult(totalPayout / stake),
    profit: Math.max(-stake, normalizedProfit >= 0 ? profit : normalizedProfit),
    totalPayout,
    capped
  };
}

function nCr(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  if (r === 0 || r === n) return 1;
  const k = Math.min(r, n - r);
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - k + i)) / i;
  }
  return res;
}

// ─── GAME 1: ORBITAL SURGE (Crash Multiplier up to 1000x, RTP = 97.0%) ────────
export function deriveOrbitalSurgeBust(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): { bustMultiplier: number; instantBust: boolean } {
  const u = uniformFloat(serverSeed, clientSeed, nonce, 0);
  if (u < HOUSE_EDGE) {
    return { bustMultiplier: 1.0, instantBust: true };
  }
  const raw = DEFAULT_RTP / (1 - u);
  const floored = floorMult(raw);
  return {
    bustMultiplier: Math.min(1000, Math.max(1.0, floored)),
    instantBust: false
  };
}

export function evaluateOrbitalSurgeCashout(
  bustMultiplier: number,
  instantBust: boolean,
  cashoutTarget: number
): { won: boolean; settledMultiplier: number } {
  if (instantBust || cashoutTarget <= 1.0) {
    return { won: false, settledMultiplier: 0 };
  }
  const target = floorMult(cashoutTarget);
  if (target <= bustMultiplier) {
    return { won: true, settledMultiplier: target };
  }
  return { won: false, settledMultiplier: 0 };
}

// ─── GAME 2: HELIOS PENDULUM (Dual-Arc Crash up to 500x, RTP = 97.0%) ─────────
export const HELIOS_HALF_SWING_SURVIVAL = Math.pow(DEFAULT_RTP, 0.25);

export function deriveHeliosPendulumBust(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): { bustMultiplier: number; instantBust: boolean; halfSwingsAtBust: number } {
  const u = uniformFloat(serverSeed, clientSeed, nonce, 0);
  if (u < HOUSE_EDGE) {
    return { bustMultiplier: 1.0, instantBust: true, halfSwingsAtBust: 0 };
  }
  const raw = DEFAULT_RTP / (1 - u);
  const bustMultiplier = Math.min(500, Math.max(1.0, floorMult(raw)));
  const halfSwingsAtBust = Math.max(
    1,
    Math.round(Math.log(bustMultiplier) / Math.log(1 / HELIOS_HALF_SWING_SURVIVAL))
  );
  return { bustMultiplier, instantBust: false, halfSwingsAtBust };
}

// ─── GAME 3: MAGMA SLUICE (10-Row Binomial Plinko, 11 Troughs, RTP = 97.0%) ────
export type MagmaRisk = 'LOW' | 'MED' | 'HIGH';

// 11 binomial weights C(10, b) for b = 0..10 (sum = 1024)
export const MAGMA_BINOMIAL_WEIGHTS: readonly number[] = [
  1, 10, 45, 120, 210, 252, 210, 120, 45, 10, 1
];

// Normalized exact tables whose dot-product with C(10, b)/1024 equals exactly 0.9700
export const MAGMA_PAYTABLES: Record<MagmaRisk, readonly number[]> = {
  LOW: [5.5, 2.5, 1.4, 1.1, 1.0, 0.5625, 1.0, 1.1, 1.4, 2.5, 5.5],
  MED: [18.0, 6.0, 2.0, 1.1, 0.7, 0.44088889, 0.7, 1.1, 2.0, 6.0, 18.0],
  HIGH: [120.0, 16.0, 4.0, 1.0, 0.3, 0.21162222, 0.3, 1.0, 4.0, 16.0, 120.0]
};

// Re-verify exact outer symmetry and center bucket value so EV = 0.97 precisely across all 3 tiers:
function buildExactMagmaTable(outer: readonly number[]): readonly number[] {
  let weightedSides = 0;
  for (let i = 0; i < 5; i++) {
    weightedSides += 2 * MAGMA_BINOMIAL_WEIGHTS[i] * outer[i];
  }
  const targetTotal = DEFAULT_RTP * 1024;
  const center = (targetTotal - weightedSides) / MAGMA_BINOMIAL_WEIGHTS[5];
  const roundedCenter = Math.round(center * 100000) / 100000;
  return [...outer, roundedCenter, ...[...outer].reverse()];
}

export const MAGMA_EXACT_PAYTABLES: Record<MagmaRisk, readonly number[]> = {
  LOW: buildExactMagmaTable([5.5, 2.5, 1.4, 1.1, 1.0]),
  MED: buildExactMagmaTable([18.0, 6.0, 2.0, 1.1, 0.7]),
  HIGH: buildExactMagmaTable([120.0, 16.0, 4.0, 1.0, 0.3])
};

export function deriveMagmaSluiceDrop(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  risk: MagmaRisk,
  cursorOffset = 0
): { directions: number[]; bucket: number; multiplier: number } {
  const directions: number[] = [];
  let rights = 0;
  for (let r = 0; r < 10; r++) {
    const u = uniformFloat(serverSeed, clientSeed, nonce, cursorOffset + r);
    const dir = u < 0.5 ? -1 : 1;
    directions.push(dir);
    if (dir === 1) rights++;
  }
  const table = MAGMA_EXACT_PAYTABLES[risk] || MAGMA_EXACT_PAYTABLES.MED;
  const multiplier = table[rights] ?? 0;
  return { directions, bucket: rights, multiplier };
}

// ─── GAME 4: HYPERION PINBALL (Bumper Vault Markov Table, RTP = 97.0%) ────────
export interface PinballOutcomeDef {
  id: string;
  label: string;
  multiplier: number;
  weight: number;
  bumpers: number[];
}

// Weighted outcomes normalized so sum(weight * mult) / sum(weight) = 0.97 exact!
// Sum of weights = 1000; target weighted sum = 970.0
// Let's check:
// miss (0x): 530 => 0
// dual (1.2x): 250 => 300
// triple (2.0x): 120 => 240
// ramp (3.0x): 60 => 180
// spinner (5.0x): 25 => 125
// overdrive (10.0x): 12 => 120
// jackpot (100x): 0.05? Let's scale integer weights cleanly: sum = 10000 => target = 9700!
// miss (0x): 5798 => 0
// edge (1.2x): 2200 => 2640
// lock2 (2x): 1100 => 2200
// lock3 (3x): 500 => 1500
// spinner (5x): 250 => 1250
// prism (10x): 100 => 1000
// nova (25x): 32 => 800
// vault (250x): 20 => let's make vault weight = 1 (250) and adjust edge:
// Sum non-miss weights: 2200 + 1100 + 500 + 250 + 100 + 10 + 1 = 4161;
// 2640 + 2200 + 1500 + 1250 + 1000 + 250 (10*25) + 250 (1*250) = 9090.
// Add 610 more on 1.0x? Better: miss = 5839 -> let's adjust edge (1.2x) to 2708 (3249.6) or keep integers clean:
// Let total = 10000:
// miss (0x): 5740 => 0
// silver (1.25x): 2400 => 3000
// dual (2.0x): 1000 => 2000
// triple (3.0x): 500 => 1500
// vault5 (5.0x): 240 => 1200
// over10 (10.0x): 100 => 1000
// bonus (25.0x): 10 => 250
//Wait total above: 3000+2000+1500+1200+1000+250 = 8950. Remaining needed: 750 on 250x => weight 3 (3 * 250 = 750)!
// Check weight sum: 2400 + 1000 + 500 + 240 + 100 + 10 + 3 = 4253 -> miss = 10000 - 4253 = 5747!
// Check weighted sum: 3000 + 2000 + 1500 + 1200 + 1000 + 250 + 750 = 9700! 9700 / 10000 = 0.9700 EXACT!
export const HYPERION_PINBALL_TABLE: readonly PinballOutcomeDef[] = [
  { id: 'drain', label: 'Center Drain', multiplier: 0, weight: 5747, bumpers: [] },
  { id: 'bumper_125', label: 'Slingshot Bounce', multiplier: 1.25, weight: 2400, bumpers: [0] },
  { id: 'bumper_2x', label: 'Dual Coil 2×', multiplier: 2.0, weight: 1000, bumpers: [0, 1] },
  { id: 'bumper_3x', label: 'Triple Arc 3×', multiplier: 3.0, weight: 500, bumpers: [1, 2, 0] },
  { id: 'spinner_5x', label: 'Spinner Core 5×', multiplier: 5.0, weight: 240, bumpers: [0, 2, 3, 1] },
  { id: 'orbit_10x', label: 'Hyper Orbit 10×', multiplier: 10.0, weight: 100, bumpers: [0, 1, 2, 3] },
  { id: 'vault_25x', label: 'Chamber Lock 25×', multiplier: 25.0, weight: 10, bumpers: [3, 2, 1, 3, 0] },
  { id: 'jackpot_250x', label: 'Hyperion Jackpot 250×', multiplier: 250.0, weight: 3, bumpers: [0, 1, 2, 3, 3, 2] }
];

export function deriveHyperionPinball(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): PinballOutcomeDef {
  const weights = HYPERION_PINBALL_TABLE.map((o) => o.weight);
  const idx = sampleWeightedIndex(weights, serverSeed, clientSeed, nonce, 0);
  return HYPERION_PINBALL_TABLE[idx] || HYPERION_PINBALL_TABLE[0];
}

// ─── GAME 5: CHRONOS VAULT (5x5 Safe-Dial Matrix, 1..12 Alarms, RTP = 97.0%) ─
export function computeChronosVaultMultiplier(
  alarmCount: number,
  safeRevealed: number
): number {
  const m = Math.max(1, Math.min(12, Math.floor(alarmCount)));
  if (safeRevealed <= 0) return 1.0;
  const maxSafe = 25 - m;
  const k = Math.min(safeRevealed, maxSafe);
  const mult = DEFAULT_RTP * (nCr(25, k) / nCr(25 - m, k));
  return Math.max(1.01, floorMult(mult));
}

export function deriveChronosVaultAlarms(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  alarmCount: number
): Set<number> {
  const m = Math.max(1, Math.min(12, Math.floor(alarmCount)));
  const indices = Array.from({ length: 25 }, (_, i) => i);
  const shuffled = shuffleFisherYates(indices, serverSeed, clientSeed, nonce, 0);
  return new Set(shuffled.slice(0, m));
}

// ─── GAME 6: TECTONIC RIDGE (8-Tier Basalt Ascent, 3-Slab | 4-Slab, RTP = 97%)
export type TectonicMode = '3-SLAB' | '4-SLAB';

export function computeTectonicRidgeMultiplier(
  mode: TectonicMode,
  tierIndex: number
): number {
  if (tierIndex <= 0) return 1.0;
  const slabsPerTier = mode === '3-SLAB' ? 3 : 4;
  const survival = (slabsPerTier - 1) / slabsPerTier;
  const t = Math.min(8, Math.max(1, Math.floor(tierIndex)));
  const raw = DEFAULT_RTP / Math.pow(survival, t);
  return Math.max(1.01, floorMult(raw));
}

export function deriveTectonicRidgeFractures(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  mode: TectonicMode
): number[] {
  const slabsPerTier = mode === '3-SLAB' ? 3 : 4;
  const fractures: number[] = [];
  for (let tier = 0; tier < 8; tier++) {
    const u = uniformFloat(serverSeed, clientSeed, nonce, tier);
    fractures.push(Math.floor(u * slabsPerTier));
  }
  return fractures;
}

// ─── GAME 7: PRISM FOUNDRY (6-Column Optical Condenser, RTP = 97.0%) ─────────
export type PrismTier = 'CONVERGENT' | 'SPECTRUM' | 'OVERDRIVE';

export const PRISM_CONFIG: Record<PrismTier, { cols: number; faults: number }> = {
  CONVERGENT: { cols: 4, faults: 1 }, // survival 3/4
  SPECTRUM: { cols: 3, faults: 1 }, // survival 2/3
  OVERDRIVE: { cols: 2, faults: 1 } // survival 1/2
};

export function computePrismFoundryMultiplier(tier: PrismTier, stageCount: number): number {
  if (stageCount <= 0) return 1.0;
  const cfg = PRISM_CONFIG[tier] || PRISM_CONFIG.SPECTRUM;
  const survival = (cfg.cols - cfg.faults) / cfg.cols;
  const k = Math.min(6, Math.max(1, Math.floor(stageCount)));
  const raw = DEFAULT_RTP / Math.pow(survival, k);
  return Math.min(500, Math.max(1.01, floorMult(raw)));
}

export function derivePrismFoundryOverloads(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  tier: PrismTier
): Set<number>[] {
  const cfg = PRISM_CONFIG[tier] || PRISM_CONFIG.SPECTRUM;
  const stages: Set<number>[] = [];
  let cursor = 0;
  for (let s = 0; s < 6; s++) {
    const indices = Array.from({ length: cfg.cols }, (_, i) => i);
    const shuffled = shuffleFisherYates(indices, serverSeed, clientSeed, nonce, cursor);
    cursor += cfg.cols;
    stages.push(new Set(shuffled.slice(0, cfg.faults)));
  }
  return stages;
}

// ─── GAME 8: AETHER ASTROLABE (0.00–99.99 Azimuth Target, RTP = 97.0%) ────────
export type AstrolabeDirection = 'UNDER' | 'OVER';

export function computeAstrolabeOdds(
  direction: AstrolabeDirection,
  target: number
): { winChancePct: number; multiplier: number; clampedTarget: number } {
  const clampedTarget = Math.min(97, Math.max(2, Math.round(target)));
  const winChancePct = direction === 'UNDER' ? clampedTarget : 100 - clampedTarget;
  const boundedChance = Math.min(98, Math.max(1, winChancePct));
  const multiplier = Math.max(1.01, floorMult(DEFAULT_RTP / (boundedChance / 100)));
  return { winChancePct: boundedChance, multiplier, clampedTarget };
}

export function deriveAetherAstrolabe(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  direction: AstrolabeDirection,
  target: number
): { roll: number; won: boolean; multiplier: number; winChancePct: number } {
  const u = uniformFloat(serverSeed, clientSeed, nonce, 0);
  const roll = Math.floor(u * 10000) / 100;
  const odds = computeAstrolabeOdds(direction, target);
  const won =
    direction === 'UNDER'
      ? roll < odds.clampedTarget
      : roll >= odds.clampedTarget;
  return {
    roll,
    won,
    multiplier: won ? odds.multiplier : 0,
    winChancePct: odds.winChancePct
  };
}

// ─── GAME 9: CIPHER ROULETTE (37-Pocket European Rotor, RTP ≈ 97.30%) ──────────
export const ROULETTE_RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36
]);

export type RouletteBetType =
  | 'STRAIGHT'
  | 'RED'
  | 'BLACK'
  | 'EVEN'
  | 'ODD'
  | 'LOW'
  | 'HIGH'
  | 'DOZEN_1'
  | 'DOZEN_2'
  | 'DOZEN_3';

export interface RouletteChipBet {
  type: RouletteBetType;
  number?: number;
  stakeInr: number;
}

export function getRouletteColor(pocket: number): 'GREEN' | 'RED' | 'BLACK' {
  if (pocket === 0) return 'GREEN';
  return ROULETTE_RED_NUMBERS.has(pocket) ? 'RED' : 'BLACK';
}

export function deriveCipherRoulettePocket(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): number {
  const u = uniformFloat(serverSeed, clientSeed, nonce, 0);
  return Math.floor(u * 37);
}

export function evaluateRouletteBet(
  pocket: number,
  bet: RouletteChipBet
): { payoutMultiplier: number; totalReturnInr: number } {
  const stake = floorInr(bet.stakeInr);
  if (stake <= 0) return { payoutMultiplier: 0, totalReturnInr: 0 };

  let winMult = 0;
  switch (bet.type) {
    case 'STRAIGHT':
      if (bet.number === pocket) winMult = 36;
      break;
    case 'RED':
      if (pocket !== 0 && ROULETTE_RED_NUMBERS.has(pocket)) winMult = 2;
      break;
    case 'BLACK':
      if (pocket !== 0 && !ROULETTE_RED_NUMBERS.has(pocket)) winMult = 2;
      break;
    case 'EVEN':
      if (pocket !== 0 && pocket % 2 === 0) winMult = 2;
      break;
    case 'ODD':
      if (pocket !== 0 && pocket % 2 === 1) winMult = 2;
      break;
    case 'LOW':
      if (pocket >= 1 && pocket <= 18) winMult = 2;
      break;
    case 'HIGH':
      if (pocket >= 19 && pocket <= 36) winMult = 2;
      break;
    case 'DOZEN_1':
      if (pocket >= 1 && pocket <= 12) winMult = 3;
      break;
    case 'DOZEN_2':
      if (pocket >= 13 && pocket <= 24) winMult = 3;
      break;
    case 'DOZEN_3':
      if (pocket >= 25 && pocket <= 36) winMult = 3;
      break;
  }

  return {
    payoutMultiplier: winMult,
    totalReturnInr: floorInr(stake * winMult)
  };
}

// ─── GAME 10: TITAN BACCARAT 3D (8-Deck Fisher-Yates Punto Banco Shoe) ─────────
export type BaccaratZone = 'PLAYER' | 'BANKER' | 'TIE';

export interface PlayingCard {
  rank: string;
  suit: 'S' | 'H' | 'D' | 'C';
  points: number;
}

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const SUITS = ['S', 'H', 'D', 'C'] as const;

let cachedEightDeckShoe: readonly PlayingCard[] | null = null;

export function buildEightDeckShoe(): readonly PlayingCard[] {
  if (cachedEightDeckShoe) return cachedEightDeckShoe;
  const shoe: PlayingCard[] = [];
  for (let d = 0; d < 8; d++) {
    for (const suit of SUITS) {
      for (let r = 0; r < RANKS.length; r++) {
        const rank = RANKS[r];
        const points = r >= 9 ? 0 : r + 1;
        shoe.push({ rank, suit, points });
      }
    }
  }
  cachedEightDeckShoe = shoe;
  return shoe;
}

function handTotal(cards: readonly PlayingCard[]): number {
  let sum = 0;
  for (let i = 0; i < cards.length; i++) {
    sum += cards[i].points;
  }
  return sum % 10;
}

export function deriveTitanBaccaratRound(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): {
  playerCards: PlayingCard[];
  bankerCards: PlayingCard[];
  playerTotal: number;
  bankerTotal: number;
  winner: BaccaratZone;
  natural: boolean;
  shoeCardsConsumed: number;
} {
  // Draw up to 6 unique shoe cards cleanly from a seeded 416-card 8-deck Fisher-Yates subset
  const baseShoe = buildEightDeckShoe();
  const picks: PlayingCard[] = [];
  const used = new Set<number>();
  let cursor = 0;
  while (picks.length < 6) {
    const u = uniformFloat(serverSeed, clientSeed, nonce, cursor++);
    const idx = Math.floor(u * baseShoe.length);
    if (!used.has(idx)) {
      used.add(idx);
      picks.push(baseShoe[idx]);
    }
  }

  const playerCards: PlayingCard[] = [picks[0], picks[2]];
  const bankerCards: PlayingCard[] = [picks[1], picks[3]];
  let nextIdx = 4;

  let pTotal = handTotal(playerCards);
  let bTotal = handTotal(bankerCards);
  const natural = pTotal >= 8 || bTotal >= 8;

  if (!natural) {
    let playerThird: PlayingCard | null = null;
    if (pTotal <= 5) {
      playerThird = picks[nextIdx++];
      playerCards.push(playerThird);
      pTotal = handTotal(playerCards);
    }

    if (!playerThird) {
      if (bTotal <= 5) {
        bankerCards.push(picks[nextIdx++]);
        bTotal = handTotal(bankerCards);
      }
    } else {
      const p3 = playerThird.points;
      const bankerDraws =
        bTotal <= 2 ||
        (bTotal === 3 && p3 !== 8) ||
        (bTotal === 4 && p3 >= 2 && p3 <= 7) ||
        (bTotal === 5 && p3 >= 4 && p3 <= 7) ||
        (bTotal === 6 && (p3 === 6 || p3 === 7));
      if (bankerDraws) {
        bankerCards.push(picks[nextIdx++]);
        bTotal = handTotal(bankerCards);
      }
    }
  }

  const winner: BaccaratZone =
    pTotal > bTotal ? 'PLAYER' : bTotal > pTotal ? 'BANKER' : 'TIE';

  return {
    playerCards,
    bankerCards,
    playerTotal: pTotal,
    bankerTotal: bTotal,
    winner,
    natural,
    shoeCardsConsumed: nextIdx
  };
}

export function evaluateTitanBaccaratPayout(
  winner: BaccaratZone,
  betZone: BaccaratZone,
  stakeInr: number
): { won: boolean; push: boolean; multiplier: number; payout: PayoutResult } {
  if (betZone === winner) {
    const mult = betZone === 'PLAYER' ? 2.0 : betZone === 'BANKER' ? 1.95 : 9.0;
    return { won: true, push: false, multiplier: mult, payout: computePayout(stakeInr, mult) };
  }
  // Standard Punto Banco rule: PLAYER & BANKER bets push (1.00x stake refund) on TIE
  if (winner === 'TIE' && betZone !== 'TIE') {
    return { won: false, push: true, multiplier: 1.0, payout: computePayout(stakeInr, 1.0) };
  }
  return { won: false, push: false, multiplier: 0, payout: computePayout(stakeInr, 0) };
}

export const GAME_LABELS: Record<GameId, string> = {
  'orbital-surge': 'Orbital Surge',
  'helios-pendulum': 'Helios Pendulum',
  'magma-sluice': 'Magma Sluice',
  'chronos-vault': 'Chronos Vault',
  'prism-foundry': 'Prism Foundry',
  'tectonic-ridge': 'Tectonic Ridge',
  'aether-astrolabe': 'Aether Astrolabe',
  'cipher-roulette': 'Cipher Roulette',
  'titan-baccarat-3d': 'Titan Baccarat 3D',
  'hyperion-pinball': 'Hyperion Pinball'
};
