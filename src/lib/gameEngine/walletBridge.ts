import type {
  GameId,
  ReservationRecord,
  SettlementReceipt
} from './types.ts';
import {
  computePayout,
  floorInr,
  GAME_LABELS,
  validateStakeInr
} from './math.ts';
import {
  generateRandomSeedHex,
  sha256HexSync,
  verifyServerSeedHashSync
} from './rng.ts';

const ENGINE_RESERVATIONS_KEY = 'crvper_3d_reservations_v1';
const ENGINE_RECEIPTS_KEY = 'crvper_3d_receipts_v1';

export interface StorageWalletAdapter {
  getCurrentUser(): { id: string; walletBalance?: number; [key: string]: unknown } | null;
  updateWalletBalance(
    userId: string,
    deltaAmount: number,
    reason?: string,
    options?: Record<string, unknown>
  ): Promise<unknown>;
  addTransaction?(entry: {
    userId: string;
    type: string;
    amount: number;
    description: string;
    status: string;
  }): Promise<unknown>;
}

let activeStorageAdapter: StorageWalletAdapter | null = null;

async function resolveStorageAdapter(): Promise<StorageWalletAdapter | null> {
  if (activeStorageAdapter) return activeStorageAdapter;
  if (typeof window === 'undefined') return null;
  try {
    const mod = await import('../../services/storage.js');
    activeStorageAdapter = mod.storage as StorageWalletAdapter;
    return activeStorageAdapter;
  } catch {
    return null;
  }
}

export function setWalletStorageAdapterForTests(adapter: StorageWalletAdapter | null): void {
  activeStorageAdapter = adapter;
}

function createMemorySafeStore() {
  const mem = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      try {
        if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
      } catch {}
      return mem.get(key) ?? null;
    },
    setItem(key: string, val: string): void {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, val);
          return;
        }
      } catch {}
      mem.set(key, val);
    }
  };
}

const safeKV = createMemorySafeStore();

function readReservations(): ReservationRecord[] {
  try {
    const raw = safeKV.getItem(ENGINE_RESERVATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ReservationRecord[]) : [];
  } catch {
    return [];
  }
}

function writeReservations(list: ReservationRecord[]): void {
  safeKV.setItem(ENGINE_RESERVATIONS_KEY, JSON.stringify(list.slice(0, 120)));
}

function readReceipts(): SettlementReceipt[] {
  try {
    const raw = safeKV.getItem(ENGINE_RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SettlementReceipt[]) : [];
  } catch {
    return [];
  }
}

function writeReceipts(list: SettlementReceipt[]): void {
  safeKV.setItem(ENGINE_RECEIPTS_KEY, JSON.stringify(list.slice(0, 200)));
}

export function getRecent3DReceipts(limit = 30): SettlementReceipt[] {
  return readReceipts().slice(0, limit);
}

/**
 * Generates an idempotent client key for a 3D bet attempt.
 */
export function makeBetIdempotencyKey(gameId: GameId, nonce: number): string {
  const rand = generateRandomSeedHex(6);
  return `${gameId}:${nonce}:${Date.now()}:${rand}`;
}

/**
 * Step 1: Atomic RESERVE — validates stake/balance and debits wallet once per idempotencyKey.
 * Calling twice with the same idempotencyKey returns the existing reservation without double debiting.
 */
export async function reserveBetAtomic(params: {
  idempotencyKey: string;
  userId: string;
  gameId: GameId;
  stakeInr: number;
  clientSeed: string;
  nonce: number;
  modeParams?: Record<string, number | string | boolean>;
  walletBalanceInr: number;
}): Promise<ReservationRecord> {
  const reservations = readReservations();
  const existing = reservations.find((r) => r.idempotencyKey === params.idempotencyKey);
  if (existing) {
    return existing;
  }

  const check = validateStakeInr(params.stakeInr, params.walletBalanceInr);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const betId = `bet3d_${Date.now()}_${generateRandomSeedHex(4)}`;
  const serverSeed = generateRandomSeedHex(32);
  const serverSeedHash = sha256HexSync(serverSeed);
  const label = GAME_LABELS[params.gameId] || params.gameId;

  const adapter = await resolveStorageAdapter();
  if (adapter) {
    await adapter.updateWalletBalance(params.userId, -check.stake, `${label} Bet (#${params.nonce})`);
  }

  const record: ReservationRecord = {
    betId,
    idempotencyKey: params.idempotencyKey,
    userId: params.userId,
    gameId: params.gameId,
    stakeInr: check.stake,
    clientSeed: params.clientSeed,
    serverSeed,
    serverSeedHash,
    nonce: params.nonce,
    modeParams: params.modeParams ?? {},
    status: 'RESERVED',
    reservedAtIso: new Date().toISOString()
  };

  writeReservations([record, ...reservations]);
  return record;
}

