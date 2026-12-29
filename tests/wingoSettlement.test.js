// ═══════════════════════════════════════════════════════════════════════════
// CRVPER.BET — WinGo Background Settlement, Exact Payout & Idempotency Tests
// ═══════════════════════════════════════════════════════════════════════════

import assert from 'node:assert';
import { test, describe, beforeEach } from 'node:test';

// Mock browser globals for Node test runner (isolated localStorage)
const localStorageStore = {};
globalThis.localStorage = {
  getItem: (key) => localStorageStore[key] || null,
  setItem: (key, val) => { localStorageStore[key] = String(val); },
  removeItem: (key) => { delete localStorageStore[key]; },
  clear: () => {
    for (const k of Object.keys(localStorageStore)) {
      delete localStorageStore[k];
    }
  }
};
globalThis.window = {
  dispatchEvent: () => {},
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.CustomEvent = class {
  constructor(name, opts) {
    this.name = name;
    this.detail = opts?.detail;
  }
};
globalThis.Event = class {
  constructor(name) {
    this.name = name;
  }
};

const { storage } = await import('../src/services/storage.js');
const { getWinGoOutcomeForRound } = await import('../src/services/globalGameEngine.js');
const { calculateWinGoSettlement } = await import('../src/services/wingoService.js');

const randomPhone = () => '9' + Math.floor(100000000 + Math.random() * 900000000);

function findRoundWithOutcome(predicate, durationSec = 60, startRound = 29970000) {
  for (let r = startRound; r < startRound + 500; r++) {
    const out = getWinGoOutcomeForRound(r, durationSec);
    if (predicate(out)) return { roundNumber: r, outcome: out };
  }
  throw new Error('Could not locate test round matching predicate');
}

describe('WinGo Background Settlement, Ledger & Idempotency', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('1. Exact payout matrix across Number (9x), Color (2x / 1.5x), Violet (4.5x), Size (2x)', () => {
    const nonVioletGreen = { num: 3, color: 'GREEN', size: 'SMALL', isViolet: false };
    assert.strictEqual(calculateWinGoSettlement({ betType: 'color', betValue: 'GREEN', stakeAmount: 10 }, nonVioletGreen).payout, 20.00);
    assert.strictEqual(calculateWinGoSettlement({ betType: 'size', betValue: 'SMALL', stakeAmount: 10 }, nonVioletGreen).payout, 20.00);
    assert.strictEqual(calculateWinGoSettlement({ betType: 'number', betValue: '3', stakeAmount: 10 }, nonVioletGreen).payout, 90.00);
    assert.strictEqual(calculateWinGoSettlement({ betType: 'color', betValue: 'RED', stakeAmount: 10 }, nonVioletGreen).payout, 0.00);

    const violetZero = { num: 0, color: 'RED', size: 'SMALL', isViolet: true };
    assert.strictEqual(calculateWinGoSettlement({ betType: 'color', betValue: 'RED', stakeAmount: 10 }, violetZero).payout, 15.00);
    assert.strictEqual(calculateWinGoSettlement({ betType: 'color', betValue: 'VIOLET', stakeAmount: 10 }, violetZero).payout, 45.00);
    assert.strictEqual(calculateWinGoSettlement({ betType: 'color', betValue: 'GREEN', stakeAmount: 10 }, violetZero).payout, 0.00);
  });

  test('2. Place ₹10 bet at 2x -> leave WinGo -> round wins -> wallet +₹20.00 once; My Bets shows won', async () => {
    const user = await storage.registerUser({ phone: randomPhone(), password: 'password123' });
    const startBal = Number(user.walletBalance); // ₹150.00

    const { roundNumber, outcome } = findRoundWithOutcome((o) => o.color === 'GREEN' && !o.isViolet, 60);
    const { bet } = await storage.placeWinGoBet({
      userId: user.id,
      durationSec: 60,
      roundNumber,
      roundId: outcome.roundId,
      betType: 'color',
      betValue: 'GREEN',
      baseAmount: 10,
      quantity: 1,
      idempotencyKey: `test-win-${roundNumber}`
    });

    assert.strictEqual(bet.status, 'pending');
    assert.strictEqual(Number(storage.getCurrentUser().walletBalance), startBal - 10);

    // Simulate user leaving WinGo and round rolling over (+60s past round end)
    const afterRoundMs = (roundNumber + 1) * 60 * 1000 + 2000;
    const settled = await storage.settleDueWinGoBets({ userId: user.id, nowMs: afterRoundMs, source: 'background_test' });
    assert.strictEqual(settled.length, 1);

    const updatedUser = storage.getCurrentUser();
    assert.strictEqual(Number(updatedUser.walletBalance), startBal - 10 + 20, 'Wallet must be start - 10 + 20');

    const myBets = storage.getWinGoBets(user.id);
    assert.strictEqual(myBets.length, 1);
    assert.strictEqual(myBets[0].status, 'won');
    assert.strictEqual(myBets[0].settledMultiplier, 2);
    assert.strictEqual(myBets[0].payout, 20.00);

    const ledger = storage.getWalletLedger(user.id);
    assert.strictEqual(ledger.filter((l) => l.entryType === 'debit_bet').length, 1);
    assert.strictEqual(ledger.filter((l) => l.entryType === 'credit_win').length, 1);
    assert.strictEqual(ledger.find((l) => l.entryType === 'credit_win').deltaAmount, 20.00);
  });

  test('3. Place ₹10 bet -> leave WinGo -> round loses -> zero refund / zero reversal; My Bets shows lost', async () => {
    const user = await storage.registerUser({ phone: randomPhone(), password: 'password123' });
    const startBal = Number(user.walletBalance); // ₹150.00

    const { roundNumber, outcome } = findRoundWithOutcome((o) => o.color === 'RED', 30, 59940000);
    const { bet } = await storage.placeWinGoBet({
      userId: user.id,
      durationSec: 30,
      roundNumber,
      roundId: outcome.roundId,
      betType: 'color',
      betValue: 'GREEN',
      baseAmount: 10,
      quantity: 1,
      idempotencyKey: `test-loss-${roundNumber}`
    });

    assert.strictEqual(Number(storage.getCurrentUser().walletBalance), startBal - 10);

    // Round resolves in background while user is elsewhere
    const afterRoundMs = (roundNumber + 1) * 30 * 1000 + 2000;
    await storage.settleDueWinGoBets({ userId: user.id, nowMs: afterRoundMs, source: 'background_test' });

    // Wallet MUST stay at startBal - 10 (zero refund, zero reversal!)
    assert.strictEqual(Number(storage.getCurrentUser().walletBalance), startBal - 10);

    const myBets = storage.getWinGoBets(user.id);
    assert.strictEqual(myBets[0].id, bet.id);
    assert.strictEqual(myBets[0].status, 'lost');
    assert.strictEqual(myBets[0].payout, 0.00);

    const ledger = storage.getWalletLedger(user.id);
    assert.strictEqual(ledger.filter((l) => l.entryType === 'debit_bet').length, 1);
    assert.strictEqual(ledger.filter((l) => l.entryType === 'settle_loss').length, 1);
    assert.strictEqual(ledger.find((l) => l.entryType === 'settle_loss').deltaAmount, 0.00);
    assert.strictEqual(ledger.filter((l) => l.entryType === 'credit_win').length, 0);
  });

  test('4. Duplicate bet placement & concurrent/retry settlement never double-debit or double-credit', async () => {
    const user = await storage.registerUser({ phone: randomPhone(), password: 'password123' });
    const startBal = Number(user.walletBalance);
    const { roundNumber, outcome } = findRoundWithOutcome((o) => o.size === 'BIG', 60);

    const idemKey = `dup-guard-${roundNumber}`;
    const first = await storage.placeWinGoBet({
      userId: user.id,
      durationSec: 60,
      roundNumber,
      roundId: outcome.roundId,
      betType: 'size',
      betValue: 'BIG',
      baseAmount: 10,
      quantity: 1,
      idempotencyKey: idemKey
    });
    const second = await storage.placeWinGoBet({
      userId: user.id,
      durationSec: 60,
      roundNumber,
      roundId: outcome.roundId,
      betType: 'size',
      betValue: 'BIG',
      baseAmount: 10,
      quantity: 1,
      idempotencyKey: idemKey
    });

    assert.strictEqual(first.deduplicated, false);
    assert.strictEqual(second.deduplicated, true);
    assert.strictEqual(Number(storage.getCurrentUser().walletBalance), startBal - 10, 'Duplicate place must not double-debit');

    // Fire 3 concurrent settle calls + 1 sequential retry
    const [r1, r2, r3] = await Promise.all([
      storage.settleWinGoBet(first.bet.id),
      storage.settleWinGoBet(first.bet.id),
      storage.settleWinGoBet(first.bet.id)
    ]);
    const r4 = await storage.settleWinGoBet(first.bet.id);

    const freshCount = [r1, r2, r3, r4].filter((r) => !r.alreadySettled).length;
    assert.strictEqual(freshCount, 1, 'Exactly one settlement call may mutate balance');
    assert.strictEqual(Number(storage.getCurrentUser().walletBalance), startBal - 10 + 20, 'No double credit on retries');

    const ledger = storage.getWalletLedger(user.id);
    assert.strictEqual(ledger.filter((l) => l.entryType === 'debit_bet').length, 1);
    assert.strictEqual(ledger.filter((l) => l.entryType === 'credit_win').length, 1);
  });

  test('5. Open round is never settled prematurely', async () => {
    const user = await storage.registerUser({ phone: randomPhone(), password: 'password123' });
    const roundNumber = 29975500;
    const outcome = getWinGoOutcomeForRound(roundNumber, 60);

    await storage.placeWinGoBet({
      userId: user.id,
      durationSec: 60,
      roundNumber,
      roundId: outcome.roundId,
      betType: 'color',
      betValue: 'GREEN',
      baseAmount: 10,
      quantity: 1
    });

    // Still inside the same round
    const duringRoundMs = roundNumber * 60 * 1000 + 15000;
    const settled = await storage.settleDueWinGoBets({ userId: user.id, nowMs: duringRoundMs });
    assert.strictEqual(settled.length, 0);
    assert.strictEqual(storage.getWinGoBets(user.id)[0].status, 'pending');
  });
});
