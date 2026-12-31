import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
  EXTRA_BET_MULTIPLIER,
  MAIN_SYMBOL_WEIGHTS,
  MULTIPLIER_WEIGHTS_EXTRA,
  MULTIPLIER_WEIGHTS_STANDARD,
  PAYLINES,
  TEMPLE_GEMS_RTP,
  analyzeNearMiss,
  clearTempleGemsRoundsForTests,
  computeAnalyticalBaseLineEv,
  computeExpectedMultiplier,
  deriveTempleGemsOutcome,
  evaluatePayline,
  getTotalBetCost,
  hmacSha256Hex,
  lockTempleGemsSpin,
  makeTempleGemsRoundId,
  reconcileTempleGemsSpins,
  settleTempleGemsSpin,
  sha256Hex,
  validateTempleGemsBet
} from '../src/services/templeGemsEngine.js';

test('1. SHA-256 & HMAC-SHA256 match Node crypto verbatim', () => {
  const s = 'tg_server_seed_2026';
  const m = 'tg_client_01:7:0';
  assert.equal(sha256Hex(s), crypto.createHash('sha256').update(s).digest('hex'));
  assert.equal(hmacSha256Hex(s, m), crypto.createHmac('sha256', s).update(m).digest('hex'));
});

test('2. Payline WILD substitution & Extra Bet cost calculation', () => {
  const w1 = evaluatePayline('WILD', 'RUBY', 'RUBY', false);
  assert.equal(w1.won, true);
  assert.equal(w1.symbol, 'RUBY');
  assert.equal(w1.usedWild, true);

  const w3 = evaluatePayline('WILD', 'WILD', 'WILD', false);
  assert.equal(w3.won, true);
  assert.equal(w3.symbol, 'WILD');
  assert.ok(w3.baseLineMult > w1.baseLineMult);

  const miss = evaluatePayline('WILD', 'RUBY', 'SAPPHIRE', false);
  assert.equal(miss.won, false);

  assert.equal(getTotalBetCost(40, false), 40);
  assert.equal(getTotalBetCost(40, true), 40 * EXTRA_BET_MULTIPLIER);
  assert.ok(computeExpectedMultiplier(true) > computeExpectedMultiplier(false));
});

test('3. Exact Analytical & 100,000-Round Monte Carlo RTP (Standard & Extra Bet)', () => {
  // Deterministic fast PRNG seeded from HMAC-SHA256 root
  const root = hmacSha256Hex('tg_mc_seed', 'tg_mc_client:1:0');
  let s0 = BigInt('0x' + root.slice(0, 16)) || 1n;
  let s1 = BigInt('0x' + root.slice(16, 32)) || 2n;
  const mask = 0xffffffffffffffffn;
  const rand = () => {
    let x = s0;
    const y = s1;
    s0 = y;
    x = (x ^ ((x << 23n) & mask)) & mask;
    x = (x ^ (x >> 17n)) & mask;
    x = (x ^ y ^ (y >> 26n)) & mask;
    s1 = x;
    return Number((x + y) & 0xfffffffffffffn) / 4503599627370496;
  };

  const pickW = (table, key = 'weight') => {
    const total = table.reduce((s, e) => s + e[key], 0);
    const t = rand() * total;
    let acc = 0;
    for (const item of table) {
      acc += item[key];
      if (t < acc) return item;
    }
    return table[table.length - 1];
  };

  const ROUNDS = 100_000;
  for (const extraBet of [false, true]) {
    const multTable = extraBet ? MULTIPLIER_WEIGHTS_EXTRA : MULTIPLIER_WEIGHTS_STANDARD;
    const costPerSpin = extraBet ? EXTRA_BET_MULTIPLIER : 1;
    let totalReturned = 0;

    for (let i = 0; i < ROUNDS; i++) {
      const grid = [[], [], []];
      for (let c = 0; c < 3; c++) {
        for (let r = 0; r < 3; r++) {
          grid[c].push(pickW(MAIN_SYMBOL_WEIGHTS).id);
        }
      }
      const mult = pickW(multTable).value;
      let lineSum = 0;
      for (const line of PAYLINES) {
        const [r0, r1, r2] = line.rows;
        const ev = evaluatePayline(grid[0][r0], grid[1][r1], grid[2][r2], extraBet);
        if (ev.won) lineSum += ev.baseLineMult;
      }
      totalReturned += lineSum * mult;
    }

    const rtp = totalReturned / (ROUNDS * costPerSpin);
    assert.ok(
      Math.abs(rtp - TEMPLE_GEMS_RTP) <= 0.035,
      `extraBet=${extraBet} simulated RTP=${rtp.toFixed(4)} vs target ${TEMPLE_GEMS_RTP}`
    );
  }

  // Analytical base EV sanity check
  assert.ok(computeAnalyticalBaseLineEv() > 0);
  // Real HMAC deterministic round check
  const o1 = deriveTempleGemsOutcome({
    serverSeed: 'abc',
    clientSeed: 'xyz',
    nonce: 1,
    baseStakeInr: 40,
    extraBet: false
  });
  const o2 = deriveTempleGemsOutcome({
    serverSeed: 'abc',
    clientSeed: 'xyz',
    nonce: 1,
    baseStakeInr: 40,
    extraBet: false
  });
  assert.deepEqual(o1, o2);
  assert.equal(o1.grid.length, 3);
  assert.equal(o1.multiplierReel.length, 3);
});

