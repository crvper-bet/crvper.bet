// ═══════════════════════════════════════════════════════════════════════════
// CRVPER.BET — Temple Gems 3X Engine (3×3 Grid + Column 4 Multiplier Reel)
// • Pure ES module (runs identically in Vite browser & Node.js test runner)
// • Zero extra npm dependencies — built-in SHA-256 / HMAC-SHA256
// • Atomic lock -> settle -> reconnect recovery with idempotency keys
// ═══════════════════════════════════════════════════════════════════════════

export const TEMPLE_GEMS_GAME_ID = 'temple-gems';
export const TEMPLE_GEMS_NAME = 'Temple Gems 3X';
export const TEMPLE_GEMS_RTP = 0.975; // 97.5% Target RTP
export const TEMPLE_GEMS_MAX_PAYOUT = 1_000_000;
export const EXTRA_BET_MULTIPLIER = 1.5; // +50% total cost for boosted multiplier reel weights

export const STAKE_PRESETS = [10, 20, 40, 100, 500, 1000];

export const SYMBOLS = {
  WILD: { id: 'WILD', label: 'Mask Wild', short: 'WILD', tier: 'wild', basePayout3: 2.0 },
  RUBY: { id: 'RUBY', label: 'Crimson Ruby', short: 'RUBY', tier: 'high', basePayout3: 1.5 },
  SAPPHIRE: { id: 'SAPPHIRE', label: 'Royal Sapphire', short: 'SAPP', tier: 'high', basePayout3: 1.1 },
  EMERALD: { id: 'EMERALD', label: 'Temple Emerald', short: 'EMER', tier: 'mid', basePayout3: 0.85 },
  AMETHYST: { id: 'AMETHYST', label: 'Mystic Amethyst', short: 'AMET', tier: 'mid', basePayout3: 0.65 },
  A: { id: 'A', label: 'Ace', short: 'A', tier: 'low', basePayout3: 0.45 },
  K: { id: 'K', label: 'King', short: 'K', tier: 'low', basePayout3: 0.35 },
  Q: { id: 'Q', label: 'Queen', short: 'Q', tier: 'low', basePayout3: 0.25 },
  J: { id: 'J', label: 'Jack', short: 'J', tier: 'low', basePayout3: 0.2 }
};

export const SYMBOL_IDS = Object.keys(SYMBOLS);

// 5 Classic Paylines across 3 columns × 3 rows ([rowCol0, rowCol1, rowCol2])
export const PAYLINES = [
  { id: 1, name: 'Center Line', rows: [1, 1, 1] },
  { id: 2, name: 'Top Line', rows: [0, 0, 0] },
  { id: 3, name: 'Bottom Line', rows: [2, 2, 2] },
  { id: 4, name: 'Diagonal \\', rows: [0, 1, 2] },
  { id: 5, name: 'Diagonal /', rows: [2, 1, 0] }
];

// Weighted Main Grid Symbol Pool (total weight = 100)
export const MAIN_SYMBOL_WEIGHTS = [
  { id: 'WILD', weight: 6 },
  { id: 'RUBY', weight: 7 },
  { id: 'SAPPHIRE', weight: 9 },
  { id: 'EMERALD', weight: 11 },
  { id: 'AMETHYST', weight: 12 },
  { id: 'A', weight: 13 },
  { id: 'K', weight: 14 },
  { id: 'Q', weight: 14 },
  { id: 'J', weight: 14 }
];

// Column 4 Multiplier Reel Options (Active middle slot applies to all winning paylines)
export const MULTIPLIER_VALUES = [1, 2, 3, 5, 10, 15];

// Standard Mode Weights (Expected multiplier ≈ 2.25x)
export const MULTIPLIER_WEIGHTS_STANDARD = [
  { value: 1, weight: 46 },
  { value: 2, weight: 28 },
  { value: 3, weight: 14 },
  { value: 5, weight: 7 },
  { value: 10, weight: 3.5 },
  { value: 15, weight: 1.5 }
];

// Extra Bet Mode Weights (+50% stake cost -> sharply elevated 3x/5x/10x/15x, expected multiplier ≈ 3.74x)
export const MULTIPLIER_WEIGHTS_EXTRA = [
  { value: 1, weight: 12 },
  { value: 2, weight: 30 },
  { value: 3, weight: 26 },
  { value: 5, weight: 18 },
  { value: 10, weight: 9.5 },
  { value: 15, weight: 4.5 }
];