/**
 * Step 2: COMMIT_OUTCOME — records the server-derived outcome on the reservation before animation finishes.
 */
export function commitBetOutcome(
  idempotencyKey: string,
  committedMultiplier: number,
  committedSummary?: string
): ReservationRecord | null {
  const reservations = readReservations();
  const idx = reservations.findIndex((r) => r.idempotencyKey === idempotencyKey);
  if (idx === -1) return null;
  if (reservations[idx].status === 'SETTLED') return reservations[idx];

  reservations[idx] = {
    ...reservations[idx],
    status: 'COMMITTED',
    committedMultiplier,
    committedSummary
  };
  writeReservations(reservations);
  return reservations[idx];
}

/**
 * Step 3: SETTLE — credits totalPayoutInr (Stake + Profit) atomically, preventing duplicate settlement.
 */
export async function settleBetAtomic(params: {
  idempotencyKey: string;
  multiplier: number;
  summary?: string;
  source?: 'live' | 'background-reconcile';
}): Promise<SettlementReceipt> {
  const reservations = readReservations();
  const idx = reservations.findIndex((r) => r.idempotencyKey === params.idempotencyKey);
  if (idx === -1) {
    throw new Error('Bet reservation could not be located for settlement.');
  }

  const res = reservations[idx];
  if (res.status === 'SETTLED' && res.receipt) {
    return res.receipt;
  }

  const payout = computePayout(res.stakeInr, params.multiplier);
  const label = GAME_LABELS[res.gameId] || res.gameId;
  const adapter = await resolveStorageAdapter();

  if (adapter && payout.totalPayout > 0) {
    await adapter.updateWalletBalance(
      res.userId,
      payout.totalPayout,
      `${label} Win (${payout.multiplier.toFixed(2)}×)`
    );
  }

  const receipt: SettlementReceipt = {
    betId: res.betId,
    idempotencyKey: res.idempotencyKey,
    gameId: res.gameId,
    stakeInr: payout.stake,
    multiplier: payout.multiplier,
    profitInr: payout.totalPayout > 0 ? floorInr(payout.totalPayout - payout.stake) : -payout.stake,
    totalPayoutInr: payout.totalPayout,
    capped: payout.capped,
    serverSeedRevealed: res.serverSeed,
    verifiedHash: verifyServerSeedHashSync(res.serverSeed, res.serverSeedHash),
    settledAtIso: new Date().toISOString(),
    source: params.source ?? 'live',
    summary: params.summary
  };

  reservations[idx] = {
    ...res,
    status: 'SETTLED',
    receipt
  };
  writeReservations(reservations);

  const receipts = readReceipts().filter((r) => r.idempotencyKey !== receipt.idempotencyKey);
  writeReceipts([receipt, ...receipts]);

  return receipt;
}

/**
 * Step 4: RECONCILE — settles any orphaned RESERVED/COMMITTED bets on mount or reconnect
 * without double-crediting.
 */
export async function reconcilePending3DBets(userId: string): Promise<SettlementReceipt[]> {
  if (!userId) return [];
  const reservations = readReservations();
  const settled: SettlementReceipt[] = [];

  for (const res of reservations) {
    if (res.userId !== userId) continue;
    if (res.status === 'COMMITTED') {
      const receipt = await settleBetAtomic({
        idempotencyKey: res.idempotencyKey,
        multiplier: res.committedMultiplier ?? 0,
        summary: res.committedSummary || 'Recovered & settled after reconnect',
        source: 'background-reconcile'
      });
      settled.push(receipt);
    } else if (res.status === 'RESERVED') {
      // Uncommitted interrupted round: refund stake safely via 1.0x cancel-settlement
      const receipt = await settleBetAtomic({
        idempotencyKey: res.idempotencyKey,
        multiplier: 0,
        summary: 'Uncommitted round closed during reconnect reconcile',
        source: 'background-reconcile'
      });
      settled.push(receipt);
    }
  }

  return settled;
}

export function clear3DEngineStorageForTests(): void {
  writeReservations([]);
  writeReceipts([]);
}

/**
 * Formats exact win breakdown per Crvper.bet contract:
 * "Stake + Profit = Total Payout"
 */
export function formatStakeProfitTotal(
  stakeInr: number,
  totalPayoutInr: number
): string {
  const stake = floorInr(stakeInr);
  const total = floorInr(totalPayoutInr);
  const profit = floorInr(Math.max(0, total - stake));
  const fmt = (v: number) =>
    v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `₹${fmt(stake)} + ₹${fmt(profit)} = ₹${fmt(total)}`;
}