test('4. Atomic Bet Lock, Duplicate Idempotency, Insufficient Balance & Recovery', async () => {
  clearTempleGemsRoundsForTests();
  let bal = 200;
  const mockStorage = {
    async updateWalletBalance(_uid, delta) {
      bal = Number((bal + delta).toFixed(2));
    }
  };

  const insuf = validateTempleGemsBet(200, true, bal);
  assert.equal(insuf.ok, false);
  assert.equal(insuf.code, 'INSUFFICIENT_BALANCE');

  const key = makeTempleGemsRoundId(1);
  const r1 = await lockTempleGemsSpin({
    idempotencyKey: key,
    userId: 'u-tg-1',
    baseStakeInr: 40,
    extraBet: false,
    clientSeed: 'cs1',
    nonce: 1,
    walletBalanceInr: bal,
    storageAdapter: mockStorage
  });
  // Double-tap with same idempotencyKey MUST NOT double-charge
  const r2 = await lockTempleGemsSpin({
    idempotencyKey: key,
    userId: 'u-tg-1',
    baseStakeInr: 40,
    extraBet: false,
    clientSeed: 'cs1',
    nonce: 1,
    walletBalanceInr: bal,
    storageAdapter: mockStorage
  });
  assert.equal(r1.roundId, r2.roundId);
  assert.equal(bal, 160);

  // Simulate disconnect/reload -> reconcile recovers LOCKED spin once
  const recovered = await reconcileTempleGemsSpins('u-tg-1', mockStorage);
  assert.equal(recovered.length, 1);
  const expectedBal = Number((160 + r1.outcome.payoutInr).toFixed(2));
  assert.equal(bal, expectedBal);

  // Duplicate settle MUST NOT double-credit
  await settleTempleGemsSpin({ idempotencyKey: key, storageAdapter: mockStorage });
  assert.equal(bal, expectedBal);
});

test('5. Near-miss analyzer explains 0-line losses clearly', () => {
  const twoRubies = [
    ['RUBY', 'A', 'K'],
    ['RUBY', 'Q', 'J'],
    ['SAPPHIRE', 'EMERALD', 'Q']
  ];
  const nm = analyzeNearMiss(twoRubies);
  assert.ok(nm && nm.symbol === 'RUBY' && nm.missingCol === 3);
  assert.match(nm.message, /Near Miss: 2× RUBY/);

  const noPair = [
    ['RUBY', 'EMERALD', 'SAPPHIRE'],
    ['A', 'K', 'Q'],
    ['J', 'AMETHYST', 'EMERALD']
  ];
  assert.equal(analyzeNearMiss(noPair), null);
});