// Exact theoretical base payline hit EV calibrated against 97.5% RTP
export function computeAnalyticalBaseLineEv() {
  const totalW = MAIN_SYMBOL_WEIGHTS.reduce((s, e) => s + e.weight, 0);
  const wMap = Object.fromEntries(MAIN_SYMBOL_WEIGHTS.map((e) => [e.id, e.weight / totalW]));
  const pWild = wMap.WILD;

  let ev = 0;
  for (const symId of SYMBOL_IDS) {
    if (symId === 'WILD') {
      // Pure WILD-WILD-WILD
      ev += Math.pow(pWild, 3) * SYMBOLS.WILD.basePayout3;
    } else {
      const pSym = wMap[symId];
      // Probability of 3 matching symbols with 0, 1, or 2 WILDs substituting
      const pLine = Math.pow(pSym + pWild, 3) - Math.pow(pWild, 3);
      ev += pLine * SYMBOLS[symId].basePayout3;
    }
  }
  return ev;
}

export function computeExpectedMultiplier(extraBet = false) {
  const table = extraBet ? MULTIPLIER_WEIGHTS_EXTRA : MULTIPLIER_WEIGHTS_STANDARD;
  const total = table.reduce((s, e) => s + e.weight, 0);
  return table.reduce((s, e) => s + (e.weight / total) * e.value, 0);
}

// Calibrated scale factors so Total RTP across all 5 lines × expected multiplier equals EXACTLY 97.5%
const RAW_5_LINE_BASE_EV = computeAnalyticalBaseLineEv() * PAYLINES.length;
const BASE_PAY_SCALE_STANDARD = TEMPLE_GEMS_RTP / (RAW_5_LINE_BASE_EV * computeExpectedMultiplier(false));
const BASE_PAY_SCALE_EXTRA =
  (TEMPLE_GEMS_RTP * EXTRA_BET_MULTIPLIER) / (RAW_5_LINE_BASE_EV * computeExpectedMultiplier(true));

export function getSymbolPayoutForDisplay(symId, extraBet = false) {
  const base = SYMBOLS[symId]?.basePayout3 ?? 0;
  const scale = extraBet ? BASE_PAY_SCALE_EXTRA : BASE_PAY_SCALE_STANDARD;
  return Number((base * scale).toFixed(2));
}

// ─── Compact Pure-JS SHA-256 & HMAC-SHA256 (FIPS 180-4) ──────────────────────
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

function utf8Bytes(str) {
  return new TextEncoder().encode(String(str));
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function sha256Bytes(input) {
  const len = input.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(input);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => ov.setUint32(idx * 4, val, false));
  return out;
}

export function sha256Hex(str) {
  return bytesToHex(sha256Bytes(utf8Bytes(str)));
}

export function hmacSha256Hex(key, message) {
  let k = utf8Bytes(key);
  if (k.length > 64) k = sha256Bytes(k);
  const keyPad = new Uint8Array(64);
  keyPad.set(k);
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    ipad[i] = keyPad[i] ^ 0x36;
    opad[i] = keyPad[i] ^ 0x5c;
  }
  const msgBytes = utf8Bytes(message);
  const inner = new Uint8Array(64 + msgBytes.length);
  inner.set(ipad);
  inner.set(msgBytes, 64);
  const innerHash = sha256Bytes(inner);
  const outer = new Uint8Array(64 + 32);
  outer.set(opad);
  outer.set(innerHash, 64);
  return bytesToHex(sha256Bytes(outer));
}

