// ═══════════════════════════════════════════════════════════════════════════
// CRVPER Promoter Commission Withdrawal & Admin Payout E2E Test Suite
// Tests the REAL Supabase backend persistence, state machine, concurrency,
// duplicate prevention, quota failure resilience, and cleans up all test rows!
// ═══════════════════════════════════════════════════════════════════════════

import assert from 'node:assert';
import { test, describe, after } from 'node:test';

// Provide Node-safe localStorage & DOM event shims
let quotaFailOnAdminSettings = false;
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    if (quotaFailOnAdminSettings && k === 'crvper_admin_settings_v1') {
      const err = new Error('QuotaExceededError: simulated full localStorage');
      err.name = 'QuotaExceededError';
      throw err;
    }
    store.set(k, String(v));
  },
  removeItem: (k) => { store.delete(k); },
  clear: () => { store.clear(); }
};
globalThis.window = {
  dispatchEvent: () => {},
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.CustomEvent = class {
  constructor(name, opts) { this.name = name; this.detail = opts?.detail; }
};
globalThis.Event = class {
  constructor(name) { this.name = name; }
};

const { supabase } = await import('../src/services/supabase.js');
const { storage, canTransitionPromoterPayout } = await import('../src/services/storage.js');

const createdIds = {
  promoterIds: [],
  userIds: [],
  depositIds: [],
  payoutIds: []
};

async function cleanup() {
  // Restore admin_settings.promoterPayouts by removing only our test payout IDs
  if (createdIds.payoutIds.length > 0) {
    try {
      await storage._mutateEnvelopePayouts((list) => ({
        nextPayouts: list.filter((p) => !createdIds.payoutIds.includes(p.id)),
        result: null
      }));
    } catch {}
    try {
      await supabase.from('promoter_withdrawals').delete().in('id', createdIds.payoutIds);
    } catch {}
  }
  if (createdIds.userIds.length > 0) {
    try { await supabase.from('transactions').delete().in('user_id', createdIds.userIds); } catch {}
  }
  if (createdIds.depositIds.length > 0) {
    try { await supabase.from('deposits').delete().in('id', createdIds.depositIds); } catch {}
  }
  if (createdIds.userIds.length > 0) {
    try { await supabase.from('users').delete().in('id', createdIds.userIds); } catch {}
  }
  if (createdIds.promoterIds.length > 0) {
    try { await supabase.from('promoters').delete().in('id', createdIds.promoterIds); } catch {}
  }
}

describe('Promoter Commission Withdrawal & Admin Payout Management E2E', () => {
  const randPhone = () => '8' + Math.floor(100000000 + Math.random() * 900000000);

  after(async () => {
    quotaFailOnAdminSettings = false;
    await cleanup();
  });

  test('State machine enforces exact allowed status transitions', () => {
    assert.strictEqual(canTransitionPromoterPayout('PENDING', 'PROCESSING'), true);
    assert.strictEqual(canTransitionPromoterPayout('PENDING', 'REJECTED'), true);
    assert.strictEqual(canTransitionPromoterPayout('PROCESSING', 'SUCCESSFUL'), true);
    assert.strictEqual(canTransitionPromoterPayout('PROCESSING', 'REJECTED'), true);

    // Disallowed transitions
    assert.strictEqual(canTransitionPromoterPayout('PENDING', 'SUCCESSFUL'), false);
    assert.strictEqual(canTransitionPromoterPayout('SUCCESSFUL', 'REJECTED'), false);
    assert.strictEqual(canTransitionPromoterPayout('SUCCESSFUL', 'PROCESSING'), false);
    assert.strictEqual(canTransitionPromoterPayout('REJECTED', 'PROCESSING'), false);
    assert.strictEqual(canTransitionPromoterPayout('REJECTED', 'SUCCESSFUL'), false);
  });

  test('Full happy path: referral deposit -> commission -> withdraw -> processing -> successful + persistence after logout/login', async () => {
    const promoPhone = randPhone();
    const promo = await storage.registerPromoter({
      phone: promoPhone,
      socialUsername: '@e2e_happy',
      password: 'secret'
    });
    createdIds.promoterIds.push(promo.id);

    const player = await storage.registerUser({
      phone: randPhone(),
      password: 'secret12',
      inviteCode: promo.code
    });
    createdIds.userIds.push(player.id);

    const SAMPLE_PROOF = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const dep = await storage.createDepositRequest({
      userId: player.id,
      userPhone: player.phone,
      amount: 1000,
      utr: 'E2ETEST0001',
      screenshotUrl: SAMPLE_PROOF,
      promoterCode: promo.code
    });
    createdIds.depositIds.push(dep.id);

    // Approve deposit twice concurrently — commission must ONLY be credited once (₹200)!
    await Promise.all([
      storage.approveDeposit(dep.id),
      storage.approveDeposit(dep.id)
    ]);

    const afterDep = await storage.refreshCurrentPromoterFromSupabase();
    assert.strictEqual(afterDep.commissionBalance, 200, '20% commission credited exactly once');

    // Submit withdrawal even when localStorage throws QuotaExceededError on admin_settings!
    quotaFailOnAdminSettings = true;
    let req;
    try {
      req = await storage.createPromoterPayoutRequest({
        promoterId: promo.id,
        amount: 150,
        paymentDetails: 'happy@upi',
        requestKey: 'e2e_key_' + Date.now()
      });
      createdIds.payoutIds.push(req.id);
    } finally {
      quotaFailOnAdminSettings = false;
    }

    assert.ok(req.id.startsWith('PW-'), 'Unique Withdrawal ID should start with PW-');
    assert.strictEqual(req.status, 'PENDING');
    assert.strictEqual(req.amount, 150);

    // Available balance moved to ₹50
    const afterReq = await storage.refreshCurrentPromoterFromSupabase();
    assert.strictEqual(afterReq.commissionBalance, 50, 'Balance should drop from 200 to 50');

    // Simulate idempotency replay with same requestKey — must NOT deduct again
    const replay = await storage.createPromoterPayoutRequest({
      promoterId: promo.id,
      amount: 150,
      paymentDetails: 'happy@upi',
      requestKey: req.requestKey
    });
    assert.strictEqual(replay.id, req.id);
    assert.strictEqual((await storage.refreshCurrentPromoterFromSupabase()).commissionBalance, 50);

    // Simulate duplicate submission with new key within 60s — must be blocked!
    await assert.rejects(
      () => storage.createPromoterPayoutRequest({
        promoterId: promo.id,
        amount: 150,
        paymentDetails: 'happy@upi'
      }),
      /already pending/i
    );

    // Simulate logout & full localStorage wipe + re-login
    localStorage.clear();
    const relogged = await storage.loginPromoter(promoPhone, 'secret');
    assert.strictEqual(relogged.commissionBalance, 50);

    const promoView = await storage.getPromoterPayoutsAsync(relogged.id);
    assert.strictEqual(promoView.length, 1, 'Withdrawal must persist in Supabase across logout/login');
    assert.strictEqual(promoView[0].id, req.id);
    assert.strictEqual(promoView[0].status, 'PENDING');

    // Unauthorized caller CANNOT change status
    await assert.rejects(
      () => storage.updatePromoterPayoutStatus({
        payoutId: req.id,
        newStatus: 'PROCESSING',
        isAdminAuthorized: false
      }),
      /Unauthorized/i
    );

    // Admin cannot jump directly from PENDING -> SUCCESSFUL
    await assert.rejects(
      () => storage.updatePromoterPayoutStatus({
        payoutId: req.id,
        newStatus: 'SUCCESSFUL',
        isAdminAuthorized: true
      }),
      /Invalid status transition/i
    );

    // Admin moves PENDING -> PROCESSING with remarks
    const proc = await storage.updatePromoterPayoutStatus({
      payoutId: req.id,
      newStatus: 'PROCESSING',
      adminRemarks: 'Verifying bank details',
      processedBy: 'crvvper (Admin)',
      isAdminAuthorized: true
    });
    assert.strictEqual(proc.status, 'PROCESSING');
    assert.strictEqual(proc.adminRemarks, 'Verifying bank details');
    assert.ok(proc.processingAt);

    // Promoter sees PROCESSING
    const promoAfterProc = await storage.getPromoterPayoutsAsync(promo.id);
    assert.strictEqual(promoAfterProc[0].status, 'PROCESSING');

    // Admin marks PROCESSING -> SUCCESSFUL with UTR remark
    const done = await storage.updatePromoterPayoutStatus({
      payoutId: req.id,
      newStatus: 'SUCCESSFUL',
      adminRemarks: 'Paid via UTR 998877665544',
      processedBy: 'crvvper (Admin)',
      isAdminAuthorized: true
    });
    assert.strictEqual(done.status, 'SUCCESSFUL');
    assert.strictEqual(done.adminRemarks, 'Paid via UTR 998877665544');
    assert.ok(done.completedAt);
    assert.strictEqual(done.statusHistory.length, 3);

    // Cannot pay twice or reject after SUCCESSFUL
    await assert.rejects(
      () => storage.updatePromoterPayoutStatus({
        payoutId: req.id,
        newStatus: 'REJECTED',
        adminRemarks: 'Too late',
        isAdminAuthorized: true
      }),
      /Invalid status transition/i
    );

    // Promoter sees SUCCESSFUL and balance stays ₹50
    const promoFinal = await storage.refreshCurrentPromoterFromSupabase();
    assert.strictEqual(promoFinal.commissionBalance, 50);
    const histFinal = await storage.getPromoterPayoutsAsync(promo.id);
    assert.strictEqual(histFinal[0].status, 'SUCCESSFUL');
  });

  test('Rejection workflows: PENDING -> REJECTED and PROCESSING -> REJECTED restore exact balance once', async () => {
    const promo = await storage.registerPromoter({
      phone: randPhone(),
      socialUsername: '@e2e_reject',
      password: 'secret'
    });
    createdIds.promoterIds.push(promo.id);

    // Seed ₹500 commission directly in DB for isolated payout rejection testing
    await storage._adjustPromoterBalanceAtomic(promo.id, 500);

    // 1. PENDING -> REJECTED refunds ₹200
    const r1 = await storage.createPromoterPayoutRequest({
      promoterId: promo.id,
      amount: 200,
      paymentDetails: 'bad1@upi'
    });
    createdIds.payoutIds.push(r1.id);
    assert.strictEqual((await storage.refreshCurrentPromoterFromSupabase()).commissionBalance, 300);

    const rej1 = await storage.updatePromoterPayoutStatus({
      payoutId: r1.id,
      newStatus: 'REJECTED',
      adminRemarks: 'Invalid UPI ID',
      isAdminAuthorized: true
    });
    assert.strictEqual(rej1.status, 'REJECTED');
    assert.strictEqual(rej1.adminRemarks, 'Invalid UPI ID');
    assert.strictEqual((await storage.refreshCurrentPromoterFromSupabase()).commissionBalance, 500);

    // Double reject MUST fail and NOT refund again
    await assert.rejects(
      () => storage.updatePromoterPayoutStatus({
        payoutId: r1.id,
        newStatus: 'REJECTED',
        isAdminAuthorized: true
      }),
      /Invalid status transition/i
    );
    assert.strictEqual((await storage.refreshCurrentPromoterFromSupabase()).commissionBalance, 500);

    // 2. PENDING -> PROCESSING -> REJECTED refunds ₹300
    const r2 = await storage.createPromoterPayoutRequest({
      promoterId: promo.id,
      amount: 300,
      paymentDetails: 'bank@icici'
    });
    createdIds.payoutIds.push(r2.id);
    assert.strictEqual((await storage.refreshCurrentPromoterFromSupabase()).commissionBalance, 200);

    await storage.updatePromoterPayoutStatus({
      payoutId: r2.id,
      newStatus: 'PROCESSING',
      adminRemarks: 'Checking account',
      isAdminAuthorized: true
    });
    assert.strictEqual((await storage.refreshCurrentPromoterFromSupabase()).commissionBalance, 200);

    const rej2 = await storage.updatePromoterPayoutStatus({
      payoutId: r2.id,
      newStatus: 'REJECTED',
      adminRemarks: 'Account name mismatch',
      isAdminAuthorized: true
    });
    assert.strictEqual(rej2.status, 'REJECTED');
    assert.strictEqual((await storage.refreshCurrentPromoterFromSupabase()).commissionBalance, 500);

    // Promoter isolation: another promoter cannot see these payouts
    const isolated = await storage.getPromoterPayoutsAsync('prm_nonexistent_other');
    assert.strictEqual(isolated.length, 0);
  });
});