export function randomSeedHex(bytesLen = 16) {
  const arr = new Uint8Array(bytesLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytesLen; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(arr);
}

// 52-bit IEEE-754 mantissa float in [0, 1) (zero modulo bias)
export function uniformFloat(serverSeed, clientSeed, nonce, cursor = 0) {
  const hex = hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}:${cursor}`);
  const hi = parseInt(hex.slice(0, 7), 16); // 28 bits
  const lo = parseInt(hex.slice(7, 13), 16); // 24 bits
  return (hi * 16777216 + lo) / 4503599627370496;
}

function pickWeighted(items, u, weightKey = 'weight') {
  const total = items.reduce((s, e) => s + e[weightKey], 0);
  const target = u * total;
  let acc = 0;
  for (let i = 0; i < items.length; i++) {
    acc += items[i][weightKey];
    if (target < acc) return items[i];
  }
  return items[items.length - 1];
}

// ─── Payline Evaluation (With Golden Mask WILD Substitution) ─────────────────
export function evaluatePayline(s0, s1, s2, extraBet = false) {
  const arr = [s0, s1, s2];
  const nonWild = arr.filter((s) => s !== 'WILD');

  let matchedSymbol = null;
  if (nonWild.length === 0) {
    matchedSymbol = 'WILD';
  } else {
    const candidate = nonWild[0];
    if (nonWild.every((s) => s === candidate)) {
      matchedSymbol = candidate;
    }
  }

  if (!matchedSymbol) {
    return { won: false, symbol: null, baseLineMult: 0, usedWild: false };
  }

  const scale = extraBet ? BASE_PAY_SCALE_EXTRA : BASE_PAY_SCALE_STANDARD;
  const baseLineMult = SYMBOLS[matchedSymbol].basePayout3 * scale;
  return {
    won: true,
    symbol: matchedSymbol,
    baseLineMult,
    usedWild: nonWild.length < 3
  };
}

// ─── Deterministic Full Spin Generator ───────────────────────────────────────
export function deriveTempleGemsOutcome({
  serverSeed,
  clientSeed,
  nonce,
  baseStakeInr,
  extraBet = false
}) {
  const stake = Math.max(0, Number(baseStakeInr || 0));
  const totalBet = Number((stake * (extraBet ? EXTRA_BET_MULTIPLIER : 1)).toFixed(2));

  // Generate 3 columns × 3 rows main grid
  const grid = [[], [], []];
  let cursor = 0;
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 3; row++) {
      const u = uniformFloat(serverSeed, clientSeed, nonce, cursor++);
      grid[col].push(pickWeighted(MAIN_SYMBOL_WEIGHTS, u).id);
    }
  }

  // Generate Column 4 Multiplier Reel (3 visible slots; middle slot index 1 is active!)
  const multTable = extraBet ? MULTIPLIER_WEIGHTS_EXTRA : MULTIPLIER_WEIGHTS_STANDARD;
  const multiplierReel = [
    pickWeighted(multTable, uniformFloat(serverSeed, clientSeed, nonce, cursor++)).value,
    pickWeighted(multTable, uniformFloat(serverSeed, clientSeed, nonce, cursor++)).value,
    pickWeighted(multTable, uniformFloat(serverSeed, clientSeed, nonce, cursor++)).value
  ];
  const activeMultiplier = multiplierReel[1];

  // Evaluate all 5 paylines
  const winningLines = [];
  const winningCells = new Set();
  let sumBaseLineMult = 0;
  let hasWildWin = false;

  for (const line of PAYLINES) {
    const [r0, r1, r2] = line.rows;
    const ev = evaluatePayline(grid[0][r0], grid[1][r1], grid[2][r2], extraBet);
    if (ev.won) {
      sumBaseLineMult += ev.baseLineMult;
      if (ev.usedWild) hasWildWin = true;
      winningCells.add(`0-${r0}`);
      winningCells.add(`1-${r1}`);
      winningCells.add(`2-${r2}`);
      winningLines.push({
        id: line.id,
        name: line.name,
        rows: line.rows,
        symbol: ev.symbol,
        usedWild: ev.usedWild,
        lineBaseMult: Number(ev.baseLineMult.toFixed(4)),
        lineTotalMult: Number((ev.baseLineMult * activeMultiplier).toFixed(4)),
        linePayoutInr: Number((stake * ev.baseLineMult * activeMultiplier).toFixed(2))
      });
    }
  }

  const rawPayout = Math.floor((stake * sumBaseLineMult * activeMultiplier + 1e-9) * 100) / 100;
  const capped = rawPayout > TEMPLE_GEMS_MAX_PAYOUT;
  const payoutInr = capped ? TEMPLE_GEMS_MAX_PAYOUT : rawPayout;
  const effectiveMult = totalBet > 0 ? Number((payoutInr / totalBet).toFixed(2)) : 0;

  // Analyze near-miss explanation when 0 lines hit (why did I lose?)
  let nearMiss = null;
  if (winningLines.length === 0) {
    nearMiss = analyzeNearMiss(grid);
  }

  return {
    grid,
    multiplierReel,
    activeMultiplier,
    winningLines,
    winningCells: Array.from(winningCells),
    hasWildWin,
    hasHighMult: activeMultiplier >= 10,
    nearMiss,
    baseStakeInr: stake,
    totalBetInr: totalBet,
    extraBet,
    baseReturnMult: Number(sumBaseLineMult.toFixed(4)),
    effectiveMultiplier: effectiveMult,
    payoutInr,
    profitInr: Number((payoutInr - totalBet).toFixed(2)),
    capped,
    serverSeedHash: sha256Hex(serverSeed)
  };
}

/**
 * Inspects a settled 3×3 board with 0 winning lines and returns a concise
 * human-readable reason (preferring near-misses with 2/3 matching or 2+ WILDs).
 */
export function analyzeNearMiss(grid) {
  if (!Array.isArray(grid) || grid.length !== 3) return null;
  let best = null;
  for (const line of PAYLINES) {
    const [r0, r1, r2] = line.rows;
    const syms = [grid[0][r0], grid[1][r1], grid[2][r2]];
    const wilds = syms.filter((s) => s === 'WILD').length;
    const nonWild = syms.filter((s) => s !== 'WILD');

    if (wilds === 2 && nonWild.length === 1) {
      const missingCol = syms.findIndex((s) => s !== 'WILD') + 1;
      const candidate = {
        lineId: line.id,
        lineName: line.name,
        symbol: 'WILD',
        missingCol,
        score: 3,
        message: `Near Miss: 2× WILD on ${line.name}, Reel ${missingCol} needed`
      };
      if (!best || candidate.score > best.score) best = candidate;
      continue;
    }

    if (nonWild.length === 2 && nonWild[0] === nonWild[1]) {
      // 1 pair + 1 wild would have already won, so here wilds === 0 impossible -> skip
    } else if (nonWild.length === 3) {
      const counts = {};
      nonWild.forEach((s) => { counts[s] = (counts[s] || 0) + 1; });
      const pair = Object.entries(counts).find(([, c]) => c === 2);
      if (pair) {
        const pairSym = pair[0];
        const missingCol = syms.findIndex((s) => s !== pairSym) + 1;
        const score = SYMBOLS[pairSym]?.tier === 'high' ? 2 : 1;
        const candidate = {
          lineId: line.id,
          lineName: line.name,
          symbol: pairSym,
          missingCol,
          score,
          message: `Near Miss: 2× ${SYMBOLS[pairSym]?.short || pairSym} on ${line.name}, Reel ${missingCol} needed`
        };
        if (!best || candidate.score > best.score) best = candidate;
      }
    }
  }
  return best;
}

// ─── Storage / Mockable Service Contract (Atomic Lock + Settle + Recovery) ────
const ROUNDS_KEY = 'crvper_temple_gems_rounds_v1';
const memFallback = new Map();

function kvGet(key) {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
  } catch {}
  return memFallback.get(key) ?? null;
}

function kvSet(key, val) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, val);
      return;
    }
  } catch {}
  memFallback.set(key, val);
}

function readRounds() {
  try {
    const raw = kvGet(ROUNDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRounds(list) {
  kvSet(ROUNDS_KEY, JSON.stringify(list.slice(0, 120)));
}

export function getTempleGemsHistory(userId, limit = 25) {
  return readRounds()
    .filter((r) => !userId || r.userId === userId)
    .slice(0, limit);
}

export function clearTempleGemsRoundsForTests() {
  kvSet(ROUNDS_KEY, '[]');
}

export function makeTempleGemsRoundId(nonce) {
  return `TG-${Date.now()}-${nonce}-${randomSeedHex(3).toUpperCase()}`;
}

export function getTotalBetCost(baseStake, extraBet) {
  const s = Number(baseStake || 0);
  if (!Number.isFinite(s) || s <= 0) return 0;
  return Number((s * (extraBet ? EXTRA_BET_MULTIPLIER : 1)).toFixed(2));
}

export function validateTempleGemsBet(baseStake, extraBet, availableBalance) {
  const s = Number(baseStake);
  if (!Number.isFinite(s) || s < 10) {
    return { ok: false, code: 'INVALID_STAKE', error: 'Minimum base stake is ₹10.' };
  }
  const totalBet = getTotalBetCost(s, extraBet);
  const bal = Number(availableBalance || 0);
  if (totalBet > bal + 1e-6) {
    return {
      ok: false,
      code: 'INSUFFICIENT_BALANCE',
      error: `Need ₹${totalBet.toFixed(2)} to spin (${bal.toFixed(2)} available).`,
      needed: totalBet,
      available: bal
    };
  }
  return { ok: true, baseStake: s, totalBet };
}

/**
 * Atomic Bet Lock — validates balance, debits stake ONCE per idempotencyKey,
 * generates committed serverSeedHash & deterministic outcome before animation.
 */
export async function lockTempleGemsSpin({
  idempotencyKey,
  userId,
  baseStakeInr,
  extraBet = false,
  clientSeed,
  nonce,
  walletBalanceInr,
  storageAdapter
}) {
  const rounds = readRounds();
  const existing = rounds.find((r) => r.idempotencyKey === idempotencyKey);
  if (existing) return existing;

  const check = validateTempleGemsBet(baseStakeInr, extraBet, walletBalanceInr);
  if (!check.ok) {
    const err = new Error(check.error);
    err.code = check.code;
    throw err;
  }

  const serverSeed = randomSeedHex(24);
  const outcome = deriveTempleGemsOutcome({
    serverSeed,
    clientSeed,
    nonce,
    baseStakeInr: check.baseStake,
    extraBet
  });

  if (storageAdapter) {
    await storageAdapter.updateWalletBalance(
      userId,
      -check.totalBet,
      `Temple Gems 3X Spin (${extraBet ? 'Extra ' : ''}#${nonce})`
    );
  }

  const record = {
    roundId: idempotencyKey,
    idempotencyKey,
    userId,
    gameId: TEMPLE_GEMS_GAME_ID,
    baseStakeInr: check.baseStake,
    totalBetInr: check.totalBet,
    extraBet,
    clientSeed,
    serverSeed,
    serverSeedHash: outcome.serverSeedHash,
    nonce,
    outcome,
    status: 'LOCKED',
    createdAtIso: new Date().toISOString(),
    settledAtIso: null
  };

  writeRounds([record, ...rounds]);
  return record;
}

/**
 * Atomic Settlement — credits exact payout ONCE per idempotencyKey and emits
 * leaderboard event for qualifying hits.
 */
export async function settleTempleGemsSpin({ idempotencyKey, storageAdapter }) {
  const rounds = readRounds();
  const idx = rounds.findIndex((r) => r.idempotencyKey === idempotencyKey);
  if (idx === -1) throw new Error('Round not found for settlement.');

  const rec = rounds[idx];
  if (rec.status === 'SETTLED') return rec;

  const payout = Number(rec.outcome?.payoutInr || 0);
  if (payout > 0 && storageAdapter) {
    await storageAdapter.updateWalletBalance(
      rec.userId,
      payout,
      `Temple Gems 3X Win (${rec.outcome.activeMultiplier}× • #${rec.nonce})`
    );
  }

  const settled = {
    ...rec,
    status: 'SETTLED',
    settledAtIso: new Date().toISOString()
  };
  rounds[idx] = settled;
  writeRounds(rounds);

  // Surface qualifying big hits in Lobby "Winning Information" leaderboard
  if (
    typeof window !== 'undefined' &&
    payout > 0 &&
    (payout >= 250 || rec.outcome.effectiveMultiplier >= 3)
  ) {
    try {
      window.dispatchEvent(
        new CustomEvent('crvper_temple_gems_win', {
          detail: {
            user: 'You',
            amount: `₹${payout.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`,
            game: `Temple Gems 3X (${rec.outcome.activeMultiplier}×)`
          }
        })
      );
    } catch {}
  }

  return settled;
}

/**
 * Reconnect Recovery — settles any interrupted LOCKED rounds once on game/app remount.
 */
export async function reconcileTempleGemsSpins(userId, storageAdapter) {
  const locked = readRounds().filter((r) => r.userId === userId && r.status === 'LOCKED');
  const recovered = [];
  for (const rec of locked) {
    const settled = await settleTempleGemsSpin({
      idempotencyKey: rec.idempotencyKey,
      storageAdapter
    });
    recovered.push(settled);
  }
  return recovered;
}

// Reference Supabase Postgres Schema & Atomic RPC Contract for Production Server Authority
export const TEMPLE_GEMS_DB_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS public.temple_gems_rounds (
  round_id           text PRIMARY KEY,
  user_id            uuid NOT NULL REFERENCES public.users(id),
  base_stake_inr     numeric(12,2) NOT NULL CHECK (base_stake_inr >= 10),
  total_bet_inr      numeric(12,2) NOT NULL CHECK (total_bet_inr >= 10),
  extra_bet          boolean NOT NULL DEFAULT false,
  active_multiplier  smallint NOT NULL,
  payout_inr         numeric(12,2) NOT NULL DEFAULT 0,
  server_seed_hash   text NOT NULL,
  server_seed        text NOT NULL,
  client_seed        text NOT NULL,
  nonce              bigint NOT NULL,
  grid_json          jsonb NOT NULL,
  status             text NOT NULL CHECK (status IN ('LOCKED','SETTLED')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  settled_at         timestamptz
);
CREATE INDEX IF NOT EXISTS idx_temple_gems_user_created ON public.temple_gems_rounds(user_id, created_at DESC);
`;
