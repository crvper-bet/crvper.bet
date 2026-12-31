// CRVPER Storage Service — Supabase + localStorage hybrid
// Supabase is the primary store; localStorage is the fast-read cache.
// All writes go to Supabase first, then update local cache.

import { supabase } from './supabase.js';
import {
  GENERIC_AUTH_ERROR,
  assertRateLimitAllowed,
  recordRateLimitAttempt,
  clearRateLimit,
  registerDeviceSession,
  getDeviceSessions,
  revokeDeviceSession,
  revokeOtherDeviceSessions,
  sanitizeText,
  sanitizeUtr
} from './security.js';
import {
  singleFlight,
  invalidateSingleFlightCache,
  consumeUserQuota
} from './reliability.js';
import {
  getLiveWinGoState,
  getWinGoOutcomeForRound,
  getSyncedNow
} from './globalGameEngine.js';
import {
  calculateWinGoSettlement,
  getWinGoModeLabel,
  getWinGoPotentialMultiplier,
  roundMoney
} from './wingoService.js';
import { validateNewPassword } from './passwordPolicy.js';

const STORAGE_KEYS = {
  USERS: 'crvper_users_v1',
  CURRENT_USER: 'crvper_current_user_v1',
  ADMIN_AUTH: 'crvper_admin_auth_v1',
  PROMOTERS: 'crvper_promoters_v1',
  CURRENT_PROMOTER: 'crvper_current_promoter_v1',
  DEPOSITS: 'crvper_deposits_v1',
  WITHDRAWALS: 'crvper_withdrawals_v1',
  ADMIN_SETTINGS: 'crvper_admin_settings_v1',
  SUPPORT_CHATS: 'crvper_support_chats_v1',
  TRANSACTIONS: 'crvper_transactions_v1',
  PROMOTER_PAYOUTS: 'crvper_promoter_payouts_v1',
  WINGO_BETS: 'crvper_wingo_bets_v1',
  WALLET_LEDGER: 'crvper_wallet_ledger_v1'
};

// Default QR Code SVG as data URL (Clean modern UPI QR template)
const DEFAULT_UPI_QR = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300' width='300' height='300'><rect width='300' height='300' fill='white'/><rect x='25' y='25' width='70' height='70' fill='black'/><rect x='35' y='35' width='50' height='50' fill='white'/><rect x='45' y='45' width='30' height='30' fill='black'/><rect x='205' y='25' width='70' height='70' fill='black'/><rect x='215' y='35' width='50' height='50' fill='white'/><rect x='225' y='45' width='30' height='30' fill='black'/><rect x='25' y='205' width='70' height='70' fill='black'/><rect x='35' y='215' width='50' height='50' fill='white'/><rect x='45' y='225' width='30' height='30' fill='black'/><rect x='110' y='35' width='20' height='50' fill='black'/><rect x='150' y='25' width='30' height='20' fill='black'/><rect x='140' y='60' width='45' height='25' fill='black'/><rect x='25' y='110' width='25' height='70' fill='black'/><rect x='65' y='120' width='30' height='30' fill='black'/><rect x='110' y='110' width='80' height='80' fill='%2300b4d8'/><rect x='125' y='125' width='50' height='50' fill='%230077b6'/><circle cx='150' cy='150' r='16' fill='white'/><polygon points='145,140 157,150 145,160' fill='%230077b6'/><rect x='205' y='110' width='70' height='20' fill='black'/><rect x='230' y='140' width='45' height='45' fill='black'/><rect x='110' y='205' width='40' height='25' fill='black'/><rect x='110' y='245' width='25' height='30' fill='black'/><rect x='150' y='220' width='30' height='55' fill='black'/><rect x='205' y='205' width='25' height='25' fill='black'/><rect x='245' y='205' width='30' height='70' fill='black'/><rect x='205' y='245' width='25' height='30' fill='black'/></svg>";

const DEFAULT_ADMIN_SETTINGS = {
  upiId: 'crvper.pay@upi',
  payeeName: 'SHYAM-U',
  qrImageUrl: DEFAULT_UPI_QR,
  minDeposit: 100,
  maxDeposit: 100000,
  minWithdraw: 100,
  maxWithdrawalRequests: 3, // User can only request 3 times
  maxCombinedWithdrawal: 5000, // Not more than ₹5,000 combined total
  withdrawalLimitResetHours: 12, // Limits reset 12 hours after hitting maximum limit
  signupBonus: 150,
  promoActive: true,
  minQualifyingDeposit: 100,
  wageringPercentage: 50, // 50%
  aviatorWingoLimitMultiplier: 3.0, // 3x threshold on qualifying deposit
  eligibleGames: ['Aviator', 'WinGo', 'Mines', 'Quantum Dice', 'Plinko', 'Neon Tower'],
  auditLogs: [],
  soundModes: {
    deposit: 'default',
    withdraw: 'default',
    login: 'default',
    register: 'default',
    win: 'default',
    loss: 'default',
    cashout: 'default',
    click: 'default'
  }
};

// Seed initial promoter
const INITIAL_PROMOTERS = [
  {
    id: 'promo_1',
    phone: '9988776655',
    socialUsername: 'crvper_vip',
    password: 'promoter@123',
    code: 'CRV777',
    totalInvited: 12,
    totalDepositsFromInvited: 24000,
    commissionBalance: 4800,
    createdAt: new Date().toISOString()
  }
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const LEGACY_PAYEE_PLACEHOLDERS = new Set([
  'CRVPER ENTERTAINMENT PVT LTD',
  'CRVPER.BET PVT LTD',
  'CRVPER'
]);

function resolvePayeeName(rawName) {
  const clean = String(rawName || '').trim();
  if (!clean || LEGACY_PAYEE_PLACEHOLDERS.has(clean.toUpperCase())) {
    return 'SHYAM-U';
  }
  return clean;
}

const isSupabaseReady = () => !!supabase;

// Safe JSON parse helper so corrupted/truncated cache never throws an uncaught error
function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return fallback;
  }
}

// Retry helper for Supabase cold wake-up from hibernation (e.g., transient 526/fetch error)
async function withSupabaseRetry(queryFn) {
  let result = await queryFn();
  if (result?.error) {
    const msg = String(result.error.message || '').toLowerCase();
    const isTransient = result.status >= 500 || msg.includes('fetch') || msg.includes('json') || msg.includes('ssl') || msg.includes('network');
    if (isTransient) {
      await new Promise((r) => setTimeout(r, 1200));
      result = await queryFn();
    }
  }
  return result;
}

// In-memory fallback map if localStorage is blocked, corrupted or exceeded
const inMemoryStore = new Map();

// Promoter payout statuses and strict transition state machine
export const PROMOTER_PAYOUT_STATUS = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  REJECTED: 'REJECTED',
  SUCCESSFUL: 'SUCCESSFUL'
};

export const ALLOWED_PAYOUT_TRANSITIONS = {
  PENDING: ['PROCESSING', 'REJECTED'],
  PROCESSING: ['SUCCESSFUL', 'REJECTED'],
  REJECTED: [],
  SUCCESSFUL: []
};

export function normalizePayoutStatus(status) {
  const s = String(status || '').trim().toUpperCase();
  if (s === 'COMPLETED' || s === 'APPROVED' || s === 'PAID' || s === 'CONFIRMED' || s === 'SUCCESSFUL') {
    return PROMOTER_PAYOUT_STATUS.SUCCESSFUL;
  }
  if (s === 'PROCESSING') return PROMOTER_PAYOUT_STATUS.PROCESSING;
  if (s === 'REJECTED' || s === 'FAILED') return PROMOTER_PAYOUT_STATUS.REJECTED;
  return PROMOTER_PAYOUT_STATUS.PENDING;
}

export function canTransitionPromoterPayout(fromStatus, toStatus) {
  const from = normalizePayoutStatus(fromStatus);
  const to = normalizePayoutStatus(toStatus);
  return (ALLOWED_PAYOUT_TRANSITIONS[from] || []).includes(to);
}

function generatePromoterWithdrawalId() {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PW-${ymd}-${rand}`;
}

function normalizePromoterPayout(row) {
  if (!row || typeof row !== 'object') return null;
  const status = normalizePayoutStatus(row.status);
  const createdAt = row.created_at || row.createdAt || new Date().toISOString();
  const processingAt = row.processing_at || row.processingAt || null;
  const completedAt = row.completed_at || row.completedAt || null;
  const rejectedAt = row.rejected_at || row.rejectedAt || null;
  const updatedAt = row.updated_at || row.updatedAt || completedAt || rejectedAt || processingAt || createdAt;
  const paymentDetails = String(row.payment_details ?? row.paymentDetails ?? row.upi_id ?? row.upiId ?? '').trim();
  const promoterName = row.promoter_name || row.promoterName || row.promoterHandle || '';
  const adminRemarks = row.admin_remarks ?? row.adminRemarks ?? row.rejectionReason ?? '';
  const rawHistory = row.status_history || row.statusHistory;
  const statusHistory = Array.isArray(rawHistory) && rawHistory.length > 0
    ? rawHistory.map((h) => ({
        status: normalizePayoutStatus(h.status),
        from: h.from ? normalizePayoutStatus(h.from) : null,
        at: h.at || createdAt,
        by: h.by || 'System',
        remarks: h.remarks || ''
      }))
    : [
        {
          status: PROMOTER_PAYOUT_STATUS.PENDING,
          from: null,
          at: createdAt,
          by: promoterName || 'Promoter',
          remarks: 'Withdrawal request submitted and moved to pending review.'
        },
        ...(status === PROMOTER_PAYOUT_STATUS.PROCESSING
          ? [{ status: 'PROCESSING', from: 'PENDING', at: processingAt || updatedAt, by: row.processed_by || row.processedBy || 'Admin', remarks: adminRemarks || 'Processing payout.' }]
          : []),
        ...(status === PROMOTER_PAYOUT_STATUS.SUCCESSFUL
          ? [{ status: 'SUCCESSFUL', from: processingAt ? 'PROCESSING' : 'PENDING', at: completedAt || updatedAt, by: row.processed_by || row.processedBy || 'Admin', remarks: adminRemarks || 'Payout completed and confirmed.' }]
          : []),
        ...(status === PROMOTER_PAYOUT_STATUS.REJECTED
          ? [{ status: 'REJECTED', from: processingAt ? 'PROCESSING' : 'PENDING', at: rejectedAt || updatedAt, by: row.processed_by || row.processedBy || 'Admin', remarks: adminRemarks || 'Payout rejected and refunded.' }]
          : [])
      ];

  return {
    id: String(row.id),
    promoterId: row.promoter_id || row.promoterId,
    promoterName,
    promoterHandle: promoterName,
    promoterPhone: row.promoter_phone || row.promoterPhone || '',
    promoterCode: row.promoter_code || row.promoterCode || '',
    amount: Number(Number(row.amount || 0).toFixed(2)),
    paymentDetails,
    upiId: paymentDetails,
    status,
    adminRemarks: adminRemarks ? String(adminRemarks) : '',
    rejectionReason: status === PROMOTER_PAYOUT_STATUS.REJECTED ? String(adminRemarks || '') : String(row.rejectionReason || ''),
    statusHistory,
    requestKey: row.request_key || row.requestKey || null,
    processedBy: row.processed_by || row.processedBy || null,
    createdAt,
    processingAt,
    completedAt,
    rejectedAt,
    updatedAt
  };
}

function payoutToDbRow(payout) {
  return {
    id: payout.id,
    promoter_id: payout.promoterId,
    promoter_name: payout.promoterName || null,
    promoter_phone: payout.promoterPhone || null,
    promoter_code: payout.promoterCode || null,
    amount: Number(Number(payout.amount).toFixed(2)),
    payment_details: payout.paymentDetails,
    status: normalizePayoutStatus(payout.status),
    admin_remarks: payout.adminRemarks || null,
    status_history: Array.isArray(payout.statusHistory) ? payout.statusHistory : [],
    request_key: payout.requestKey || null,
    processed_by: payout.processedBy || null,
    created_at: payout.createdAt,
    processing_at: payout.processingAt || null,
    completed_at: payout.completedAt || null,
    rejected_at: payout.rejectedAt || null,
    updated_at: payout.updatedAt || new Date().toISOString()
  };
}

// Per-entity in-flight locks & schema probe cache
const promoterPayoutLocks = new Map();
let _promoterTableState = { available: null, checkedAt: 0 };

async function withPayoutLock(lockKey, fn) {
  const prev = promoterPayoutLocks.get(lockKey) || Promise.resolve();
  let release;
  const gate = new Promise((res) => { release = res; });
  promoterPayoutLocks.set(lockKey, prev.then(() => gate));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (promoterPayoutLocks.get(lockKey) === gate) {
      promoterPayoutLocks.delete(lockKey);
    }
  }
}

function isMissingRelationError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

function isMissingRpcError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

async function hasPromoterWithdrawalsTable(forceCheck = false) {
  if (!isSupabaseReady()) return false;
  const age = Date.now() - _promoterTableState.checkedAt;
  if (!forceCheck && _promoterTableState.available !== null && age < 60000) {
    return _promoterTableState.available;
  }
  try {
    const { error } = await supabase
      .from('promoter_withdrawals')
      .select('id')
      .limit(1);
    if (!error) {
      _promoterTableState = { available: true, checkedAt: Date.now() };
      return true;
    }
    if (isMissingRelationError(error)) {
      _promoterTableState = { available: false, checkedAt: Date.now() };
      return false;
    }
    return _promoterTableState.available ?? false;
  } catch {
    return _promoterTableState.available ?? false;
  }
}

function isAdminSessionAuthorized(explicitFlag = null) {
  if (explicitFlag === true) return true;
  if (explicitFlag === false) return false;
  const ls = globalThis.localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!ls) return false;
  try {
    return ls.getItem(STORAGE_KEYS.ADMIN_AUTH) === 'true' || ls.getItem('crvper_admin_auth') === 'true';
  } catch {
    return false;
  }
}

// Serialize Supabase wallet writes per user and protect local real-time wins from stale polls
const walletSyncQueues = new Map();
const lastLocalWalletWriteAt = new Map();

// ── Emergency LocalStorage Quota Janitor ────────────────────────────────────
// Strips heavy legacy items (multi-megabyte audio configs, base64 screenshots, etc.)
export function purgeBloatedLocalStorage() {
  const ls = globalThis.localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!ls) return;

  try {
    // 1. Remove legacy heavy audio blobs (audio v5 is stored in IndexedDB)
    ls.removeItem('crvper_sound_config_v3');
    ls.removeItem('crvper_sound_config_v2');

    // 2. Prune deposits cache: strip base64 image strings (> 300 chars)
    const depRaw = ls.getItem(STORAGE_KEYS.DEPOSITS);
    if (depRaw && (depRaw.length > 50000 || depRaw.includes('data:image'))) {
      try {
        const deps = JSON.parse(depRaw);
        if (Array.isArray(deps)) {
          const cleaned = deps.slice(-15).map(d => {
            if (!d || typeof d !== 'object') return d;
            return {
              ...d,
              screenshotUrl: (d.screenshotUrl && d.screenshotUrl.length > 300) ? '[Cloud Proof]' : d.screenshotUrl
            };
          });
          ls.setItem(STORAGE_KEYS.DEPOSITS, JSON.stringify(cleaned));
        }
      } catch {}
    }

    // 3. Prune admin settings: strip any soundData / large base64
    const admRaw = ls.getItem(STORAGE_KEYS.ADMIN_SETTINGS);
    if (admRaw && admRaw.length > 40000) {
      try {
        const parsed = JSON.parse(admRaw);
        if (parsed.customSounds) delete parsed.customSounds;
        if (parsed.soundData) delete parsed.soundData;
        ls.setItem(STORAGE_KEYS.ADMIN_SETTINGS, JSON.stringify(parsed));
      } catch {}
    }

    // 4. Prune transactions: keep last 25
    const txRaw = ls.getItem(STORAGE_KEYS.TRANSACTIONS);
    if (txRaw && txRaw.length > 60000) {
      try {
        const txs = JSON.parse(txRaw);
        if (Array.isArray(txs)) {
          ls.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(txs.slice(-25)));
        }
      } catch {}
    }
  } catch (err) {
    console.warn('[LocalStorage] purgeBloatedLocalStorage notice:', err?.message);
  }
}

// Auto-run once on module initialization
purgeBloatedLocalStorage();

function safeStorageGet(key) {
  const ls = globalThis.localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (ls) {
    try {
      const v = ls.getItem(key);
      if (v !== null && v !== undefined) return v;
    } catch {}
  }
  return inMemoryStore.get(key) || null;
}

function safeStorageSet(key, value) {
  const ls = globalThis.localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  
  // Always update in-memory store so execution never fails
  inMemoryStore.set(key, str);

  if (!ls) return;

  try {
    ls.setItem(key, str);
  } catch (err) {
    console.warn(`[LocalStorage] safeStorageSet quota handled for "${key}":`, err?.message);
    // 1. Purge heavy keys immediately
    purgeBloatedLocalStorage();

    // 2. Retry setting the key
    try {
      ls.setItem(key, str);
      return;
    } catch (retryErr) {
      // 3. If still failing, aggressively prune and retry
      try {
        if (key === STORAGE_KEYS.CURRENT_USER) {
          // Critical for login: clear non-critical caches to guarantee room for CURRENT_USER
          ls.removeItem(STORAGE_KEYS.DEPOSITS);
          ls.removeItem(STORAGE_KEYS.TRANSACTIONS);
          ls.setItem(key, str);
        } else if (Array.isArray(value)) {
          const lightweight = value.slice(-10).map(item => {
            if (!item || typeof item !== 'object') return item;
            const copy = { ...item };
            if (copy.screenshotUrl && copy.screenshotUrl.length > 200) copy.screenshotUrl = '[Cloud Proof]';
            if (copy.qrUrl && copy.qrUrl.length > 200) copy.qrUrl = '[Cloud QR]';
            return copy;
          });
          ls.setItem(key, JSON.stringify(lightweight));
        }
      } catch (_) {
        // Fully absorbed by inMemoryStore — NEVER bubble exception to user!
      }
    }
  }
}

function broadcastRealtime(event, payload) {
  try {
    import('./realtimeSync.js').then(({ realtimeSync }) => {
      realtimeSync.broadcast(event, payload);
    }).catch(() => {});
  } catch {}
}

// Map Supabase DB row (snake_case) → app user object (camelCase)
function dbUserToApp(row) {
  if (!row) return null;

  // Retrieve cached local fields if available to preserve sub-balance separation
  let cached = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USERS);
    if (raw) {
      const all = JSON.parse(raw);
      cached = all.find(u => u.id === row.id);
    }
  } catch {}

  const walletBalance = Number(row.wallet_balance ?? 150);
  const totalDeposited = Number(row.total_deposited ?? 0);
  const hasDeposited = Boolean(row.has_deposited ?? (totalDeposited >= 100));

  let depositBalance = cached?.depositBalance;
  let bonusBalance = cached?.bonusBalance;
  let winningsBalance = cached?.winningsBalance;
  let bonusClaimed = cached?.bonusClaimed ?? true;
  let wageringRequired = cached?.wageringRequired;
  let wageringWagered = cached?.wageringWagered ?? 0;
  let qualifyingDeposit = cached?.qualifyingDeposit ?? totalDeposited;

  if (depositBalance === undefined || bonusBalance === undefined || winningsBalance === undefined) {
    if (totalDeposited > 0) {
      depositBalance = Math.min(walletBalance, totalDeposited);
      bonusBalance = 0;
      winningsBalance = Math.max(0, walletBalance - depositBalance);
    } else {
      bonusBalance = Math.min(walletBalance, 150);
      depositBalance = 0;
      winningsBalance = Math.max(0, walletBalance - bonusBalance);
    }
  }

  if (wageringRequired === undefined) {
    wageringRequired = Number(((bonusBalance * 0.5) + (qualifyingDeposit * 0.5)).toFixed(2));
  }

  const wageringRemaining = Math.max(0, Number((wageringRequired - wageringWagered).toFixed(2)));

  const hasHit10k = Boolean(cached?.hasHit10k || walletBalance >= 10000);
  const welcomeBonusClaimed = Boolean(
    row.welcome_bonus_claimed ?? cached?.welcomeBonusClaimed ?? bonusClaimed
  );
  const welcomeBonusSeen = Boolean(
    row.welcome_bonus_seen ??
      cached?.welcomeBonusSeen ??
      safeStorageGet(`crvper_welcome_bonus_seen_${row.id}`) === '1'
  );

  return {
    id: row.id,
    phone: row.phone,
    password: row.password,
    walletBalance,
    depositBalance: Number(depositBalance.toFixed(2)),
    bonusBalance: Number(bonusBalance.toFixed(2)),
    winningsBalance: Number(winningsBalance.toFixed(2)),
    bonusClaimed,
    welcomeBonusClaimed,
    welcomeBonusSeen,
    wageringRequired: Number(wageringRequired.toFixed(2)),
    wageringWagered: Number(wageringWagered.toFixed(2)),
    wageringRemaining,
    qualifyingDeposit: Number(qualifyingDeposit.toFixed(2)),
    hasDeposited,
    hasHit10k,
    totalDeposited,
    totalWithdrawn: Number(row.total_withdrawn ?? 0),
    referredBy: row.referred_by ?? null,
    createdAt: row.created_at
  };
}

// Map app user object → Supabase DB row
function appUserToDb(user) {
  const cleanPhone = String(user.phone || '').replace(/\D/g, '').trim() || user.phone;
  return {
    id: user.id,
    phone: cleanPhone,
    password: user.password,
    wallet_balance: user.walletBalance,
    has_deposited: user.hasDeposited,
    total_deposited: user.totalDeposited,
    total_withdrawn: user.totalWithdrawn,
    referred_by: user.referredBy ?? null,
    created_at: user.createdAt
  };
}

function dbDepositToApp(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    userPhone: row.user_phone,
    amount: Number(row.amount),
    utr: row.utr,
    screenshotUrl: row.screenshot_url,
    promoterCode: row.promoter_code,
    status: row.status,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    approvedAt: row.approved_at,
    rejectedAt: row.rejected_at
  };
}

function dbWithdrawalToApp(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    userPhone: row.user_phone,
    amount: Number(row.amount),
    upiId: row.upi_id,
    qrUrl: row.qr_url,
    status: row.status,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    completedAt: row.completed_at,
    rejectedAt: row.rejected_at
  };
}

function dbPromoterToApp(row) {
  if (!row) return null;
  return {
    id: row.id,
    phone: row.phone,
    socialUsername: row.social_username,
    password: row.password,
    code: row.code,
    totalInvited: row.total_invited ?? 0,
    totalDepositsFromInvited: Number(row.total_deposits_from_invited ?? 0),
    commissionBalance: Number(row.commission_balance ?? 0),
    createdAt: row.created_at
  };
}

// ─── Ensure user exists in Supabase before FK-dependent inserts ───────────────
// Heals ID mismatches and guarantees foreign keys never fail with 23503
async function ensureUserInSupabase(user) {
  if (!isSupabaseReady() || !user) return user;
  try {
    const cleanPhone = String(user.phone || '').replace(/\D/g, '').trim();

    // 1. Check if user already exists by exact ID
    if (user.id) {
      const { data: byId } = await supabase
        .from('users')
        .select('id, phone')
        .eq('id', user.id)
        .maybeSingle();

      if (byId) {
        return user;
      }
    }

    // 2. Check if user exists by phone in Supabase (resolves ID divergence)
    if (cleanPhone) {
      const { data: byPhone } = await supabase
        .from('users')
        .select('*')
        .eq('phone', cleanPhone)
        .maybeSingle();

      if (byPhone) {
        user.id = byPhone.id;
        user.phone = byPhone.phone;

        // Sync aligned ID to local cache
        const rawUsers = safeStorageGet(STORAGE_KEYS.USERS);
        if (rawUsers) {
          try {
            const users = JSON.parse(rawUsers);
            const idx = users.findIndex(u => String(u.phone).replace(/\D/g, '').trim() === cleanPhone || u.id === byPhone.id);
            if (idx !== -1) {
              users[idx].id = byPhone.id;
              safeStorageSet(STORAGE_KEYS.USERS, users);
            }
          } catch {}
        }
        safeStorageSet(STORAGE_KEYS.CURRENT_USER, user);
        return user;
      }
    }

    // 3. User does not exist in Supabase yet — insert new record
    const dbPayload = appUserToDb(user);
    if (cleanPhone) dbPayload.phone = cleanPhone;

    const { data: inserted, error: insertErr } = await supabase
      .from('users')
      .upsert(dbPayload, { onConflict: 'id' })
      .select('id, phone')
      .maybeSingle();

    if (!insertErr && inserted?.id) {
      user.id = inserted.id;
      safeStorageSet(STORAGE_KEYS.CURRENT_USER, user);
      return user;
    }

    if (insertErr && cleanPhone) {
      console.warn('[Supabase] ensureUserInSupabase insert notice:', insertErr.message);
      // If error was unique phone constraint, retrieve existing row ID
      const { data: conflictRow } = await supabase
        .from('users')
        .select('id, phone')
        .eq('phone', cleanPhone)
        .maybeSingle();
      if (conflictRow?.id) {
        user.id = conflictRow.id;
        safeStorageSet(STORAGE_KEYS.CURRENT_USER, user);
        return user;
      }
    }
  } catch (e) {
    console.warn('[Supabase] ensureUserInSupabase exception:', e.message);
  }
  return user;
}

// ─── Storage Service ──────────────────────────────────────────────────────────

export const storage = {

  // ── Promoter Helpers ──────────────────────────────────────────────────────
  PROMOTER_PAYOUT_STATUS,
  ALLOWED_PAYOUT_TRANSITIONS,
  normalizePayoutStatus,
  canTransitionPromoterPayout,

  // ── Admin Settings ──────────────────────────────────────────────────────────

  // Helper: parse qr_image_url which may be a plain data URI or our JSON envelope
  _parseQrEnvelope(raw) {
    if (!raw) return { qrImageUrl: DEFAULT_UPI_QR, soundModes: {}, soundData: {}, promotions: {}, auditLogs: [], promoterPayouts: [] };
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.qr !== undefined) {
        return {
          qrImageUrl: parsed.qr || DEFAULT_UPI_QR,
          soundModes: parsed.soundModes || {},
          soundData: parsed.soundData || {},
          promotions: parsed.promotions || {},
          auditLogs: parsed.auditLogs || [],
          promoterPayouts: Array.isArray(parsed.promoterPayouts) ? parsed.promoterPayouts : []
        };
      }
    } catch {}
    // Plain string (legacy — just the QR data URI)
    return { qrImageUrl: raw, soundModes: {}, soundData: {}, promotions: {}, auditLogs: [], promoterPayouts: [] };
  },

  // Build JSON envelope for storing in qr_image_url
  _buildQrEnvelope(qrImageUrl, soundModes, soundData, promotions = {}, auditLogs = [], promoterPayouts = []) {
    return JSON.stringify({
      qr: qrImageUrl || DEFAULT_UPI_QR,
      soundModes: soundModes || {},
      soundData: soundData || {},
      promotions: promotions || {},
      auditLogs: auditLogs || [],
      promoterPayouts: Array.isArray(promoterPayouts) ? promoterPayouts : []
    });
  },

  async getAdminSettingsAsync() {
    return singleFlight('admin_settings', 10000, async () => {
      if (isSupabaseReady()) {
        const { data, error } = await supabase
          .from('admin_settings')
          .select('*')
          .eq('id', 1)
          .single();
        if (!error && data) {
          const envelope = this._parseQrEnvelope(data.qr_image_url);
          const settings = {
            ...DEFAULT_ADMIN_SETTINGS,
            upiId: data.upi_id,
            payeeName: resolvePayeeName(data.payee_name),
            qrImageUrl: envelope.qrImageUrl,
            minDeposit: Number(data.min_deposit || DEFAULT_ADMIN_SETTINGS.minDeposit),
            maxDeposit: Number(envelope.promotions?.maxDeposit ?? DEFAULT_ADMIN_SETTINGS.maxDeposit),
            minWithdraw: Number(data.min_withdraw),
            signupBonus: Number(data.signup_bonus),
            promoActive: envelope.promotions?.promoActive !== undefined ? Boolean(envelope.promotions.promoActive) : DEFAULT_ADMIN_SETTINGS.promoActive,
            minQualifyingDeposit: Number(envelope.promotions?.minQualifyingDeposit ?? DEFAULT_ADMIN_SETTINGS.minQualifyingDeposit),
            wageringPercentage: Number(envelope.promotions?.wageringPercentage ?? DEFAULT_ADMIN_SETTINGS.wageringPercentage),
            aviatorWingoLimitMultiplier: Number(envelope.promotions?.aviatorWingoLimitMultiplier ?? DEFAULT_ADMIN_SETTINGS.aviatorWingoLimitMultiplier),
            eligibleGames: envelope.promotions?.eligibleGames || DEFAULT_ADMIN_SETTINGS.eligibleGames,
            auditLogs: envelope.auditLogs || [],
            promoterPayouts: envelope.promoterPayouts || [],
            soundModes: envelope.soundModes,
          };
          const normalizedEnvelopePayouts = (envelope.promoterPayouts || [])
            .map(normalizePromoterPayout)
            .filter(Boolean)
            .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          const useDedicatedTable = await hasPromoterWithdrawalsTable();
          if (!useDedicatedTable && Array.isArray(envelope.promoterPayouts)) {
            safeStorageSet(STORAGE_KEYS.PROMOTER_PAYOUTS, normalizedEnvelopePayouts);
            settings.promoterPayouts = normalizedEnvelopePayouts;
          } else {
            settings.promoterPayouts = this.getPromoterPayouts();
          }
          safeStorageSet(STORAGE_KEYS.ADMIN_SETTINGS, settings);

          try {
            if (envelope.soundData) {
              Object.keys(envelope.soundData).forEach(key => {
                window.dispatchEvent(new CustomEvent('crvper_sound_updated', {
                  detail: { key, dataUrl: envelope.soundData[key]?.dataUrl, meta: envelope.soundData[key] }
                }));
              });
            }
            window.dispatchEvent(new CustomEvent('crvper_settings_updated'));
          } catch {}

          return settings;
        }
      }
      return this.getAdminSettings();
    });
  },

  getAdminSettings() {
    const data = safeStorageGet(STORAGE_KEYS.ADMIN_SETTINGS);
    if (!data) {
      safeStorageSet(STORAGE_KEYS.ADMIN_SETTINGS, DEFAULT_ADMIN_SETTINGS);
      return DEFAULT_ADMIN_SETTINGS;
    }
    try {
      const parsed = typeof data === 'string' ? JSON.parse(data) : data;
      const soundModes = parsed.soundModes || DEFAULT_ADMIN_SETTINGS.soundModes;
      return {
        ...DEFAULT_ADMIN_SETTINGS,
        ...parsed,
        payeeName: resolvePayeeName(parsed.payeeName),
        minDeposit: Number(parsed.minDeposit ?? DEFAULT_ADMIN_SETTINGS.minDeposit),
        maxDeposit: Number(parsed.maxDeposit ?? DEFAULT_ADMIN_SETTINGS.maxDeposit),
        soundModes,
        customSounds: {
          ...DEFAULT_ADMIN_SETTINGS.customSounds,
          ...(parsed.customSounds || {})
        }
      };
    } catch {
      return DEFAULT_ADMIN_SETTINGS;
    }
  },

  async updateAdminSettings(newSettings) {
    const current = this.getAdminSettings();
    const updated = { ...current, ...newSettings };
    // Never let a localStorage quota error abort the Supabase persistence write!
    const cacheCopy = { ...updated };
    delete cacheCopy.soundData;
    delete cacheCopy.customSounds;
    safeStorageSet(STORAGE_KEYS.ADMIN_SETTINGS, cacheCopy);

    if (isSupabaseReady()) {
      // Read the current row directly from Supabase to preserve existing soundData, modes, and promoterPayouts
      const { data: existing, error: fetchErr } = await supabase
        .from('admin_settings')
        .select('*')
        .eq('id', 1)
        .single();
      if (fetchErr) {
        throw new Error('Failed to load admin settings from database: ' + fetchErr.message);
      }

      let currentQr = updated.qrImageUrl || existing?.qr_image_url || '';
      let soundModes = updated.soundModes || {};
      let soundData = {};
      let promotions = {
        promoActive: updated.promoActive ?? true,
        minQualifyingDeposit: updated.minQualifyingDeposit ?? 100,
        maxDeposit: Number(updated.maxDeposit ?? 100000),
        wageringPercentage: updated.wageringPercentage ?? 50,
        aviatorWingoLimitMultiplier: updated.aviatorWingoLimitMultiplier ?? 3.0,
        eligibleGames: updated.eligibleGames || DEFAULT_ADMIN_SETTINGS.eligibleGames
      };
      let auditLogs = updated.auditLogs || [];
      let promoterPayouts = newSettings.promoterPayouts !== undefined
        ? newSettings.promoterPayouts
        : this.getPromoterPayouts();

      try {
        const parsed = JSON.parse(existing?.qr_image_url || '{}');
        if (parsed && typeof parsed === 'object') {
          if (!newSettings.qrImageUrl && parsed.qr) currentQr = parsed.qr;
          soundModes = { ...(parsed.soundModes || {}), ...soundModes };
          soundData = parsed.soundData || {};
          promotions = { ...(parsed.promotions || {}), ...promotions };
          auditLogs = newSettings.auditLogs !== undefined ? newSettings.auditLogs : (parsed.auditLogs || auditLogs);
          promoterPayouts = newSettings.promoterPayouts !== undefined
            ? newSettings.promoterPayouts
            : (Array.isArray(parsed.promoterPayouts) ? parsed.promoterPayouts : promoterPayouts);
        }
      } catch {}

      const envelope = this._buildQrEnvelope(currentQr, soundModes, soundData, promotions, auditLogs, promoterPayouts);

      const { error: upsertErr } = await supabase.from('admin_settings').upsert({
        id: 1,
        upi_id: String(updated.upiId || existing?.upi_id || '').trim(),
        payee_name: resolvePayeeName(updated.payeeName || existing?.payee_name),
        qr_image_url: envelope,
        min_deposit: Number(updated.minDeposit ?? existing?.min_deposit ?? 100),
        min_withdraw: Number(updated.minWithdraw ?? existing?.min_withdraw ?? 100),
        signup_bonus: Number(updated.signupBonus ?? existing?.signup_bonus ?? 150),
        updated_at: new Date().toISOString()
      });
      if (upsertErr) {
        throw new Error('Failed to persist admin settings to database: ' + upsertErr.message);
      }
    }

    invalidateSingleFlightCache('admin_settings');
    broadcastRealtime('settings_updated', cacheCopy);
    window.dispatchEvent(new Event('crvper_settings_updated'));
    return updated;
  },

  async logAdminSettingChange(adminUser = 'crvvper (Admin)', settingKey, previousValue, newValue) {
    const currentSettings = this.getAdminSettings();
    const auditLogs = [...(currentSettings.auditLogs || [])];
    const newLog = {
      id: 'log_' + Date.now() + Math.random().toString(36).substring(2, 5),
      timestamp: new Date().toISOString(),
      admin: adminUser,
      setting: settingKey,
      previousValue: previousValue !== undefined ? String(previousValue) : 'N/A',
      newValue: String(newValue)
    };
    auditLogs.unshift(newLog);
    const trimmed = auditLogs.slice(0, 100);
    await this.updateAdminSettings({ auditLogs: trimmed });
    return newLog;
  },

  // ── Users & Wallet ──────────────────────────────────────────────────────────

  getUsers() {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.USERS), []);
    return Array.isArray(parsed) ? parsed : [];
  },

  saveUsers(users) {
    safeStorageSet(STORAGE_KEYS.USERS, users);
  },

  async getUsersAsync() {
    return singleFlight('users_list', 4000, async () => {
      if (isSupabaseReady()) {
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && data) {
          const mapped = data.map(dbUserToApp);
          safeStorageSet(STORAGE_KEYS.USERS, mapped);
          return mapped;
        }
      }
      return this.getUsers();
    });
  },

  async refreshCurrentUserFromSupabase() {
    const currentUser = this.getCurrentUser();
    if (!currentUser || !isSupabaseReady()) return currentUser;
    const lastWrite = lastLocalWalletWriteAt.get(currentUser.id) || 0;
    // Do not overwrite recent in-flight or just-completed real-time game wallet updates with stale DB polls
    if (Date.now() - lastWrite < 5000 || walletSyncQueues.has(currentUser.id)) {
      return currentUser;
    }
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', currentUser.id)
        .maybeSingle();
      // Re-check after network await in case a game bet/win happened while fetching
      const latestWrite = lastLocalWalletWriteAt.get(currentUser.id) || 0;
      if (Date.now() - latestWrite < 5000 || walletSyncQueues.has(currentUser.id)) {
        return this.getCurrentUser() || currentUser;
      }
      if (!error && data) {
        const freshUser = dbUserToApp(data);
        const users = this.getUsers();
        const idx = users.findIndex(u => u.id === freshUser.id);
        if (idx !== -1) users[idx] = freshUser; else users.push(freshUser);
        this.saveUsers(users);
        safeStorageSet(STORAGE_KEYS.CURRENT_USER, freshUser);
        window.dispatchEvent(new Event('crvper_user_updated'));
        return freshUser;
      }
    } catch (e) {
      console.warn('[Storage] refreshCurrentUserFromSupabase error:', e);
    }
    return currentUser;
  },

  getCurrentUser() {
    const data = safeStorageGet(STORAGE_KEYS.CURRENT_USER);
    if (!data) return null;
    try {
      return typeof data === 'string' ? JSON.parse(data) : data;
    } catch {
      return null;
    }
  },

  setCurrentUser(user) {
    if (user) {
      safeStorageSet(STORAGE_KEYS.CURRENT_USER, user);
      try {
        const users = this.getUsers();
        const idx = users.findIndex(u => u.id === user.id);
        if (idx !== -1) users[idx] = user;
        else users.push(user);
        this.saveUsers(users);
      } catch {}
    } else {
      const ls = globalThis.localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
      if (ls) {
        try { ls.removeItem(STORAGE_KEYS.CURRENT_USER); } catch {}
      }
      inMemoryStore.delete(STORAGE_KEYS.CURRENT_USER);
    }
    window.dispatchEvent(new Event('crvper_user_updated'));
  },

  updateUser(userId, partial) {
    if (!userId || !partial) return null;
    try {
      const users = this.getUsers();
      const idx = users.findIndex(u => u.id === userId);
      if (idx !== -1) {
        users[idx] = { ...users[idx], ...partial };
        this.saveUsers(users);
        const curr = this.getCurrentUser();
        if (curr && curr.id === userId) {
          const updatedCurrent = { ...curr, ...partial };
          safeStorageSet(STORAGE_KEYS.CURRENT_USER, updatedCurrent);
          window.dispatchEvent(new Event('crvper_user_updated'));
        }
        return users[idx];
      }
    } catch (e) {
      console.warn('[Storage] updateUser error:', e.message);
    }
    return null;
  },

  async updateUserPassword(userId, newPassword, currentPassword = null) {
    if (!userId) {
      throw new Error('User identifier is required.');
    }
    const pwdCheck = validateNewPassword(newPassword);
    if (!pwdCheck.ok) {
      throw new Error(pwdCheck.error);
    }

    if (currentPassword !== null) {
      let matches = false;
      if (isSupabaseReady()) {
        const { data } = await supabase
          .from('users')
          .select('password')
          .eq('id', userId)
          .maybeSingle();
        if (data) matches = String(data.password) === String(currentPassword);
      }
      if (!matches) {
        const cachedUser = this.getUsers().find(u => u.id === userId) || this.getCurrentUser();
        if (cachedUser?.password) {
          matches = String(cachedUser.password) === String(currentPassword);
        }
      }
      if (!matches) {
        throw new Error('Current password does not match.');
      }
    }

    if (isSupabaseReady()) {
      const { error } = await supabase
        .from('users')
        .update({ password: newPassword })
        .eq('id', userId);
      if (error) {
        throw new Error('Could not update password in database: ' + error.message);
      }
    }

    const updated = this.updateUser(userId, { password: newPassword });
    const curr = this.getCurrentUser();
    if (curr && curr.id === userId) {
      safeStorageSet(STORAGE_KEYS.CURRENT_USER, { ...curr, password: newPassword });
      window.dispatchEvent(new Event('crvper_user_updated'));
    }
    invalidateSingleFlightCache('users_list');
    this.logAdminSettingChange(`Player ${userId.slice(-6)}`, 'USER_PASSWORD_CHANGE', '******', 'Updated').catch(() => {});
    return updated;
  },

  getDeviceSessions(userId) {
    return getDeviceSessions(userId);
  },

  revokeDeviceSession(userId, sessionId) {
    const ok = revokeDeviceSession(userId, sessionId);
    if (ok) {
      broadcastRealtime('session_revoked', { userId, sessionId });
    }
    return ok;
  },

  revokeOtherDeviceSessions(userId, currentSessionId = null) {
    const count = revokeOtherDeviceSessions(userId);
    broadcastRealtime('session_revoked', { userId, keepSessionId: currentSessionId });
    return count;
  },

  async registerUser({ phone, password, inviteCode }) {
    const cleanPhone = String(phone || '').replace(/\D/g, '').trim();
    if (!cleanPhone || cleanPhone.length < 10) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }

    const pwdCheck = validateNewPassword(password);
    if (!pwdCheck.ok) {
      throw new Error(pwdCheck.error);
    }

    const users = this.getUsers();
    if (users.find(u => String(u.phone).replace(/\D/g, '').trim() === cleanPhone)) {
      throw new Error('This phone number is already registered. Please log in.');
    }

    // Check Supabase too (with cold-wake retry)
    if (isSupabaseReady()) {
      try {
        const { data: existing } = await withSupabaseRetry(() =>
          supabase
            .from('users')
            .select('id')
            .eq('phone', cleanPhone)
            .maybeSingle()
        );
        if (existing) throw new Error('This phone number is already registered. Please log in.');
      } catch (err) {
        if (err?.message?.includes('already registered')) throw err;
      }
    }

    // Check promoter code (sync from Supabase first so referral works on any device)
    let validPromoCode = null;
    if (inviteCode && inviteCode.trim()) {
      const codeClean = inviteCode.trim().toUpperCase();
      const promoters = await this.getPromotersAsync();
      let matchedPromo = promoters.find(p => String(p.code || '').toUpperCase() === codeClean);
      if (!matchedPromo && isSupabaseReady()) {
        try {
          const { data: dbPromo } = await supabase
            .from('promoters')
            .select('*')
            .ilike('code', codeClean)
            .maybeSingle();
          if (dbPromo) {
            matchedPromo = dbPromoterToApp(dbPromo);
            promoters.push(matchedPromo);
          }
        } catch {}
      }
      if (matchedPromo) {
        validPromoCode = matchedPromo.code;
        matchedPromo.totalInvited = (matchedPromo.totalInvited || 0) + 1;
        this.savePromoters(promoters);
        if (isSupabaseReady()) {
          await supabase
            .from('promoters')
            .update({ total_invited: matchedPromo.totalInvited })
            .eq('id', matchedPromo.id);
        }
        const currentPromo = this.getCurrentPromoter();
        if (currentPromo && currentPromo.id === matchedPromo.id) {
          currentPromo.totalInvited = matchedPromo.totalInvited;
          safeStorageSet(STORAGE_KEYS.CURRENT_PROMOTER, currentPromo);
        }
        window.dispatchEvent(new Event('crvper_promoter_updated'));
        broadcastRealtime('promoter_updated', { promoterId: matchedPromo.id, totalInvited: matchedPromo.totalInvited });
      }
    }

    const settings = this.getAdminSettings();
    const signupBonus = settings.promoActive ? Number(settings.signupBonus ?? 150.00) : 0;
    const wageringReq = settings.promoActive ? Number((signupBonus * ((settings.wageringPercentage ?? 50) / 100)).toFixed(2)) : 0;

    const newUser = {
      id: 'usr_' + Date.now() + Math.random().toString(36).substring(2, 6),
      phone,
      password,
      walletBalance: signupBonus,
      depositBalance: 0.00,
      bonusBalance: signupBonus,
      winningsBalance: 0.00,
      bonusClaimed: signupBonus > 0,
      welcomeBonusClaimed: signupBonus > 0,
      welcomeBonusSeen: false,
      wageringRequired: wageringReq,
      wageringWagered: 0.00,
      wageringRemaining: wageringReq,
      qualifyingDeposit: 0.00,
      hasDeposited: false,
      totalDeposited: 0,
      totalWithdrawn: 0,
      referredBy: validPromoCode,
      createdAt: new Date().toISOString()
    };

    // Save to Supabase (with cold-wake retry)
    if (isSupabaseReady()) {
      const { error } = await withSupabaseRetry(() =>
        supabase.from('users').insert(appUserToDb(newUser))
      );
      if (error) console.error('[Supabase] registerUser error:', error.message);
    }

    users.push(newUser);
    this.saveUsers(users);
    this.setCurrentUser(newUser);
    registerDeviceSession(newUser.id, 'player');
    invalidateSingleFlightCache('users_list');

    if (signupBonus > 0) {
      await this.addTransaction({
        id: `welcome_bonus_${newUser.id}`,
        userId: newUser.id,
        type: 'BONUS',
        amount: signupBonus,
        description: `Signup Promotional Welcome Bonus (₹${signupBonus})`,
        status: 'COMPLETED'
      });
    }

    return newUser;
  },

  isWelcomeBonusSeen(userId) {
    if (!userId) return true;
    try {
      if (safeStorageGet(`crvper_welcome_bonus_seen_${userId}`) === '1') return true;
    } catch {}
    const u = this.getUsers().find((x) => x.id === userId) || this.getCurrentUser();
    return Boolean(u?.welcomeBonusSeen);
  },

  async markWelcomeBonusSeen(userId) {
    if (!userId) return;
    try {
      safeStorageSet(`crvper_welcome_bonus_seen_${userId}`, '1');
    } catch {}
    this.updateUser(userId, { welcomeBonusSeen: true, welcomeBonusClaimed: true });
    if (isSupabaseReady()) {
      try {
        await supabase
          .from('users')
          .update({ welcome_bonus_seen: true, welcome_bonus_claimed: true })
          .eq('id', userId);
      } catch {
        // Optional column until supabase-migration-welcome-bonus.sql is applied
      }
    }
  },

  async loginUser(phone, password) {
    const cleanPhone = String(phone || '').replace(/\D/g, '').trim() || String(phone || '').trim();
    const rateKey = `login_user:${cleanPhone || 'unknown'}`;
    assertRateLimitAllowed(rateKey, { maxAttempts: 6, windowMs: 120_000, lockMs: 120_000 });

    if (isSupabaseReady()) {
      try {
        const { data, error } = await withSupabaseRetry(() =>
          supabase
            .from('users')
            .select('*')
            .eq('phone', phone)
            .eq('password', password)
            .maybeSingle()
        );

        if (!error && data) {
          clearRateLimit(rateKey);
          const user = dbUserToApp(data);
          try {
            const users = this.getUsers();
            const idx = users.findIndex(u => u.id === user.id);
            if (idx !== -1) users[idx] = user; else users.push(user);
            this.saveUsers(users);
          } catch {}
          try {
            this.setCurrentUser(user);
            registerDeviceSession(user.id, 'player');
          } catch {}
          return user;
        }
      } catch (e) {
        console.warn('[Supabase] loginUser retry notice:', e?.message);
      }
    }

    // Fallback to localStorage — identical generic error message prevents account enumeration
    const users = this.getUsers();
    const user = users.find(u => u.phone === phone && u.password === password);
    if (!user) {
      recordRateLimitAttempt(rateKey, { maxAttempts: 6, windowMs: 120_000, lockMs: 120_000 });
      throw new Error(GENERIC_AUTH_ERROR);
    }
    clearRateLimit(rateKey);
    this.setCurrentUser(user);
    registerDeviceSession(user.id, 'player');
    return user;
  },

  async updateWalletBalance(userId, deltaAmount, reason = 'Game Activity', options = {}) {
    let users = this.getUsers();
    let idx = users.findIndex(u => u.id === userId);
    if (idx === -1 && isSupabaseReady()) {
      const dbUsers = await this.getUsersAsync();
      users = dbUsers;
      idx = users.findIndex(u => u.id === userId);
      if (idx === -1) {
        try {
          const { data: dbUser } = await supabase.from('users').select('*').eq('id', userId).maybeSingle();
          if (dbUser) {
            users.push(dbUserToApp(dbUser));
            idx = users.length - 1;
          }
        } catch {}
      }
    }
    if (idx === -1) return null;

    deltaAmount = Number(Number(deltaAmount || 0).toFixed(2));
    if (!Number.isFinite(deltaAmount)) return null;

    const u = users[idx];
    let depBal = Number(u.depositBalance ?? 0);
    let bonBal = Number(u.bonusBalance ?? 0);
    let winBal = Number(u.winningsBalance ?? 0);

    const curTotal = Number(u.walletBalance || 0);
    // Auto-heal missing sub-balances only when divergence exceeds rounding tolerance (0.02)
    if (Math.abs((depBal + bonBal + winBal) - curTotal) > 0.02 && curTotal > 0) {
      if ((u.totalDeposited || 0) > 0) {
        depBal = Math.min(curTotal, u.totalDeposited);
        bonBal = 0;
        winBal = Math.max(0, curTotal - depBal);
      } else {
        bonBal = Math.min(curTotal, 150);
        depBal = 0;
        winBal = Math.max(0, curTotal - bonBal);
      }
    }

    const reasonLower = reason.toLowerCase();

    if (deltaAmount < 0) {
      const wagerAmt = Math.abs(deltaAmount);
      let rem = wagerAmt;

      if (reasonLower.includes('withdrawal')) {
        // Withdrawal holds pull from winnings first, then deposit, then bonus
        const fromWin = Math.min(winBal, rem);
        winBal -= fromWin;
        rem -= fromWin;

        const fromDep = Math.min(depBal, rem);
        depBal -= fromDep;
        rem -= fromDep;

        if (rem > 0) {
          bonBal = Math.max(0, bonBal - rem);
        }
      } else {
        // Game wagers consume bonusBalance first, then depositBalance, then winningsBalance
        const fromBonus = Math.min(bonBal, rem);
        bonBal -= fromBonus;
        rem -= fromBonus;

        const fromDep = Math.min(depBal, rem);
        depBal -= fromDep;
        rem -= fromDep;

        const fromWin = Math.min(winBal, rem);
        winBal -= fromWin;
        rem -= fromWin;

        // Advance wagering requirement for eligible game wagers
        const isEligibleWager = !reasonLower.includes('cancel') && !reasonLower.includes('hold');
        if (isEligibleWager) {
          u.wageringWagered = Number(((u.wageringWagered || 0) + wagerAmt).toFixed(2));
          const req = Number(u.wageringRequired || 0);
          u.wageringRemaining = Math.max(0, Number((req - u.wageringWagered).toFixed(2)));
        }

        // Add ledger record for bet unless caller manages exact ledger entry itself
        if (!options?.skipDefaultTx) {
          this.addTransaction({
            userId,
            type: 'WAGER',
            amount: wagerAmt,
            description: reason,
            status: 'COMPLETED'
          }).catch(() => {});
        }
      }
    } else if (deltaAmount > 0) {
      if (reasonLower.includes('refund')) {
        depBal += deltaAmount;
        if (reasonLower.includes('bet') || reasonLower.includes('cancel')) {
          u.wageringWagered = Math.max(0, Number(((u.wageringWagered || 0) - deltaAmount).toFixed(2)));
          const req = Number(u.wageringRequired || 0);
          u.wageringRemaining = Math.max(0, Number((req - u.wageringWagered).toFixed(2)));
        }
        if (!options?.skipDefaultTx) {
          this.addTransaction({
            userId,
            type: 'REFUND',
            amount: deltaAmount,
            description: reason,
            status: 'COMPLETED'
          }).catch(() => {});
        }
      } else {
        // Game win profit goes to winningsBalance
        winBal += deltaAmount;
        if (!options?.skipDefaultTx) {
          this.addTransaction({
            userId,
            type: 'WIN',
            amount: deltaAmount,
            description: reason,
            status: 'COMPLETED'
          }).catch(() => {});
        }
      }
    }

    u.depositBalance = Number(Math.max(0, depBal).toFixed(2));
    u.bonusBalance = Number(Math.max(0, bonBal).toFixed(2));
    u.winningsBalance = Number(Math.max(0, winBal).toFixed(2));
    const newBalance = Number((u.depositBalance + u.bonusBalance + u.winningsBalance).toFixed(2));
    u.walletBalance = newBalance;
    if (newBalance >= 10000) {
      u.hasHit10k = true;
    }
    lastLocalWalletWriteAt.set(userId, Date.now());

    this.saveUsers(users);

    const currentUser = this.getCurrentUser();
    if (currentUser && currentUser.id === userId) {
      Object.assign(currentUser, {
        walletBalance: newBalance,
        depositBalance: u.depositBalance,
        bonusBalance: u.bonusBalance,
        winningsBalance: u.winningsBalance,
        wageringRequired: u.wageringRequired,
        wageringWagered: u.wageringWagered,
        wageringRemaining: u.wageringRemaining,
        hasHit10k: Boolean(u.hasHit10k)
      });
      safeStorageSet(STORAGE_KEYS.CURRENT_USER, currentUser);
      window.dispatchEvent(new CustomEvent('crvper_wallet_delta', {
        detail: { newBalance, deltaAmount, reason }
      }));
      window.dispatchEvent(new Event('crvper_user_updated'));
    }

    // Serialize Supabase wallet sync per user so rapid bets/wins arrive in exact chronological order
    if (isSupabaseReady()) {
      const prevQueue = walletSyncQueues.get(userId) || Promise.resolve();
      const nextQueue = prevQueue
        .catch(() => {})
        .then(async () => {
          const latestUser = this.getUsers().find(usr => usr.id === userId);
          const latestBalance = latestUser ? Number(latestUser.walletBalance || 0) : newBalance;
          const { error } = await supabase
            .from('users')
            .update({ wallet_balance: latestBalance })
            .eq('id', userId);
          if (error) console.error('[Supabase] wallet update error:', error.message);
        })
        .finally(() => {
          if (walletSyncQueues.get(userId) === nextQueue) {
            walletSyncQueues.delete(userId);
          }
          lastLocalWalletWriteAt.set(userId, Date.now());
        });
      walletSyncQueues.set(userId, nextQueue);
    }

    return newBalance;
  },

  // ── Winning Limit Check (Disabled platform-wide) ─────────────────────────
  checkGameWinningLimit(userId, gameName = 'Aviator') {
    return {
      isLimitReached: false,
      qualifyingDeposit: 100,
      multiplier: Infinity,
      threshold: Infinity,
      currentWinnings: 0,
      reason: null,
      message: null
    };
  },

  // ── Withdrawal Eligibility Validator ─────────────────────────────────────────
  getWithdrawalEligibility(userId) {
    const user = this.getCurrentUser()?.id === userId ? this.getCurrentUser() : this.getUsers().find(u => u.id === userId);
    if (!user) {
      return {
        isEligible: false,
        hasDeposited: false,
        depositRequired: 100,
        depositRemaining: 100,
        depositMessage: 'A minimum deposit of ₹100 is required to become eligible for withdrawal under this promotion.',
        hasMetWagering: false,
        wageringRequired: 0,
        wageringWagered: 0,
        wageringRemaining: 0,
        wageringMessage: null,
        depositBalance: 0,
        bonusBalance: 0,
        winningsBalance: 0,
        rawWithdrawableBalance: 0,
        withdrawableBalance: 0,
        totalBalance: 0,
        withdrawalCount: 0,
        maxWithdrawalRequests: 3,
        remainingWithdrawalRequests: 3,
        totalWithdrawnAmount: 0,
        maxCombinedWithdrawal: 5000,
        remainingCombinedWithdrawal: 5000,
        isLimitReached: false,
        limitMessage: null
      };
    }

    const settings = this.getAdminSettings();
    const minQualifyingDeposit = Number(settings.minQualifyingDeposit ?? 100);
    const totalDep = Number(user.totalDeposited || 0);
    // A user qualifies ONLY if admin has explicitly approved their deposit (hasDeposited flag)
    // OR their total approved deposits reach the minimum threshold — never from winnings
    const hasMetDeposit = Boolean(user.hasDeposited === true || totalDep >= minQualifyingDeposit);
    const depositRemaining = Math.max(0, Number((minQualifyingDeposit - totalDep).toFixed(2)));

    const depositMessage = !hasMetDeposit
      ? `You must make a minimum deposit of ₹${minQualifyingDeposit} before you can withdraw. Bonus winnings cannot be withdrawn without a real deposit.`
      : null;

    const wageringRequired = Number(user.wageringRequired || 0);
    const wageringWagered = Number(user.wageringWagered || 0);
    const wageringRemaining = Math.max(0, Number((wageringRequired - wageringWagered).toFixed(2)));
    const hasMetWagering = wageringRemaining === 0;

    const wageringMessage = !hasMetWagering
      ? `You need to wager ₹${wageringRemaining.toFixed(2)} more to meet your promotional requirement.`
      : null;

    const depositBal = Number(user.depositBalance || 0);
    const winBal = Number(user.winningsBalance || 0);
    const bonBal = Number(user.bonusBalance || 0);
    const totalBal = Number(user.walletBalance || (depositBal + winBal + bonBal));

    // Platform Policy: Max 3 withdrawal requests & Max ₹1,000 combined total limit
    // Resets after 12 hours once the user hits the maximum limit
    const maxWithdrawalRequests = Number(settings.maxWithdrawalRequests ?? 3);
    const maxCombinedWithdrawal = Number(settings.maxCombinedWithdrawal ?? 1000);
    const resetHours = Number(settings.withdrawalLimitResetHours ?? 12);
    const resetWindowMs = resetHours * 60 * 60 * 1000;

    const allWithdrawals = this.getWithdrawals();
    
    // Check if user has an existing cycle reset timestamp
    const cycleResetTime = user.withdrawalCycleResetAt ? new Date(user.withdrawalCycleResetAt).getTime() : 0;
    
    // Withdrawals in current active cycle
    let userWithdrawals = allWithdrawals.filter(w => 
      w.userId === userId && 
      w.status !== 'REJECTED' && 
      (new Date(w.createdAt).getTime() > cycleResetTime)
    );

    let withdrawalCount = userWithdrawals.length;
    let totalWithdrawnAmount = Number(userWithdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0).toFixed(2));
    let remainingCombinedWithdrawal = Math.max(0, Number((maxCombinedWithdrawal - totalWithdrawnAmount).toFixed(2)));
    let remainingWithdrawalRequests = Math.max(0, maxWithdrawalRequests - withdrawalCount);

    let isLimitReached = (withdrawalCount >= maxWithdrawalRequests) || (remainingCombinedWithdrawal <= 0);

    // Track when maximum limit was hit
    let limitHitAt = user.withdrawalLimitHitAt ? new Date(user.withdrawalLimitHitAt).getTime() : null;

    if (isLimitReached && !limitHitAt) {
      // Find the timestamp of the withdrawal that hit the limit
      const latestWth = userWithdrawals[userWithdrawals.length - 1];
      limitHitAt = latestWth ? new Date(latestWth.createdAt).getTime() : Date.now();
      this.updateUser(userId, { withdrawalLimitHitAt: new Date(limitHitAt).toISOString() });
    }

    let resetTimeRemainingMs = 0;
    let resetTimeFormatted = null;

    if (isLimitReached && limitHitAt) {
      const elapsedSinceLimit = Date.now() - limitHitAt;
      if (elapsedSinceLimit >= resetWindowMs) {
        // 12 HOURS COMPLETED! AUTOMATIC RESET OF LIMITS!
        const resetTimestamp = new Date().toISOString();
        this.updateUser(userId, { 
          withdrawalCycleResetAt: resetTimestamp, 
          withdrawalLimitHitAt: null 
        });

        // Reset tracking for return object
        withdrawalCount = 0;
        totalWithdrawnAmount = 0;
        remainingCombinedWithdrawal = maxCombinedWithdrawal;
        remainingWithdrawalRequests = maxWithdrawalRequests;
        isLimitReached = false;
        resetTimeRemainingMs = 0;
        resetTimeFormatted = null;
      } else {
        resetTimeRemainingMs = Math.max(0, resetWindowMs - elapsedSinceLimit);
        const hoursLeft = Math.floor(resetTimeRemainingMs / (1000 * 60 * 60));
        const minutesLeft = Math.floor((resetTimeRemainingMs % (1000 * 60 * 60)) / (1000 * 60));
        const secondsLeft = Math.floor((resetTimeRemainingMs % (1000 * 60)) / 1000);

        if (hoursLeft > 0) {
          resetTimeFormatted = `${hoursLeft}h ${minutesLeft}m`;
        } else if (minutesLeft > 0) {
          resetTimeFormatted = `${minutesLeft}m ${secondsLeft}s`;
        } else {
          resetTimeFormatted = `${secondsLeft}s`;
        }
      }
    }

    let limitMessage = null;
    if (isLimitReached) {
      const countdownMsg = resetTimeFormatted ? ` Resets in ${resetTimeFormatted}.` : '';
      if (withdrawalCount >= maxWithdrawalRequests) {
        limitMessage = `You have reached the maximum limit of ${maxWithdrawalRequests} withdrawal requests.${countdownMsg}`;
      } else {
        limitMessage = `You have reached the maximum combined withdrawal limit of ₹${maxCombinedWithdrawal.toLocaleString()}.${countdownMsg}`;
      }
    }

    // Raw withdrawable balance is depositBalance + winningsBalance when wagering requirements are fulfilled
    // Bonus balance (signup bonus) is NEVER withdrawable directly — only deposit + winnings
    const rawWithdrawable = hasMetDeposit && hasMetWagering
      ? Number((depositBal + winBal).toFixed(2))
      : 0;

    // Withdrawable balance is capped by remaining allowance under the ₹5,000 / 12h policy
    const withdrawableBalance = isLimitReached
      ? 0
      : Math.min(rawWithdrawable, remainingCombinedWithdrawal);

    const effectiveMin = Math.min(Number(settings.minWithdraw ?? 100), remainingCombinedWithdrawal);
    const isEligible = hasMetDeposit && hasMetWagering && !isLimitReached && withdrawableBalance >= effectiveMin;

    return {
      isEligible,
      hasDeposited: hasMetDeposit,
      depositRequired: minQualifyingDeposit,
      depositRemaining,
      depositMessage,
      hasMetWagering,
      wageringRequired,
      wageringWagered,
      wageringRemaining,
      wageringMessage,
      depositBalance: depositBal,
      bonusBalance: bonBal,
      winningsBalance: winBal,
      rawWithdrawableBalance: rawWithdrawable,
      withdrawableBalance,
      totalBalance: totalBal,
      withdrawalCount,
      maxWithdrawalRequests,
      remainingWithdrawalRequests,
      totalWithdrawnAmount,
      maxCombinedWithdrawal,
      remainingCombinedWithdrawal,
      isLimitReached,
      limitMessage,
      resetHours,
      resetTimeRemainingMs,
      resetTimeFormatted,
      withdrawalLimitHitAt: user.withdrawalLimitHitAt || null
    };
  },

  // ── Transactions ────────────────────────────────────────────────────────────

  getTransactions(userId = null) {
    const raw = safeJsonParse(safeStorageGet(STORAGE_KEYS.TRANSACTIONS), []);
    const all = Array.isArray(raw) ? raw : [];
    const normalized = all
      .map(t => ({
        ...t,
        status: (t.status === 'COMPLETED' || t.status === 'APPROVED' || t.status === 'CONFIRMED')
          ? 'CONFIRMED'
          : (t.status === 'REJECTED' || t.status === 'FAILED' ? 'REJECTED' : 'PENDING')
      }))
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    if (userId) return normalized.filter(t => String(t.userId) === String(userId));
    return normalized;
  },

  async getTransactionsAsync(userId = null, { limit = 100 } = {}) {
    if (isSupabaseReady()) {
      try {
        let query = supabase
          .from('transactions')
          .select('id,user_id,type,amount,description,status,timestamp')
          .order('timestamp', { ascending: false })
          .limit(limit);
        if (userId) query = query.eq('user_id', userId);
        const { data, error } = await query;
        if (!error && data) {
          const mapped = data.map(row => ({
            id: row.id,
            userId: row.user_id,
            type: row.type,
            amount: Number(row.amount),
            description: row.description,
            status: (row.status === 'COMPLETED' || row.status === 'APPROVED' || row.status === 'CONFIRMED')
              ? 'CONFIRMED'
              : (row.status === 'REJECTED' || row.status === 'FAILED' ? 'REJECTED' : 'PENDING'),
            timestamp: row.timestamp
          }));
          if (!userId) {
            safeStorageSet(STORAGE_KEYS.TRANSACTIONS, mapped.slice(0, 100));
          } else {
            const others = this.getTransactions().filter(t => String(t.userId) !== String(userId));
            const merged = [...mapped, ...others]
              .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
              .slice(0, 100);
            safeStorageSet(STORAGE_KEYS.TRANSACTIONS, merged);
          }
          return mapped;
        }
      } catch (err) {
        console.warn('[Supabase] getTransactionsAsync notice:', err?.message);
      }
    }
    return this.getTransactions(userId);
  },

  async updateTransactionStatus(predicate, newStatus, newDescription = null) {
    const raw = safeJsonParse(safeStorageGet(STORAGE_KEYS.TRANSACTIONS), []);
    const all = Array.isArray(raw) ? raw : [];
    let updatedTx = null;
    for (let i = 0; i < all.length; i++) {
      if (predicate(all[i])) {
        all[i].status = newStatus;
        if (newDescription) all[i].description = newDescription;
        updatedTx = all[i];
        break;
      }
    }
    if (updatedTx) {
      safeStorageSet(STORAGE_KEYS.TRANSACTIONS, all);
      if (isSupabaseReady()) {
        const dbStatus = (newStatus === 'CONFIRMED' || newStatus === 'APPROVED') ? 'COMPLETED' : newStatus;
        const updatePayload = { status: dbStatus };
        if (newDescription) updatePayload.description = newDescription;
        supabase.from('transactions').update(updatePayload).eq('id', updatedTx.id).then(() => {});
      }
      window.dispatchEvent(new Event('crvper_wallet_delta'));
      window.dispatchEvent(new Event('crvper_transactions_updated'));
    }
    return updatedTx;
  },

  async addTransaction(tx) {
    const raw = safeJsonParse(safeStorageGet(STORAGE_KEYS.TRANSACTIONS), []);
    const all = Array.isArray(raw) ? raw : [];
    const newTx = {
      id: 'tx_' + Date.now() + Math.random().toString(36).substring(2, 5),
      timestamp: new Date().toISOString(),
      ...tx
    };
    // Idempotency guard for deterministic transaction IDs (e.g. welcome_bonus_<userId>)
    const existingTx = all.find((item) => item && item.id === newTx.id);
    if (existingTx) {
      return existingTx;
    }
    all.unshift(newTx);
    safeStorageSet(STORAGE_KEYS.TRANSACTIONS, all.slice(0, 100));

    if (isSupabaseReady()) {
      const allowedDbTypes = ['BONUS', 'DEPOSIT', 'WITHDRAW', 'REFUND', 'GAME_WIN', 'GAME_LOSS'];
      const dbType = allowedDbTypes.includes(newTx.type)
        ? newTx.type
        : newTx.type === 'WIN'
        ? 'GAME_WIN'
        : newTx.type === 'WAGER'
        ? 'GAME_LOSS'
        : newTx.type === 'COMMISSION'
        ? 'BONUS'
        : 'WITHDRAW';
      const dbStatus = (newTx.status === 'CONFIRMED' || newTx.status === 'APPROVED') ? 'COMPLETED' : (newTx.status || 'PENDING');

      supabase.from('transactions').insert({
        id: newTx.id,
        user_id: newTx.userId,
        type: dbType,
        amount: newTx.amount,
        description: newTx.type === dbType ? newTx.description : `[${newTx.type}] ${newTx.description}`,
        status: dbStatus,
        timestamp: newTx.timestamp
      }).then(({ error }) => {
        if (error) console.warn('[Supabase] addTransaction notice:', error.message);
      });
    }

    window.dispatchEvent(new Event('crvper_transactions_updated'));
    return newTx;
  },

  // ── Deposits ────────────────────────────────────────────────────────────────

  _depositScreenshotCache: new Map(),
  _inFlightDepositKeys: new Set(),

  getDeposits(userId = null) {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.DEPOSITS), []);
    const list = (Array.isArray(parsed) ? parsed : [])
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return userId ? list.filter(d => String(d.userId) === String(userId)) : list;
  },

  async getDepositsAsync({ userId = null, includeScreenshots = false, limit = 50 } = {}) {
    if (isSupabaseReady()) {
      try {
        const columns = includeScreenshots
          ? '*'
          : 'id,user_id,user_phone,amount,utr,promoter_code,status,rejection_reason,created_at,approved_at,rejected_at';
        let query = supabase
          .from('deposits')
          .select(columns)
          .order('created_at', { ascending: false })
          .limit(limit);
        if (userId) query = query.eq('user_id', userId);
        const { data, error } = await query;
        if (!error && data) {
          const mapped = data.map((row) => {
            const item = dbDepositToApp(row);
            if (!includeScreenshots) {
              // Lightweight flag so Admin UI knows a proof exists and loads it on demand
              item.hasScreenshot = true;
              const cached = this._depositScreenshotCache?.get(item.id);
              if (cached) item.screenshotUrl = cached;
            } else if (item.screenshotUrl) {
              this._depositScreenshotCache?.set(item.id, item.screenshotUrl);
            }
            return item;
          });
          // Store metadata-only in localStorage so mobile storage stays tiny and instant
          const lightForCache = mapped.map((d) => ({
            ...d,
            screenshotUrl: (d.screenshotUrl && d.screenshotUrl.length > 300) ? undefined : d.screenshotUrl
          }));
          if (!userId) {
            safeStorageSet(STORAGE_KEYS.DEPOSITS, lightForCache);
          } else {
            const others = this.getDeposits().filter(d => String(d.userId) !== String(userId));
            const merged = [...lightForCache, ...others]
              .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
              .slice(0, 150);
            safeStorageSet(STORAGE_KEYS.DEPOSITS, merged);
          }
          return mapped;
        }
      } catch (err) {
        console.warn('[Supabase] getDepositsAsync notice:', err?.message);
      }
    }
    return this.getDeposits(userId);
  },

  async getDepositScreenshotAsync(depositId) {
    if (!depositId) return null;
    if (this._depositScreenshotCache?.has(depositId)) {
      return this._depositScreenshotCache.get(depositId);
    }
    const local = this.getDeposits().find(d => d.id === depositId);
    if (local?.screenshotUrl && local.screenshotUrl.startsWith('data:')) {
      return local.screenshotUrl;
    }
    if (!isSupabaseReady()) return null;
    const { data, error } = await supabase
      .from('deposits')
      .select('screenshot_url')
      .eq('id', depositId)
      .maybeSingle();
    if (error) throw new Error('Could not load payment proof: ' + error.message);
    if (data?.screenshot_url) {
      this._depositScreenshotCache?.set(depositId, data.screenshot_url);
      return data.screenshot_url;
    }
    return null;
  },

  async createDepositRequest({ userId, userPhone, amount, utr, screenshotUrl, promoterCode, requireScreenshot = true }) {
    // 1. Verify authenticated user
    const currentUser = this.getCurrentUser();
    const verifiedUser = isSupabaseReady() ? await ensureUserInSupabase(currentUser) : currentUser;

    const targetUserId = verifiedUser?.id || userId;
    const targetUserPhone = verifiedUser?.phone || userPhone;
    if (!targetUserId) {
      throw new Error('You must be logged in to submit a deposit.');
    }

    // 2. Per-user fair-use quota (max 15 deposit attempts / hour)
    consumeUserQuota(targetUserId, 'deposit_requests', { maxRequests: 15, windowMs: 3600_000 });

    // 3. Load live admin deposit bounds (minDeposit / maxDeposit)
    const settings = isSupabaseReady()
      ? await this.getAdminSettingsAsync().catch(() => this.getAdminSettings())
      : this.getAdminSettings();
    const minDeposit = Number(settings.minDeposit ?? 100);
    const maxDeposit = Number(settings.maxDeposit ?? 100000);

    const cleanAmount = Number(Number(amount).toFixed(2));
    if (!Number.isFinite(cleanAmount) || cleanAmount < minDeposit) {
      throw new Error(`Minimum deposit amount is ₹${minDeposit}.`);
    }
    if (cleanAmount > maxDeposit) {
      throw new Error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString('en-IN')}.`);
    }

    // 3. Strict UTR / UPI Transaction ID validation
    const cleanUtr = sanitizeUtr(utr);
    if (!cleanUtr || cleanUtr === 'N/A' || cleanUtr === 'PENDING' || !/^[A-Z0-9]{8,35}$/.test(cleanUtr)) {
      throw new Error('Please enter a valid UTR / UPI Transaction ID (8 to 35 alphanumeric characters, e.g. 12-digit UTR).');
    }

    // 4. Validate screenshot proof format and presence
    const cleanScreenshot = screenshotUrl ? String(screenshotUrl).trim() : null;
    if (requireScreenshot && !cleanScreenshot) {
      throw new Error('Please upload your payment screenshot before submitting.');
    }
    if (cleanScreenshot) {
      const isAllowedImage =
        /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(cleanScreenshot) ||
        /^https:\/\//i.test(cleanScreenshot);
      if (!isAllowedImage) {
        throw new Error('Invalid payment screenshot format. Please upload a JPG, JPEG, PNG, or WEBP image.');
      }
      if (cleanScreenshot.startsWith('data:') && cleanScreenshot.length > 1500000) {
        throw new Error('Screenshot payload is too large. Please upload a smaller JPG, PNG, or WEBP screenshot.');
      }
    }

    // 5. Prevent duplicate concurrent submissions
    const flightKey = `${targetUserId}:${cleanUtr}`;
    if (this._inFlightDepositKeys.has(flightKey)) {
      throw new Error('Deposit submission is already in progress. Please wait.');
    }
    this._inFlightDepositKeys.add(flightKey);

    try {
      // 6. Prevent duplicate UTR submissions (local cache + live database)
      const localDup = this.getDeposits().find(
        (d) => d.status !== 'REJECTED' && String(d.utr || '').trim().toUpperCase() === cleanUtr
      );
      if (localDup) {
        throw new Error(`This UTR / Transaction ID (${cleanUtr}) has already been submitted. Duplicate UTR submissions are not allowed.`);
      }

      if (isSupabaseReady()) {
        const { data: existingUtr, error: utrErr } = await supabase
          .from('deposits')
          .select('id, status')
          .ilike('utr', cleanUtr)
          .neq('status', 'REJECTED')
          .limit(1);
        if (!utrErr && Array.isArray(existingUtr) && existingUtr.length > 0) {
          throw new Error(`This UTR / Transaction ID (${cleanUtr}) has already been submitted. Duplicate UTR submissions are not allowed.`);
        }
      }

      const newReq = {
        id: 'dep_' + Date.now() + Math.random().toString(36).substring(2, 5),
        userId: targetUserId,
        userPhone: targetUserPhone,
        amount: cleanAmount,
        utr: cleanUtr,
        screenshotUrl: cleanScreenshot,
        hasScreenshot: Boolean(cleanScreenshot),
        promoterCode: promoterCode || null,
        status: 'PENDING',
        createdAt: new Date().toISOString()
      };

      // 7. Save to Supabase first and surface real network/DB errors clearly
      if (isSupabaseReady()) {
        const insertPayload = {
          id: newReq.id,
          user_id: targetUserId,
          user_phone: targetUserPhone,
          amount: newReq.amount,
          utr: newReq.utr,
          screenshot_url: newReq.screenshotUrl,
          promoter_code: newReq.promoterCode,
          status: 'PENDING',
          created_at: newReq.createdAt
        };
        let { error } = await supabase.from('deposits').insert(insertPayload);

        if (error && error.code === '23503') {
          // Re-heal foreign key mismatch once
          const healed = await ensureUserInSupabase(this.getCurrentUser());
          if (healed?.id) {
            newReq.userId = healed.id;
            const retry = await supabase.from('deposits').insert({
              ...insertPayload,
              user_id: healed.id,
              user_phone: healed.phone || targetUserPhone
            });
            error = retry.error;
          }
        }

        if (error) {
          throw new Error(error.message || 'Could not upload payment proof. Please check your connection and try again.');
        }
      }

      if (newReq.screenshotUrl) {
        this._depositScreenshotCache?.set(newReq.id, newReq.screenshotUrl);
      }

      // Update lightweight local cache immediately for instant UI feedback
      const deposits = this.getDeposits();
      const localReq = {
        ...newReq,
        screenshotUrl: (newReq.screenshotUrl && newReq.screenshotUrl.length > 5000)
          ? undefined
          : newReq.screenshotUrl
      };
      safeStorageSet(STORAGE_KEYS.DEPOSITS, [localReq, ...deposits].slice(0, 150));

      // Fire transaction log without blocking UI completion
      this.addTransaction({
        userId: newReq.userId,
        type: 'DEPOSIT',
        amount: cleanAmount,
        description: `UPI Deposit (UTR: ${cleanUtr})`,
        status: 'PENDING'
      }).catch(() => {});

      window.dispatchEvent(new Event('crvper_deposit_submitted'));
      window.dispatchEvent(new Event('crvper_deposits_updated'));
      window.dispatchEvent(new Event('crvper_deposits_changed'));
      broadcastRealtime('deposit_created', { depositId: newReq.id, userId: newReq.userId, amount: newReq.amount });
      return newReq;
    } finally {
      this._inFlightDepositKeys.delete(flightKey);
    }
  },

  async approveDeposit(depositId) {
    const deposits = await this.getDepositsAsync();
    const dep = deposits.find(d => d.id === depositId);
    if (!dep || dep.status !== 'PENDING') return;

    const now = new Date().toISOString();

    // Update Supabase atomically so a deposit can never be approved or commission-credited twice
    if (isSupabaseReady()) {
      const { data: claimed, error } = await supabase
        .from('deposits')
        .update({ status: 'APPROVED', approved_at: now })
        .eq('id', depositId)
        .eq('status', 'PENDING')
        .select('id')
        .maybeSingle();
      if (error) {
        console.error('[Supabase] approveDeposit error:', error.message);
        throw new Error('Failed to approve deposit: ' + error.message);
      }
      if (!claimed) {
        return; // Already processed by another admin session
      }
    }

    // Update local cache
    dep.status = 'APPROVED';
    dep.approvedAt = now;
    safeStorageSet(STORAGE_KEYS.DEPOSITS, deposits);

    // Credit wallet and separated balances (single-row lookup eliminates full-table N+1 fetch)
    let users = this.getUsers();
    let uIdx = users.findIndex(u => u.id === dep.userId);
    if (isSupabaseReady()) {
      try {
        const { data: dbUser } = await supabase.from('users').select('*').eq('id', dep.userId).maybeSingle();
        if (dbUser) {
          const mappedUser = dbUserToApp(dbUser);
          if (uIdx !== -1) users[uIdx] = mappedUser;
          else {
            users.push(mappedUser);
            uIdx = users.length - 1;
          }
        }
      } catch {}
    }

    if (uIdx !== -1) {
      const u = users[uIdx];
      const settings = this.getAdminSettings();

      u.depositBalance = Number(((u.depositBalance || 0) + dep.amount).toFixed(2));
      u.bonusBalance = Number((u.bonusBalance || 0).toFixed(2));
      u.winningsBalance = Number((u.winningsBalance || 0).toFixed(2));
      u.walletBalance = Number((u.depositBalance + u.bonusBalance + u.winningsBalance).toFixed(2));

      const totalDep = Number(((u.totalDeposited || 0) + dep.amount).toFixed(2));
      u.totalDeposited = totalDep;
      u.qualifyingDeposit = Number(((u.qualifyingDeposit || 0) + dep.amount).toFixed(2));

      // Wagering requirement: 50% of total wallet balance after deposit (bonus + deposit + winnings)
      const wageringPct = Number(settings.wageringPercentage ?? 50);
      const totalWalletAfterDeposit = Number(u.walletBalance.toFixed(2));
      const newWageringRequired = Number((totalWalletAfterDeposit * (wageringPct / 100)).toFixed(2));
      // Always set to whichever is higher: existing requirement or new total-wallet-based requirement
      u.wageringRequired = Math.max(Number((u.wageringRequired || 0).toFixed(2)), newWageringRequired);
      u.wageringWagered = Number((u.wageringWagered || 0).toFixed(2));
      u.wageringRemaining = Math.max(0, Number((u.wageringRequired - u.wageringWagered).toFixed(2)));

      const minQualifying = Number(settings.minQualifyingDeposit ?? 100);
      if (totalDep >= minQualifying || dep.amount >= minQualifying) {
        u.hasDeposited = true;
      }
      if (u.walletBalance >= 10000) {
        u.hasHit10k = true;
      }
      this.saveUsers(users);

      // Supabase user update
      if (isSupabaseReady()) {
        await supabase.from('users').update({
          wallet_balance: u.walletBalance,
          has_deposited: u.hasDeposited,
          total_deposited: u.totalDeposited
        }).eq('id', dep.userId);
      }

      const currentUser = this.getCurrentUser();
      if (currentUser && currentUser.id === dep.userId) {
        Object.assign(currentUser, {
          walletBalance: u.walletBalance,
          depositBalance: u.depositBalance,
          bonusBalance: u.bonusBalance,
          winningsBalance: u.winningsBalance,
          totalDeposited: u.totalDeposited,
          qualifyingDeposit: u.qualifyingDeposit,
          wageringRequired: u.wageringRequired,
          wageringWagered: u.wageringWagered,
          wageringRemaining: u.wageringRemaining,
          hasDeposited: u.hasDeposited,
          hasHit10k: Boolean(u.hasHit10k)
        });
        safeStorageSet(STORAGE_KEYS.CURRENT_USER, currentUser);
        window.dispatchEvent(new Event('crvper_user_updated'));
      }
    }

    // Promoter commission (20%) — atomic increment with retry
    const promoCode = dep.promoterCode || (users[uIdx] && users[uIdx].referredBy);
    if (promoCode) {
      const promoters = await this.getPromotersAsync();
      const targetPromo = promoters.find(p => String(p.code || '').toUpperCase() === String(promoCode).toUpperCase());
      if (targetPromo) {
        const commission = Number((Number(dep.amount) * 0.20).toFixed(2));
        const depAmt = Number(Number(dep.amount).toFixed(2));
        let nextComm = Number(((Number(targetPromo.commissionBalance) || 0) + commission).toFixed(2));
        let nextVol = Number(((Number(targetPromo.totalDepositsFromInvited) || 0) + depAmt).toFixed(2));

        if (isSupabaseReady()) {
          for (let attempt = 0; attempt < 5; attempt++) {
            const { data: freshPromo } = await supabase
              .from('promoters')
              .select('id, commission_balance, total_deposits_from_invited')
              .eq('id', targetPromo.id)
              .maybeSingle();
            if (!freshPromo) break;
            const curComm = Number(freshPromo.commission_balance ?? 0);
            const curVol = Number(freshPromo.total_deposits_from_invited ?? 0);
            nextComm = Number((curComm + commission).toFixed(2));
            nextVol = Number((curVol + depAmt).toFixed(2));
            const { data: updatedPromo, error: promoErr } = await supabase
              .from('promoters')
              .update({
                commission_balance: nextComm,
                total_deposits_from_invited: nextVol
              })
              .eq('id', targetPromo.id)
              .eq('commission_balance', curComm)
              .select('id')
              .maybeSingle();
            if (!promoErr && updatedPromo) break;
            await new Promise((r) => setTimeout(r, 40 + Math.random() * 60));
          }
        }

        const pIdx = promoters.findIndex(p => p.id === targetPromo.id);
        if (pIdx !== -1) {
          promoters[pIdx].commissionBalance = nextComm;
          promoters[pIdx].totalDepositsFromInvited = nextVol;
          this.savePromoters(promoters);
        }

        const currentPromo = this.getCurrentPromoter();
        if (currentPromo && currentPromo.id === targetPromo.id) {
          currentPromo.commissionBalance = nextComm;
          currentPromo.totalDepositsFromInvited = nextVol;
          safeStorageSet(STORAGE_KEYS.CURRENT_PROMOTER, currentPromo);
        }
        window.dispatchEvent(new Event('crvper_promoter_updated'));
        broadcastRealtime('promoter_updated', {
          promoterId: targetPromo.id,
          commissionAdded: commission,
          depositId: dep.id
        });
      }
    }

    // Update matching pending transaction to CONFIRMED
    const updated = await this.updateTransactionStatus(
      (tx) => tx.userId === dep.userId && tx.type === 'DEPOSIT' && (tx.status === 'PENDING' || !tx.status),
      'CONFIRMED',
      `Deposit Confirmed (₹${dep.amount})`
    );

    if (!updated) {
      await this.addTransaction({
        userId: dep.userId,
        type: 'DEPOSIT',
        amount: dep.amount,
        description: `Deposit Confirmed (₹${dep.amount})`,
        status: 'CONFIRMED'
      });
    }

    invalidateSingleFlightCache('deposits');
    invalidateSingleFlightCache('users_list');
    this.logAdminSettingChange('Admin', 'DEPOSIT_APPROVED', dep.id, `₹${dep.amount} for ${dep.userPhone || dep.userId}`).catch(() => {});

    broadcastRealtime('deposit_updated', {
      depositId: dep.id,
      userId: dep.userId,
      status: 'APPROVED',
      amount: dep.amount
    });
    window.dispatchEvent(new Event('crvper_deposits_updated'));
    window.dispatchEvent(new Event('crvper_deposits_changed'));
  },

  async rejectDeposit(depositId, reason = 'Verification Failed') {
    const cleanReason = sanitizeText(reason || 'Verification Failed', 200);
    const deposits = await this.getDepositsAsync();
    const dep = deposits.find(d => d.id === depositId);
    if (!dep || dep.status !== 'PENDING') return;

    const now = new Date().toISOString();

    if (isSupabaseReady()) {
      await supabase.from('deposits').update({
        status: 'REJECTED',
        rejection_reason: cleanReason,
        rejected_at: now
      }).eq('id', depositId);
    }

    dep.status = 'REJECTED';
    dep.rejectionReason = cleanReason;
    dep.rejectedAt = now;
    safeStorageSet(STORAGE_KEYS.DEPOSITS, deposits);
    invalidateSingleFlightCache('deposits');
    this.logAdminSettingChange('Admin', 'DEPOSIT_REJECTED', dep.id, cleanReason).catch(() => {});

    // Update matching pending transaction to REJECTED
    const updatedReject = await this.updateTransactionStatus(
      (tx) => tx.userId === dep.userId && tx.type === 'DEPOSIT' && (tx.status === 'PENDING' || !tx.status),
      'REJECTED',
      `Deposit Rejected (${cleanReason})`
    );

    if (!updatedReject) {
      await this.addTransaction({
        userId: dep.userId,
        type: 'DEPOSIT',
        amount: dep.amount,
        description: `Deposit Rejected: ${cleanReason}`,
        status: 'REJECTED'
      });
    }

    broadcastRealtime('deposit_updated', {
      depositId: dep.id,
      userId: dep.userId,
      status: 'REJECTED',
      reason
    });
    window.dispatchEvent(new Event('crvper_deposits_updated'));
    window.dispatchEvent(new Event('crvper_deposits_changed'));
  },

  // ── Withdrawals ─────────────────────────────────────────────────────────────

  _withdrawalQrCache: new Map(),

  getWithdrawals(userId = null) {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.WITHDRAWALS), []);
    const list = (Array.isArray(parsed) ? parsed : [])
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return userId ? list.filter(w => String(w.userId) === String(userId)) : list;
  },

  async getWithdrawalsAsync({ userId = null, includeQr = false, limit = 150 } = {}) {
    if (isSupabaseReady()) {
      try {
        const columns = includeQr
          ? '*'
          : 'id,user_id,user_phone,amount,upi_id,status,rejection_reason,created_at,completed_at,rejected_at';
        let query = supabase
          .from('withdrawals')
          .select(columns)
          .order('created_at', { ascending: false })
          .limit(limit);
        if (userId) query = query.eq('user_id', userId);
        const { data, error } = await query;
        if (!error && data) {
          const mapped = data.map((row) => {
            const item = dbWithdrawalToApp(row);
            if (!includeQr) {
              item.hasQr = String(item.upiId || '').toLowerCase().includes('qr');
              const cached = this._withdrawalQrCache?.get(item.id);
              if (cached) item.qrUrl = cached;
            } else if (item.qrUrl) {
              this._withdrawalQrCache?.set(item.id, item.qrUrl);
            }
            return item;
          });
          const lightForCache = mapped.map((w) => ({
            ...w,
            qrUrl: (w.qrUrl && w.qrUrl.length > 300) ? undefined : w.qrUrl
          }));
          if (!userId) {
            safeStorageSet(STORAGE_KEYS.WITHDRAWALS, lightForCache);
          } else {
            const others = this.getWithdrawals().filter(w => String(w.userId) !== String(userId));
            const merged = [...lightForCache, ...others]
              .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
              .slice(0, 150);
            safeStorageSet(STORAGE_KEYS.WITHDRAWALS, merged);
          }
          return mapped;
        }
      } catch (err) {
        console.warn('[Supabase] getWithdrawalsAsync notice:', err?.message);
      }
    }
    return this.getWithdrawals(userId);
  },

  async getWithdrawalQrAsync(withdrawalId) {
    if (!withdrawalId) return null;
    if (this._withdrawalQrCache?.has(withdrawalId)) {
      return this._withdrawalQrCache.get(withdrawalId);
    }
    const local = this.getWithdrawals().find(w => w.id === withdrawalId);
    if (local?.qrUrl && local.qrUrl.startsWith('data:')) {
      return local.qrUrl;
    }
    if (!isSupabaseReady()) return null;
    const { data, error } = await supabase
      .from('withdrawals')
      .select('qr_url')
      .eq('id', withdrawalId)
      .maybeSingle();
    if (error) throw new Error('Could not load withdrawal QR: ' + error.message);
    if (data?.qr_url) {
      this._withdrawalQrCache?.set(withdrawalId, data.qr_url);
      return data.qr_url;
    }
    return null;
  },

  async createWithdrawalRequest({ userId, userPhone, amount, upiId, qrUrl }) {
    const user = this.getCurrentUser()?.id === userId ? this.getCurrentUser() : this.getUsers().find(u => u.id === userId);
    if (!user) throw new Error('You must be logged in.');

    consumeUserQuota(userId, 'withdrawal_requests', { maxRequests: 10, windowMs: 3600_000 });

    const eligibility = this.getWithdrawalEligibility(userId);

    // 1. Minimum deposit requirement validation — HARD BLOCK: no deposit = no withdrawal
    if (!eligibility.hasDeposited) {
      throw new Error(eligibility.depositMessage || 'You must make a minimum deposit of ₹100 before you can withdraw. Bonus winnings cannot be withdrawn without a real deposit.');
    }

    // 2. Promotional Wagering requirement validation — user must wager 50% of wallet
    if (!eligibility.hasMetWagering) {
      throw new Error(eligibility.wageringMessage || `You need to wager ₹${eligibility.wageringRemaining.toFixed(2)} more (50% of your wallet balance) before withdrawing.`);
    }

    // 3. Platform Limit: Max 3 withdrawal requests per user
    if (eligibility.withdrawalCount >= eligibility.maxWithdrawalRequests) {
      throw new Error(`You have reached the maximum limit of ${eligibility.maxWithdrawalRequests} withdrawal requests.`);
    }

    // 4. Platform Limit: Max ₹1,000 combined total withdrawal limit
    if (eligibility.remainingCombinedWithdrawal <= 0) {
      throw new Error(`You have reached the maximum combined withdrawal limit of ₹${eligibility.maxCombinedWithdrawal.toLocaleString()}.`);
    }

    const settings = this.getAdminSettings();
    const minWth = Number(settings.minWithdraw ?? 100);
    const numAmount = Number(amount);

    const effectiveMin = Math.min(minWth, eligibility.remainingCombinedWithdrawal);
    if (numAmount < effectiveMin) {
      throw new Error(`Minimum withdrawal amount is ₹${effectiveMin}.`);
    }

    if (numAmount > eligibility.remainingCombinedWithdrawal) {
      throw new Error(`Amount exceeds your remaining withdrawal limit. You have ₹${eligibility.remainingCombinedWithdrawal.toFixed(2)} remaining out of your ₹${eligibility.maxCombinedWithdrawal.toLocaleString()} combined total limit across ${eligibility.maxWithdrawalRequests} requests.`);
    }

    if (numAmount > eligibility.rawWithdrawableBalance) {
      throw new Error(`Amount cannot exceed your withdrawable balance (₹${eligibility.rawWithdrawableBalance.toFixed(2)}). Promotional bonus cannot be withdrawn directly.`);
    }

    if (numAmount > (user.walletBalance || 0)) {
      throw new Error('Insufficient wallet balance!');
    }

    await this.updateWalletBalance(userId, -numAmount, 'Withdrawal Hold');

    const newReq = {
      id: 'wth_' + Date.now(),
      userId,
      userPhone,
      amount: numAmount,
      upiId: upiId || 'QR Uploaded',
      qrUrl: qrUrl || null,
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };

    if (isSupabaseReady()) {
      await ensureUserInSupabase(user);
      const { error } = await supabase.from('withdrawals').insert({
        id: newReq.id,
        user_id: newReq.userId,
        user_phone: newReq.userPhone,
        amount: newReq.amount,
        upi_id: newReq.upiId,
        qr_url: newReq.qrUrl,
        status: 'PENDING',
        created_at: newReq.createdAt
      });
      if (error) {
        // Restore wallet balance if DB insert fails so money is never lost
        try { await this.updateWalletBalance(userId, +numAmount, 'Withdrawal Rollback Refund'); } catch {}
        throw new Error(error.message || 'Could not submit withdrawal request. Your balance has been restored.');
      }
    }

    if (newReq.qrUrl) {
      this._withdrawalQrCache?.set(newReq.id, newReq.qrUrl);
    }

    const withdrawals = this.getWithdrawals();
    const localWth = {
      ...newReq,
      hasQr: Boolean(newReq.qrUrl),
      qrUrl: (newReq.qrUrl && newReq.qrUrl.length > 5000) ? undefined : newReq.qrUrl
    };
    safeStorageSet(STORAGE_KEYS.WITHDRAWALS, [localWth, ...withdrawals].slice(0, 150));

    // Record limit hit timestamp if this request reached the limit (3 requests or ₹1,000 combined)
    const cycleResetTime = user.withdrawalCycleResetAt ? new Date(user.withdrawalCycleResetAt).getTime() : 0;
    const postWithdrawals = withdrawals.filter(w => 
      w.userId === userId && 
      w.status !== 'REJECTED' && 
      (new Date(w.createdAt).getTime() > cycleResetTime)
    );
    const postCount = postWithdrawals.length;
    const postTotal = postWithdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0);
    if (postCount >= eligibility.maxWithdrawalRequests || postTotal >= eligibility.maxCombinedWithdrawal) {
      if (!user.withdrawalLimitHitAt) {
        this.updateUser(userId, { withdrawalLimitHitAt: newReq.createdAt });
      }
    }

    await this.addTransaction({
      userId,
      type: 'WITHDRAW',
      amount: Number(amount),
      description: `Withdrawal Request to ${upiId || 'UPI QR'}`,
      status: 'PENDING'
    });

    window.dispatchEvent(new Event('crvper_withdrawals_updated'));
    window.dispatchEvent(new Event('crvper_withdrawals_changed'));
    broadcastRealtime('withdrawal_created', { withdrawalId: newReq.id, userId, amount: newReq.amount });
    return newReq;
  },

  async approveWithdrawal(withdrawalId) {
    const withdrawals = await this.getWithdrawalsAsync();
    const wth = withdrawals.find(w => w.id === withdrawalId);
    if (!wth || wth.status !== 'PENDING') return;

    const now = new Date().toISOString();

    if (isSupabaseReady()) {
      await supabase.from('withdrawals').update({
        status: 'COMPLETED',
        completed_at: now
      }).eq('id', withdrawalId);
    }

    wth.status = 'COMPLETED';
    wth.completedAt = now;
    safeStorageSet(STORAGE_KEYS.WITHDRAWALS, withdrawals);

    const users = await this.getUsersAsync();
    let idx = users.findIndex(u => u.id === wth.userId);
    if (idx === -1 && isSupabaseReady()) {
      try {
        const { data: dbUser } = await supabase.from('users').select('*').eq('id', wth.userId).maybeSingle();
        if (dbUser) {
          users.push(dbUserToApp(dbUser));
          idx = users.length - 1;
        }
      } catch {}
    }
    if (idx !== -1) {
      users[idx].totalWithdrawn = (users[idx].totalWithdrawn || 0) + wth.amount;
      this.saveUsers(users);
      if (isSupabaseReady()) {
        await supabase.from('users').update({
          total_withdrawn: users[idx].totalWithdrawn
        }).eq('id', wth.userId);
      }
    }

    // Update matching pending transaction to CONFIRMED
    const updated = await this.updateTransactionStatus(
      (tx) => tx.userId === wth.userId && tx.type === 'WITHDRAW' && (tx.status === 'PENDING' || !tx.status),
      'CONFIRMED',
      `Withdrawal Confirmed (₹${wth.amount})`
    );

    if (!updated) {
      await this.addTransaction({
        userId: wth.userId,
        type: 'WITHDRAW',
        amount: wth.amount,
        description: `Withdrawal Confirmed (₹${wth.amount})`,
        status: 'CONFIRMED'
      });
    }

    this.logAdminSettingChange('Admin', 'WITHDRAWAL_COMPLETED', withdrawalId, `₹${wth.amount}`).catch(() => {});

    broadcastRealtime('withdrawal_updated', {
      withdrawalId,
      userId: wth.userId,
      status: 'COMPLETED'
    });
    window.dispatchEvent(new Event('crvper_withdrawals_updated'));
    window.dispatchEvent(new Event('crvper_withdrawals_changed'));
  },

  async rejectWithdrawal(withdrawalId, reason = 'Bank details invalid') {
    const cleanReason = sanitizeText(reason || 'Bank details invalid', 200);
    const withdrawals = await this.getWithdrawalsAsync();
    const wth = withdrawals.find(w => w.id === withdrawalId);
    if (!wth || wth.status !== 'PENDING') return;

    const now = new Date().toISOString();

    if (isSupabaseReady()) {
      await supabase.from('withdrawals').update({
        status: 'REJECTED',
        rejection_reason: cleanReason,
        rejected_at: now
      }).eq('id', withdrawalId);
    }

    wth.status = 'REJECTED';
    wth.rejectionReason = cleanReason;
    wth.rejectedAt = now;
    safeStorageSet(STORAGE_KEYS.WITHDRAWALS, withdrawals);
    this.logAdminSettingChange('Admin', 'WITHDRAWAL_REJECTED', withdrawalId, cleanReason).catch(() => {});

    // Update pending withdrawal transaction to REJECTED
    const updatedReject = await this.updateTransactionStatus(
      (tx) => tx.userId === wth.userId && tx.type === 'WITHDRAW' && (tx.status === 'PENDING' || !tx.status),
      'REJECTED',
      `Withdrawal Rejected (${cleanReason})`
    );

    if (!updatedReject) {
      await this.addTransaction({
        userId: wth.userId,
        type: 'WITHDRAW',
        amount: wth.amount,
        description: `Withdrawal Rejected (${cleanReason})`,
        status: 'REJECTED'
      });
    }

    // Refund
    await this.updateWalletBalance(wth.userId, wth.amount, 'Withdrawal Refund');

    await this.addTransaction({
      userId: wth.userId,
      type: 'REFUND',
      amount: wth.amount,
      description: `Withdrawal Refunded (${cleanReason})`,
      status: 'CONFIRMED'
    });

    broadcastRealtime('withdrawal_updated', {
      withdrawalId,
      userId: wth.userId,
      status: 'REJECTED',
      reason
    });
    window.dispatchEvent(new Event('crvper_withdrawals_updated'));
    window.dispatchEvent(new Event('crvper_withdrawals_changed'));
  },

  // ── Promoters ───────────────────────────────────────────────────────────────

  getPromoters() {
    const data = safeStorageGet(STORAGE_KEYS.PROMOTERS);
    if (!data) {
      return [];
    }
    const parsed = safeJsonParse(data, []);
    return Array.isArray(parsed) ? parsed : [];
  },

  async getPromotersAsync() {
    if (isSupabaseReady()) {
      const { data, error } = await supabase
        .from('promoters')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        const mapped = data.map(dbPromoterToApp);
        safeStorageSet(STORAGE_KEYS.PROMOTERS, mapped);
        return mapped;
      }
    }
    return this.getPromoters();
  },

  savePromoters(promoters) {
    safeStorageSet(STORAGE_KEYS.PROMOTERS, promoters);
  },

  getCurrentPromoter() {
    return safeJsonParse(safeStorageGet(STORAGE_KEYS.CURRENT_PROMOTER), null);
  },

  setCurrentPromoter(promoter) {
    if (promoter) {
      safeStorageSet(STORAGE_KEYS.CURRENT_PROMOTER, promoter);
      const promoters = this.getPromoters();
      const idx = promoters.findIndex(p => p.id === promoter.id);
      if (idx !== -1) promoters[idx] = promoter;
      else promoters.push(promoter);
      this.savePromoters(promoters);
    } else {
      try { localStorage.removeItem(STORAGE_KEYS.CURRENT_PROMOTER); } catch {}
      inMemoryStore.delete(STORAGE_KEYS.CURRENT_PROMOTER);
    }
    window.dispatchEvent(new Event('crvper_promoter_updated'));
  },

  async refreshCurrentPromoterFromSupabase() {
    const current = this.getCurrentPromoter();
    if (!current || !isSupabaseReady()) return current;
    try {
      const { data, error } = await supabase
        .from('promoters')
        .select('*')
        .eq('id', current.id)
        .maybeSingle();
      if (!error && data) {
        const fresh = dbPromoterToApp(data);
        this.setCurrentPromoter(fresh);
        return fresh;
      }
    } catch (e) {
      console.warn('[Storage] refreshCurrentPromoterFromSupabase error:', e?.message);
    }
    return current;
  },

  async registerPromoter({ phone, socialUsername, password }) {
    const cleanPhone = String(phone || '').replace(/\D/g, '').trim();
    const promoters = await this.getPromotersAsync();
    if (promoters.find(p => String(p.phone || '').replace(/\D/g, '').trim() === cleanPhone)) {
      throw new Error('A promoter with this phone number already exists!');
    }

    const cleanHandle = socialUsername.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().substring(0, 5) || 'CRV';
    const uniqueCode = `${cleanHandle}${Math.floor(100 + Math.random() * 900)}`;

    const newPromoter = {
      id: 'prm_' + Date.now(),
      phone: cleanPhone || phone,
      socialUsername,
      password,
      code: uniqueCode,
      totalInvited: 0,
      totalDepositsFromInvited: 0,
      commissionBalance: 0,
      createdAt: new Date().toISOString()
    };

    if (isSupabaseReady()) {
      const { error } = await withSupabaseRetry(() =>
        supabase.from('promoters').insert({
          id: newPromoter.id,
          phone: newPromoter.phone,
          social_username: newPromoter.socialUsername,
          password: newPromoter.password,
          code: newPromoter.code,
          total_invited: 0,
          total_deposits_from_invited: 0,
          commission_balance: 0,
          created_at: newPromoter.createdAt
        })
      );
      if (error) console.error('[Supabase] registerPromoter error:', error.message);
    }

    promoters.push(newPromoter);
    this.savePromoters(promoters);
    this.setCurrentPromoter(newPromoter);
    broadcastRealtime('promoter_updated', { promoterId: newPromoter.id });
    return newPromoter;
  },

  async loginPromoter(phone, password) {
    const cleanPhone = String(phone || '').replace(/\D/g, '').trim() || phone;
    const rateKey = `login_promoter:${cleanPhone || 'unknown'}`;
    assertRateLimitAllowed(rateKey, { maxAttempts: 6, windowMs: 120_000, lockMs: 120_000 });

    if (isSupabaseReady()) {
      const { data, error } = await withSupabaseRetry(() =>
        supabase
          .from('promoters')
          .select('*')
          .eq('phone', cleanPhone)
          .eq('password', password)
          .maybeSingle()
      );
      if (!error && data) {
        clearRateLimit(rateKey);
        const p = dbPromoterToApp(data);
        const promoters = this.getPromoters();
        const idx = promoters.findIndex(pr => pr.id === p.id);
        if (idx !== -1) promoters[idx] = p; else promoters.push(p);
        this.savePromoters(promoters);
        this.setCurrentPromoter(p);
        return p;
      }
    }
    const promoters = this.getPromoters();
    const p = promoters.find(item => (String(item.phone).replace(/\D/g, '').trim() === cleanPhone || item.phone === phone) && item.password === password);
    if (!p) {
      recordRateLimitAttempt(rateKey, { maxAttempts: 6, windowMs: 120_000, lockMs: 120_000 });
      throw new Error(GENERIC_AUTH_ERROR);
    }
    clearRateLimit(rateKey);
    this.setCurrentPromoter(p);
    return p;
  },

  // ── Promoter Commission Payouts ────────────────────────────────────────────

  // Internal helper: atomic optimistic-locked balance adjustment on `promoters`
  async _adjustPromoterBalanceAtomic(promoterId, deltaAmount, { requireSufficient = false, addPaidTotal = 0 } = {}) {
    const delta = Number(Number(deltaAmount || 0).toFixed(2));
    if (!Number.isFinite(delta)) throw new Error('Invalid balance adjustment amount.');

    if (isSupabaseReady()) {
      let lastErr = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data: row, error: readErr } = await supabase
          .from('promoters')
          .select('*')
          .eq('id', promoterId)
          .maybeSingle();

        if (readErr) {
          lastErr = readErr;
          await new Promise((r) => setTimeout(r, 50 + Math.random() * 80));
          continue;
        }
        if (!row) {
          throw new Error('Promoter account not found in database.');
        }

        const currentBal = Number(Number(row.commission_balance ?? 0).toFixed(2));
        if (requireSufficient && delta < 0 && currentBal < Math.abs(delta)) {
          throw new Error(
            `Requested amount (₹${Math.abs(delta).toFixed(2)}) exceeds available commission wallet (₹${currentBal.toFixed(2)}).`
          );
        }

        const nextBal = Number(Math.max(0, currentBal + delta).toFixed(2));
        const updatePayload = { commission_balance: nextBal };
        if (addPaidTotal > 0 && row.total_paid_commission !== undefined) {
          updatePayload.total_paid_commission = Number((Number(row.total_paid_commission || 0) + addPaidTotal).toFixed(2));
        }

        const { data: updated, error: updErr } = await supabase
          .from('promoters')
          .update(updatePayload)
          .eq('id', promoterId)
          .eq('commission_balance', row.commission_balance)
          .select('*')
          .maybeSingle();

        if (updErr) {
          lastErr = updErr;
          await new Promise((r) => setTimeout(r, 50 + Math.random() * 80));
          continue;
        }

        if (updated) {
          const freshApp = dbPromoterToApp(updated);
          const list = this.getPromoters();
          const idx = list.findIndex(p => p.id === freshApp.id);
          if (idx !== -1) list[idx] = freshApp; else list.push(freshApp);
          this.savePromoters(list);
          const cur = this.getCurrentPromoter();
          if (cur && cur.id === freshApp.id) {
            safeStorageSet(STORAGE_KEYS.CURRENT_PROMOTER, freshApp);
          }
          return freshApp;
        }

        // Concurrent modification detected — retry with fresh row
        await new Promise((r) => setTimeout(r, 50 + Math.random() * 80));
      }
      throw new Error('Could not safely update promoter commission balance due to concurrent activity. Please retry.' + (lastErr ? ` (${lastErr.message})` : ''));
    }

    // Local-only fallback when Supabase is not configured
    const list = this.getPromoters();
    const idx = list.findIndex(p => p.id === promoterId);
    if (idx === -1) throw new Error('Promoter account not found.');
    const curBal = Number((Number(list[idx].commissionBalance) || 0).toFixed(2));
    if (requireSufficient && delta < 0 && curBal < Math.abs(delta)) {
      throw new Error(`Requested amount (₹${Math.abs(delta).toFixed(2)}) exceeds available commission wallet (₹${curBal.toFixed(2)}).`);
    }
    const nextBal = Number(Math.max(0, curBal + delta).toFixed(2));
    list[idx] = { ...list[idx], commissionBalance: nextBal };
    this.savePromoters(list);
    const cur = this.getCurrentPromoter();
    if (cur && cur.id === promoterId) {
      safeStorageSet(STORAGE_KEYS.CURRENT_PROMOTER, list[idx]);
    }
    return list[idx];
  },

  // Internal helper: optimistic-locked read-merge-write for admin_settings envelope fallback
  async _mutateEnvelopePayouts(mutatorFn, maxRetries = 6) {
    if (!isSupabaseReady()) {
      const current = this.getPromoterPayouts();
      const outcome = mutatorFn(current);
      if (outcome.abort) return outcome;
      const normalized = outcome.nextPayouts
        .map(normalizePromoterPayout)
        .filter(Boolean)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      safeStorageSet(STORAGE_KEYS.PROMOTER_PAYOUTS, normalized);
      return { ...outcome, nextPayouts: normalized };
    }

    let lastErr = null;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const { data: existing, error: readErr } = await supabase
        .from('admin_settings')
        .select('*')
        .eq('id', 1)
        .single();

      if (readErr || !existing) {
        lastErr = readErr;
        await new Promise((r) => setTimeout(r, 60 + Math.random() * 100));
        continue;
      }

      const envelope = this._parseQrEnvelope(existing.qr_image_url);
      const currentPayouts = (envelope.promoterPayouts || [])
        .map(normalizePromoterPayout)
        .filter(Boolean)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

      const outcome = mutatorFn(currentPayouts);
      if (outcome.abort) return outcome;

      const normalizedNext = outcome.nextPayouts
        .map(normalizePromoterPayout)
        .filter(Boolean)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

      const nextEnvelope = this._buildQrEnvelope(
        envelope.qrImageUrl,
        envelope.soundModes,
        envelope.soundData,
        envelope.promotions,
        envelope.auditLogs,
        normalizedNext
      );

      let updateQuery = supabase
        .from('admin_settings')
        .update({
          qr_image_url: nextEnvelope,
          updated_at: new Date().toISOString()
        })
        .eq('id', 1);

      if (existing.updated_at) {
        updateQuery = updateQuery.eq('updated_at', existing.updated_at);
      }

      const { data: written, error: writeErr } = await updateQuery
        .select('id, updated_at')
        .maybeSingle();

      if (writeErr) {
        lastErr = writeErr;
        await new Promise((r) => setTimeout(r, 60 + Math.random() * 100));
        continue;
      }

      if (written) {
        safeStorageSet(STORAGE_KEYS.PROMOTER_PAYOUTS, normalizedNext);
        // Also update lightweight admin settings cache without touching soundData
        const cachedSettings = this.getAdminSettings();
        safeStorageSet(STORAGE_KEYS.ADMIN_SETTINGS, { ...cachedSettings, promoterPayouts: normalizedNext });
        return { ...outcome, nextPayouts: normalizedNext };
      }

      // Another device updated admin_settings concurrently — retry with fresh row
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 120));
    }
    throw new Error('Failed to save withdrawal record to database due to high concurrency. Please try again.' + (lastErr ? ` (${lastErr.message})` : ''));
  },

  _syncSinglePayoutToCache(payout) {
    if (!payout?.id) return;
    const list = this.getPromoterPayouts();
    const idx = list.findIndex(p => p.id === payout.id);
    if (idx !== -1) list[idx] = payout;
    else list.unshift(payout);
    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    safeStorageSet(STORAGE_KEYS.PROMOTER_PAYOUTS, list);
  },

  getPromoterPayoutStorageMode() {
    if (!isSupabaseReady()) return 'local';
    if (_promoterTableState.available === true) return 'table';
    if (_promoterTableState.available === false) return 'settings_envelope';
    return 'unknown';
  },

  getPromoterPayouts(promoterId = null) {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.PROMOTER_PAYOUTS), []);
    const list = (Array.isArray(parsed) ? parsed : [])
      .map(normalizePromoterPayout)
      .filter(Boolean)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    if (promoterId) return list.filter(p => String(p.promoterId) === String(promoterId));
    return list;
  },

  async getPromoterPayoutsAsync(promoterId = null) {
    if (isSupabaseReady()) {
      const useTable = await hasPromoterWithdrawalsTable();
      if (useTable) {
        try {
          let query = supabase
            .from('promoter_withdrawals')
            .select('*')
            .order('created_at', { ascending: false });
          if (promoterId) {
            query = query.eq('promoter_id', promoterId);
          }
          const { data, error } = await query;
          if (!error && Array.isArray(data)) {
            const mapped = data.map(normalizePromoterPayout).filter(Boolean);
            if (!promoterId) {
              safeStorageSet(STORAGE_KEYS.PROMOTER_PAYOUTS, mapped);
            } else {
              // Merge promoter's fresh rows into local cache without dropping other cached records
              const other = this.getPromoterPayouts().filter(p => String(p.promoterId) !== String(promoterId));
              const merged = [...mapped, ...other].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
              safeStorageSet(STORAGE_KEYS.PROMOTER_PAYOUTS, merged);
            }
            return mapped;
          }
          if (isMissingRelationError(error)) {
            _promoterTableState = { available: false, checkedAt: Date.now() };
          } else if (error) {
            console.warn('[Supabase] getPromoterPayoutsAsync table error:', error.message);
            return this.getPromoterPayouts(promoterId);
          }
        } catch (err) {
          console.warn('[Supabase] getPromoterPayoutsAsync exception:', err?.message);
          return this.getPromoterPayouts(promoterId);
        }
      }

      // Zero-downtime fallback: read from admin_settings envelope
      try {
        const { data, error } = await supabase
          .from('admin_settings')
          .select('qr_image_url')
          .eq('id', 1)
          .single();
        if (!error && data) {
          const envelope = this._parseQrEnvelope(data.qr_image_url);
          const mapped = (envelope.promoterPayouts || [])
            .map(normalizePromoterPayout)
            .filter(Boolean)
            .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          safeStorageSet(STORAGE_KEYS.PROMOTER_PAYOUTS, mapped);
          return promoterId
            ? mapped.filter(p => String(p.promoterId) === String(promoterId))
            : mapped;
        }
      } catch (err) {
        console.warn('[Supabase] getPromoterPayoutsAsync envelope error:', err?.message);
      }
    }
    return this.getPromoterPayouts(promoterId);
  },

  async createPromoterPayoutRequest({ promoterId, amount, paymentDetails, upiId, requestKey = null }) {
    if (!promoterId) throw new Error('Promoter session expired. Please sign in again.');
    const cleanDetails = String(paymentDetails ?? upiId ?? '').trim();
    if (!cleanDetails) throw new Error('Please enter your UPI ID or Bank account details.');
    if (cleanDetails.length < 4) throw new Error('Please enter valid UPI ID or Bank payment details.');

    const reqAmount = Number(Number(amount).toFixed(2));
    if (!Number.isFinite(reqAmount) || reqAmount < 100) {
      throw new Error('Minimum promoter commission withdrawal is ₹100.');
    }

    const idempotencyKey = requestKey || `req_${promoterId}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    return withPayoutLock(`create_${promoterId}`, async () => {
      const withdrawalId = generatePromoterWithdrawalId();
      const nowIso = new Date().toISOString();
      const useTable = await hasPromoterWithdrawalsTable();

      // ── Path A: Dedicated `promoter_withdrawals` table + optional atomic RPC ──
      if (useTable && isSupabaseReady()) {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('request_promoter_withdrawal', {
          p_id: withdrawalId,
          p_promoter_id: promoterId,
          p_amount: reqAmount,
          p_payment_details: cleanDetails,
          p_request_key: idempotencyKey
        });

        if (!rpcErr && rpcData?.payout) {
          const payout = normalizePromoterPayout(rpcData.payout);
          this._syncSinglePayoutToCache(payout);
          await this.refreshCurrentPromoterFromSupabase();
          await this.getPromotersAsync();
          window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
          window.dispatchEvent(new Event('crvper_promoter_updated'));
          if (!rpcData.duplicate) {
            broadcastRealtime('promoter_payout_updated', { promoterId, payoutId: payout.id, status: payout.status });
            broadcastRealtime('promoter_updated', { promoterId, payoutId: payout.id, status: payout.status });
          }
          return payout;
        }

        if (rpcErr && !isMissingRpcError(rpcErr)) {
          throw new Error(rpcErr.message || 'Failed to create withdrawal request.');
        }

        // Table exists but RPC not yet installed: safe direct insert with rollback
        const promoters = await this.getPromotersAsync();
        const prom = promoters.find(p => p.id === promoterId);
        if (!prom) throw new Error('Promoter account not found.');

        // Idempotency & 60s duplicate submission guard
        const existingRows = await this.getPromoterPayoutsAsync(promoterId);
        const byKey = existingRows.find(p => p.requestKey && p.requestKey === idempotencyKey);
        if (byKey) return byKey;

        const dupActive = existingRows.find(p =>
          (p.status === 'PENDING' || p.status === 'PROCESSING') &&
          Number(p.amount) === reqAmount &&
          String(p.paymentDetails).toLowerCase() === cleanDetails.toLowerCase() &&
          (Date.now() - new Date(p.createdAt).getTime()) < 60000
        );
        if (dupActive) {
          throw new Error(`A matching withdrawal request (${dupActive.id}) is already pending review. Please wait before submitting again.`);
        }

        // Step 1: Atomic balance deduction
        await this._adjustPromoterBalanceAtomic(promoterId, -reqAmount, { requireSufficient: true });

        const newPayout = normalizePromoterPayout({
          id: withdrawalId,
          promoterId: prom.id,
          promoterName: prom.socialUsername || prom.phone || prom.code,
          promoterPhone: prom.phone,
          promoterCode: prom.code,
          amount: reqAmount,
          paymentDetails: cleanDetails,
          status: PROMOTER_PAYOUT_STATUS.PENDING,
          adminRemarks: '',
          statusHistory: [{
            status: PROMOTER_PAYOUT_STATUS.PENDING,
            from: null,
            at: nowIso,
            by: prom.socialUsername || prom.phone || prom.id,
            remarks: 'Withdrawal request submitted and moved to pending review.'
          }],
          requestKey: idempotencyKey,
          createdAt: nowIso,
          updatedAt: nowIso
        });

        // Step 2: Persist withdrawal row — rollback balance if insert fails!
        const { data: inserted, error: insertErr } = await supabase
          .from('promoter_withdrawals')
          .insert(payoutToDbRow(newPayout))
          .select('*')
          .single();

        if (insertErr) {
          try {
            await this._adjustPromoterBalanceAtomic(promoterId, +reqAmount);
          } catch (rollbackErr) {
            console.error('[CRITICAL] Rollback after failed withdrawal insert failed:', rollbackErr);
          }
          throw new Error('Withdrawal could not be saved. Your commission balance has been restored. (' + insertErr.message + ')');
        }

        const saved = normalizePromoterPayout(inserted);
        this._syncSinglePayoutToCache(saved);
        window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
        window.dispatchEvent(new Event('crvper_promoter_updated'));
        broadcastRealtime('promoter_payout_updated', { promoterId, payoutId: saved.id, status: saved.status });
        broadcastRealtime('promoter_updated', { promoterId, payoutId: saved.id, status: saved.status });
        return saved;
      }

      // ── Path B: Zero-downtime fallback using `admin_settings` envelope with CAS + rollback ──
      const promoters = await this.getPromotersAsync();
      const prom = promoters.find(p => p.id === promoterId);
      if (!prom) throw new Error('Promoter account not found.');

      // Pre-check idempotency and duplicate submission before deducting balance
      const existingBefore = await this.getPromoterPayoutsAsync(promoterId);
      const existingByKey = existingBefore.find(p => p.requestKey && p.requestKey === idempotencyKey);
      if (existingByKey) return existingByKey;

      const dupActive = existingBefore.find(p =>
        (p.status === 'PENDING' || p.status === 'PROCESSING') &&
        Number(p.amount) === reqAmount &&
        String(p.paymentDetails).toLowerCase() === cleanDetails.toLowerCase() &&
        (Date.now() - new Date(p.createdAt).getTime()) < 60000
      );
      if (dupActive) {
        throw new Error(`A matching withdrawal request (${dupActive.id}) is already pending review. Please wait before submitting again.`);
      }

      // Step 1: Atomically deduct from promoter's available commission balance
      const updatedProm = await this._adjustPromoterBalanceAtomic(promoterId, -reqAmount, { requireSufficient: true });

      const newPayout = normalizePromoterPayout({
        id: withdrawalId,
        promoterId: updatedProm.id,
        promoterName: updatedProm.socialUsername || updatedProm.phone || updatedProm.code,
        promoterPhone: updatedProm.phone,
        promoterCode: updatedProm.code,
        amount: reqAmount,
        paymentDetails: cleanDetails,
        status: PROMOTER_PAYOUT_STATUS.PENDING,
        adminRemarks: '',
        statusHistory: [{
          status: PROMOTER_PAYOUT_STATUS.PENDING,
          from: null,
          at: nowIso,
          by: updatedProm.socialUsername || updatedProm.phone || updatedProm.id,
          remarks: 'Withdrawal request submitted and moved to pending review.'
        }],
        requestKey: idempotencyKey,
        createdAt: nowIso,
        updatedAt: nowIso
      });

      // Step 2: Persist payout record atomically — ALWAYS rollback balance on ANY failure!
      try {
        const outcome = await this._mutateEnvelopePayouts((current) => {
          const foundByKey = current.find(p => p.requestKey && p.requestKey === idempotencyKey);
          if (foundByKey) {
            return { abort: true, result: foundByKey, duplicate: true };
          }
          const dup = current.find(p =>
            String(p.promoterId) === String(promoterId) &&
            (p.status === 'PENDING' || p.status === 'PROCESSING') &&
            Number(p.amount) === reqAmount &&
            String(p.paymentDetails).toLowerCase() === cleanDetails.toLowerCase() &&
            (Date.now() - new Date(p.createdAt).getTime()) < 60000
          );
          if (dup) {
            throw new Error(`A matching withdrawal request (${dup.id}) is already pending review.`);
          }
          return {
            nextPayouts: [newPayout, ...current],
            result: newPayout,
            duplicate: false
          };
        });

        if (outcome.duplicate) {
          // Refund the extra deduction we just performed since an idempotent record already existed
          await this._adjustPromoterBalanceAtomic(promoterId, +reqAmount);
          return outcome.result;
        }

        window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
        window.dispatchEvent(new Event('crvper_promoter_updated'));
        broadcastRealtime('promoter_payout_updated', { promoterId: updatedProm.id, payoutId: newPayout.id, status: 'PENDING' });
        broadcastRealtime('promoter_updated', { promoterId: updatedProm.id, payoutId: newPayout.id, status: 'PENDING' });
        return outcome.result;
      } catch (persistErr) {
        // CRITICAL: Never let commission disappear! Restore balance immediately.
        try {
          await this._adjustPromoterBalanceAtomic(promoterId, +reqAmount);
        } catch (rollbackErr) {
          console.error('[CRITICAL] Rollback after failed payout save failed:', rollbackErr);
        }
        window.dispatchEvent(new Event('crvper_promoter_updated'));
        throw new Error(
          persistErr?.message?.includes('already pending')
            ? persistErr.message
            : `Failed to save withdrawal request. Your ₹${reqAmount.toFixed(2)} commission has been safely restored. (${persistErr?.message || 'Unknown error'})`
        );
      }
    });
  },

  async updatePromoterPayoutStatus({ payoutId, newStatus, adminRemarks = '', processedBy = 'Admin', isAdminAuthorized = null }) {
    if (!isAdminSessionAuthorized(isAdminAuthorized)) {
      throw new Error('Unauthorized: Admin authentication is required to manage promoter payouts.');
    }
    if (!payoutId) throw new Error('Withdrawal ID is required.');

    const targetStatus = normalizePayoutStatus(newStatus);
    if (!['PROCESSING', 'REJECTED', 'SUCCESSFUL'].includes(targetStatus)) {
      throw new Error(`Invalid payout status: ${newStatus}`);
    }
    const cleanRemarks = String(adminRemarks || '').trim();
    const actor = String(processedBy || 'Admin').trim() || 'Admin';

    return withPayoutLock(`payout_${payoutId}`, async () => {
      const nowIso = new Date().toISOString();
      const useTable = await hasPromoterWithdrawalsTable();

      const defaultRemarkFor = (st) => {
        if (st === 'PROCESSING') return 'Admin started reviewing and processing payment.';
        if (st === 'SUCCESSFUL') return 'Payment completed and confirmed by admin.';
        return 'Withdrawal request rejected and amount returned to available commission.';
      };

      // ── Path A: Dedicated `promoter_withdrawals` table + optional atomic RPC ──
      if (useTable && isSupabaseReady()) {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('transition_promoter_withdrawal', {
          p_id: payoutId,
          p_new_status: targetStatus,
          p_admin_remarks: cleanRemarks || null,
          p_processed_by: actor
        });

        if (!rpcErr && rpcData?.payout) {
          const updated = normalizePromoterPayout(rpcData.payout);
          this._syncSinglePayoutToCache(updated);
          await this.getPromotersAsync();
          await this.refreshCurrentPromoterFromSupabase();
          window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
          window.dispatchEvent(new Event('crvper_promoter_updated'));
          broadcastRealtime('promoter_payout_updated', {
            promoterId: updated.promoterId,
            payoutId: updated.id,
            status: updated.status
          });
          broadcastRealtime('promoter_updated', {
            promoterId: updated.promoterId,
            payoutId: updated.id,
            status: updated.status
          });
          return updated;
        }

        if (rpcErr && !isMissingRpcError(rpcErr)) {
          throw new Error(rpcErr.message || 'Failed to update payout status.');
        }

        // Direct conditional table update when RPC is not installed
        const { data: curRow, error: readErr } = await supabase
          .from('promoter_withdrawals')
          .select('*')
          .eq('id', payoutId)
          .maybeSingle();

        if (readErr) throw new Error('Failed to load withdrawal request: ' + readErr.message);
        if (!curRow) throw new Error(`Withdrawal request (${payoutId}) not found.`);

        const current = normalizePromoterPayout(curRow);
        if (!canTransitionPromoterPayout(current.status, targetStatus)) {
          throw new Error(`Invalid status transition: cannot change ${current.status} to ${targetStatus}.`);
        }

        const nextHistory = [
          ...(current.statusHistory || []),
          {
            status: targetStatus,
            from: current.status,
            at: nowIso,
            by: actor,
            remarks: cleanRemarks || defaultRemarkFor(targetStatus)
          }
        ];

        const patch = {
          status: targetStatus,
          admin_remarks: cleanRemarks || current.adminRemarks || null,
          status_history: nextHistory,
          processed_by: actor,
          updated_at: nowIso,
          ...(targetStatus === 'PROCESSING' ? { processing_at: nowIso } : {}),
          ...(targetStatus === 'SUCCESSFUL' ? { completed_at: nowIso } : {}),
          ...(targetStatus === 'REJECTED' ? { rejected_at: nowIso } : {})
        };

        const { data: claimed, error: updErr } = await supabase
          .from('promoter_withdrawals')
          .update(patch)
          .eq('id', payoutId)
          .eq('status', curRow.status)
          .select('*')
          .maybeSingle();

        if (updErr) throw new Error('Failed to update withdrawal status: ' + updErr.message);
        if (!claimed) {
          throw new Error('This withdrawal request was already updated by another admin session. Please refresh.');
        }

        // Refund promoter commission atomically on REJECTED
        if (targetStatus === 'REJECTED') {
          try {
            await this._adjustPromoterBalanceAtomic(current.promoterId, +current.amount);
          } catch (refundErr) {
            // Revert status so DB stays consistent
            await supabase
              .from('promoter_withdrawals')
              .update({
                status: curRow.status,
                admin_remarks: curRow.admin_remarks,
                status_history: curRow.status_history,
                rejected_at: curRow.rejected_at,
                updated_at: new Date().toISOString()
              })
              .eq('id', payoutId);
            throw new Error('Could not refund commission balance, status update reverted: ' + refundErr.message);
          }
        }

        const updated = normalizePromoterPayout(claimed);
        this._syncSinglePayoutToCache(updated);
        window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
        window.dispatchEvent(new Event('crvper_promoter_updated'));
        broadcastRealtime('promoter_payout_updated', { promoterId: updated.promoterId, payoutId: updated.id, status: updated.status });
        broadcastRealtime('promoter_updated', { promoterId: updated.promoterId, payoutId: updated.id, status: updated.status });
        return updated;
      }

      // ── Path B: Optimistic-locked `admin_settings` envelope fallback ──
      let prevSnapshot = null;
      const outcome = await this._mutateEnvelopePayouts((currentList) => {
        const idx = currentList.findIndex(p => p.id === payoutId);
        if (idx === -1) {
          throw new Error(`Withdrawal request (${payoutId}) not found.`);
        }
        const cur = currentList[idx];
        if (!canTransitionPromoterPayout(cur.status, targetStatus)) {
          throw new Error(`Invalid status transition: cannot change ${cur.status} to ${targetStatus}.`);
        }

        prevSnapshot = { ...cur };
        const updatedRecord = normalizePromoterPayout({
          ...cur,
          status: targetStatus,
          adminRemarks: cleanRemarks || cur.adminRemarks || '',
          rejectionReason: targetStatus === 'REJECTED' ? (cleanRemarks || cur.adminRemarks || 'Rejected by Admin') : '',
          processedBy: actor,
          processingAt: targetStatus === 'PROCESSING' ? nowIso : cur.processingAt,
          completedAt: targetStatus === 'SUCCESSFUL' ? nowIso : cur.completedAt,
          rejectedAt: targetStatus === 'REJECTED' ? nowIso : cur.rejectedAt,
          updatedAt: nowIso,
          statusHistory: [
            ...(cur.statusHistory || []),
            {
              status: targetStatus,
              from: cur.status,
              at: nowIso,
              by: actor,
              remarks: cleanRemarks || defaultRemarkFor(targetStatus)
            }
          ]
        });

        const nextList = [...currentList];
        nextList[idx] = updatedRecord;
        return { nextPayouts: nextList, result: updatedRecord };
      });

      const updated = outcome.result;

      // Refund commission atomically when rejected — revert status if refund fails!
      if (targetStatus === 'REJECTED' && prevSnapshot) {
        try {
          await this._adjustPromoterBalanceAtomic(updated.promoterId, +updated.amount);
        } catch (refundErr) {
          try {
            await this._mutateEnvelopePayouts((list) => {
              const i = list.findIndex(p => p.id === payoutId);
              if (i === -1) return { abort: true, result: null };
              const next = [...list];
              next[i] = prevSnapshot;
              return { nextPayouts: next, result: prevSnapshot };
            });
          } catch (revertErr) {
            console.error('[CRITICAL] Failed to revert payout status after refund error:', revertErr);
          }
          throw new Error('Could not refund commission balance, status update reverted: ' + refundErr.message);
        }
      }

      window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
      window.dispatchEvent(new Event('crvper_promoter_updated'));
      broadcastRealtime('promoter_payout_updated', {
        promoterId: updated.promoterId,
        payoutId: updated.id,
        status: updated.status
      });
      broadcastRealtime('promoter_updated', {
        promoterId: updated.promoterId,
        payoutId: updated.id,
        status: updated.status
      });
      return updated;
    });
  },

  async updatePromoterPayoutRemarks({ payoutId, adminRemarks = '', processedBy = 'Admin', isAdminAuthorized = null }) {
    if (!isAdminSessionAuthorized(isAdminAuthorized)) {
      throw new Error('Unauthorized: Admin authentication is required.');
    }
    const cleanRemarks = String(adminRemarks || '').trim();
    const actor = String(processedBy || 'Admin').trim() || 'Admin';
    const nowIso = new Date().toISOString();

    return withPayoutLock(`payout_${payoutId}`, async () => {
      const useTable = await hasPromoterWithdrawalsTable();
      if (useTable && isSupabaseReady()) {
        const { data: updatedRow, error } = await supabase
          .from('promoter_withdrawals')
          .update({
            admin_remarks: cleanRemarks || null,
            processed_by: actor,
            updated_at: nowIso
          })
          .eq('id', payoutId)
          .select('*')
          .single();
        if (error) throw new Error('Failed to save remarks: ' + error.message);
        const mapped = normalizePromoterPayout(updatedRow);
        this._syncSinglePayoutToCache(mapped);
        window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
        broadcastRealtime('promoter_payout_updated', { promoterId: mapped.promoterId, payoutId: mapped.id, status: mapped.status });
        return mapped;
      }

      const outcome = await this._mutateEnvelopePayouts((list) => {
        const idx = list.findIndex(p => p.id === payoutId);
        if (idx === -1) throw new Error(`Withdrawal request (${payoutId}) not found.`);
        const cur = list[idx];
        const nextRecord = normalizePromoterPayout({
          ...cur,
          adminRemarks: cleanRemarks,
          rejectionReason: cur.status === 'REJECTED' ? cleanRemarks : cur.rejectionReason,
          processedBy: actor,
          updatedAt: nowIso
        });
        const next = [...list];
        next[idx] = nextRecord;
        return { nextPayouts: next, result: nextRecord };
      });
      window.dispatchEvent(new Event('crvper_promoter_payouts_updated'));
      broadcastRealtime('promoter_payout_updated', {
        promoterId: outcome.result.promoterId,
        payoutId: outcome.result.id,
        status: outcome.result.status
      });
      return outcome.result;
    });
  },

  async startProcessingPromoterPayout(payoutId, adminRemarks = '', options = {}) {
    return this.updatePromoterPayoutStatus({
      payoutId,
      newStatus: PROMOTER_PAYOUT_STATUS.PROCESSING,
      adminRemarks,
      processedBy: options.processedBy || 'Admin',
      isAdminAuthorized: options.isAdminAuthorized ?? null
    });
  },

  async approvePromoterPayout(payoutId, adminRemarks = '', options = {}) {
    const existingList = await this.getPromoterPayoutsAsync();
    const cur = existingList.find(p => p.id === payoutId);
    if (!cur) return null;
    if (cur.status === PROMOTER_PAYOUT_STATUS.PENDING) {
      // Strictly follow state machine: PENDING -> PROCESSING -> SUCCESSFUL
      await this.updatePromoterPayoutStatus({
        payoutId,
        newStatus: PROMOTER_PAYOUT_STATUS.PROCESSING,
        adminRemarks: adminRemarks || 'Moved to processing for payout settlement.',
        processedBy: options.processedBy || 'Admin',
        isAdminAuthorized: options.isAdminAuthorized ?? null
      });
    }
    return this.updatePromoterPayoutStatus({
      payoutId,
      newStatus: PROMOTER_PAYOUT_STATUS.SUCCESSFUL,
      adminRemarks,
      processedBy: options.processedBy || 'Admin',
      isAdminAuthorized: options.isAdminAuthorized ?? null
    });
  },

  async rejectPromoterPayout(payoutId, reason = 'Invalid UPI / Payout details', options = {}) {
    return this.updatePromoterPayoutStatus({
      payoutId,
      newStatus: PROMOTER_PAYOUT_STATUS.REJECTED,
      adminRemarks: reason,
      processedBy: options.processedBy || 'Admin',
      isAdminAuthorized: options.isAdminAuthorized ?? null
    });
  },

  // ── Support Chats ───────────────────────────────────────────────────────────

  getSupportChats() {
    const parsed = safeJsonParse(safeStorageGet(STORAGE_KEYS.SUPPORT_CHATS), []);
    return Array.isArray(parsed) ? parsed : [];
  },

  getUserChat(userId) {
    const chats = this.getSupportChats();
    let chat = chats.find(c => c.userId === userId);
    if (!chat) {
      chat = {
        userId,
        messages: [
          {
            id: 'm1',
            sender: 'admin',
            text: 'Hello! Welcome to CRVPER 24/7 VIP Customer Support. How can we assist your gaming experience today?',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ],
        status: 'OPEN',
        updatedAt: new Date().toISOString()
      };
      chats.push(chat);
      safeStorageSet(STORAGE_KEYS.SUPPORT_CHATS, chats);
    }
    return chat;
  },

  async getUserChatAsync(userId) {
    if (isSupabaseReady() && userId) {
      try {
        const { data, error } = await supabase
          .from('support_chats')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        if (!error && data) {
          const chat = {
            id: data.id,
            userId: data.user_id,
            userPhone: data.user_phone,
            messages: data.messages || [],
            status: data.status,
            updatedAt: data.updated_at
          };
          const chats = this.getSupportChats();
          const idx = chats.findIndex(c => c.userId === userId);
          if (idx !== -1) chats[idx] = chat; else chats.push(chat);
          safeStorageSet(STORAGE_KEYS.SUPPORT_CHATS, chats);
          return chat;
        }
      } catch (e) {
        console.warn('[Storage] getUserChatAsync error:', e);
      }
    }
    return this.getUserChat(userId);
  },

  async getSupportChatsAsync() {
    if (isSupabaseReady()) {
      try {
        const { data, error } = await supabase
          .from('support_chats')
          .select('*')
          .order('updated_at', { ascending: false });
        if (!error && data) {
          const mapped = data.map(row => ({
            id: row.id,
            userId: row.user_id,
            userPhone: row.user_phone,
            messages: row.messages || [],
            status: row.status,
            updatedAt: row.updated_at
          }));
          safeStorageSet(STORAGE_KEYS.SUPPORT_CHATS, mapped);
          return mapped;
        }
      } catch (e) {
        console.warn('[Storage] getSupportChatsAsync error:', e);
      }
    }
    return this.getSupportChats();
  },

  async sendSupportMessage(userId, userPhone, text, sender = 'user') {
    // Foreign key safety: Ensure user exists in Supabase before saving chat
    const currentUser = this.getCurrentUser();
    if (currentUser && currentUser.id === userId) {
      await ensureUserInSupabase(currentUser);
    } else if (userId) {
      const users = this.getUsers();
      const targetUser = users.find(u => u.id === userId);
      if (targetUser) await ensureUserInSupabase(targetUser);
    }

    const chats = this.getSupportChats();
    let chat = chats.find(c => c.userId === userId);
    const msg = {
      id: 'msg_' + Date.now(),
      sender,
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    let allMessages = [];
    if (!chat) {
      allMessages = [
        {
          id: 'm1',
          sender: 'admin',
          text: 'Hello! Welcome to CRVPER 24/7 VIP Customer Support. How can we assist your gaming experience today?',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        },
        msg
      ];
      chat = {
        userId,
        userPhone,
        messages: allMessages,
        status: 'OPEN',
        updatedAt: new Date().toISOString()
      };
      chats.push(chat);
    } else {
      chat.userPhone = userPhone || chat.userPhone;
      chat.messages.push(msg);
      allMessages = chat.messages;
      chat.status = 'OPEN';
      chat.updatedAt = new Date().toISOString();
    }

    safeStorageSet(STORAGE_KEYS.SUPPORT_CHATS, chats);

    // Save to Supabase without invalid onConflict specification
    if (isSupabaseReady()) {
      try {
        const { data: existing } = await supabase
          .from('support_chats')
          .select('id, messages')
          .eq('user_id', userId)
          .maybeSingle();

        if (existing) {
          await supabase
            .from('support_chats')
            .update({
              messages: allMessages,
              user_phone: userPhone || chat.userPhone,
              status: 'OPEN',
              updated_at: new Date().toISOString()
            })
            .eq('id', existing.id);
        } else {
          await supabase
            .from('support_chats')
            .insert({
              user_id: userId,
              user_phone: userPhone || chat.userPhone,
              messages: allMessages,
              status: 'OPEN',
              updated_at: new Date().toISOString()
            });
        }
      } catch (err) {
        console.warn('[Storage] sendSupportMessage error:', err);
      }
    }

    broadcastRealtime('support_message', {
      userId,
      userPhone: userPhone || chat.userPhone,
      message: msg,
      sender
    });

    window.dispatchEvent(new CustomEvent('crvper_support_updated', {
      detail: { userId, message: msg, sender }
    }));
    return chat;
  },

  async deleteChat(userId) {
    let chats = this.getSupportChats();
    chats = chats.filter(c => c.userId !== userId);
    safeStorageSet(STORAGE_KEYS.SUPPORT_CHATS, chats);

    if (isSupabaseReady()) {
      try {
        await supabase.from('support_chats').delete().eq('user_id', userId);
      } catch (e) {
        console.warn('[Storage] deleteChat error:', e);
      }
    }

    broadcastRealtime('support_chat_deleted', { userId });
    window.dispatchEvent(new CustomEvent('crvper_support_updated', {
      detail: { userId, deleted: true }
    }));
  },

  // ── WinGo Persistent Bets, Immutable Wallet Ledger & Idempotent Settlement ──

  _inFlightWinGoSettlements: new Set(),

  _mapDbWinGoBet(row) {
    if (!row) return null;
    return {
      id: row.id,
      userId: row.user_id,
      durationSec: Number(row.duration_sec) || 60,
      roundNumber: Number(row.round_number),
      roundId: row.round_id,
      betType: String(row.bet_type || '').toLowerCase(),
      betValue: String(row.bet_value ?? '').toUpperCase(),
      baseAmount: roundMoney(row.base_amount),
      quantity: Math.max(1, Number(row.quantity) || 1),
      stakeAmount: roundMoney(row.stake_amount),
      potentialMultiplier: Number(row.potential_multiplier) || 2,
      settledMultiplier: Number(row.settled_multiplier) || 0,
      payout: roundMoney(row.payout),
      resultNum: row.result_num !== null && row.result_num !== undefined ? Number(row.result_num) : null,
      resultColor: row.result_color || null,
      resultSize: row.result_size || null,
      resultIsViolet: row.result_is_violet === null || row.result_is_violet === undefined ? null : Boolean(row.result_is_violet),
      status: String(row.status || 'pending').toLowerCase(),
      idempotencyKey: row.idempotency_key || row.id,
      settlementKey: row.settlement_key || null,
      placedAt: row.placed_at || new Date().toISOString(),
      settledAt: row.settled_at || null
    };
  },

  _saveWinGoBets(bets) {
    const sorted = (Array.isArray(bets) ? bets : [])
      .filter(Boolean)
      .sort((a, b) => new Date(b.placedAt || 0) - new Date(a.placedAt || 0));
    safeStorageSet(STORAGE_KEYS.WINGO_BETS, sorted.slice(0, 250));
    return sorted;
  },

  _appendWalletLedger(entry) {
    const raw = safeJsonParse(safeStorageGet(STORAGE_KEYS.WALLET_LEDGER), []);
    const all = Array.isArray(raw) ? raw : [];
    const idemKey = String(entry?.idempotencyKey || '').trim();
    if (!idemKey) return null;

    // Immutable idempotency check: never duplicate debit_bet, credit_win, or settle_loss
    const existing = all.find((r) => r && r.idempotencyKey === idemKey);
    if (existing) {
      return existing;
    }

    const row = {
      id: entry.id || `led_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: entry.userId,
      betId: entry.betId || null,
      roundId: entry.roundId || null,
      entryType: entry.entryType, // 'debit_bet' | 'credit_win' | 'settle_loss'
      amount: roundMoney(entry.amount),
      deltaAmount: roundMoney(entry.deltaAmount),
      balanceBefore: roundMoney(entry.balanceBefore),
      balanceAfter: roundMoney(entry.balanceAfter),
      description: entry.description || '',
      idempotencyKey: idemKey,
      createdAt: entry.createdAt || new Date().toISOString()
    };

    all.unshift(row);
    safeStorageSet(STORAGE_KEYS.WALLET_LEDGER, all.slice(0, 400));

    if (isSupabaseReady() && entry.syncRemote !== false) {
      supabase.from('wallet_ledger').insert({
        id: row.id,
        user_id: row.userId,
        bet_id: row.betId,
        round_id: row.roundId,
        entry_type: row.entryType,
        amount: row.amount,
        delta_amount: row.deltaAmount,
        balance_before: row.balanceBefore,
        balance_after: row.balanceAfter,
        description: row.description,
        idempotency_key: row.idempotencyKey,
        created_at: row.createdAt
      }).then(() => {}).catch(() => {});
    }

    return row;
  },

  getWalletLedger(userId = null, { limit = 100 } = {}) {
    const raw = safeJsonParse(safeStorageGet(STORAGE_KEYS.WALLET_LEDGER), []);
    const list = (Array.isArray(raw) ? raw : [])
      .filter((r) => !userId || String(r.userId) === String(userId))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list.slice(0, limit);
  },

  getWinGoBets(userId = null, { durationSec = null, status = null, limit = 150 } = {}) {
    const raw = safeJsonParse(safeStorageGet(STORAGE_KEYS.WINGO_BETS), []);
    const list = (Array.isArray(raw) ? raw : [])
      .filter((b) => {
        if (!b) return false;
        if (userId && String(b.userId) !== String(userId)) return false;
        if (durationSec !== null && durationSec !== undefined && Number(b.durationSec) !== Number(durationSec)) return false;
        if (status && String(b.status).toLowerCase() !== String(status).toLowerCase()) return false;
        return true;
      })
      .sort((a, b) => new Date(b.placedAt || 0) - new Date(a.placedAt || 0));
    return list.slice(0, limit);
  },

  async getWinGoBetsAsync(userId = null, { durationSec = null, limit = 150 } = {}) {
    if (isSupabaseReady() && userId) {
      try {
        let query = supabase
          .from('wingo_bets')
          .select('*')
          .eq('user_id', userId)
          .order('placed_at', { ascending: false })
          .limit(limit);
        if (durationSec !== null && durationSec !== undefined) {
          query = query.eq('duration_sec', Number(durationSec));
        }
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          const rawLocal = safeJsonParse(safeStorageGet(STORAGE_KEYS.WINGO_BETS), []);
          const localMap = new Map((Array.isArray(rawLocal) ? rawLocal : []).map((b) => [b.id, b]));
          for (const row of data) {
            const mapped = this._mapDbWinGoBet(row);
            if (!mapped) continue;
            const existing = localMap.get(mapped.id);
            // Never regress a locally settled bet back to pending from a stale read
            if (existing && existing.status !== 'pending' && mapped.status === 'pending') {
              continue;
            }
            localMap.set(mapped.id, mapped);
          }
          this._saveWinGoBets(Array.from(localMap.values()));
          window.dispatchEvent(new Event('crvper_wingo_bets_updated'));
        }
      } catch {
        // Table may not be migrated yet; safely keep local persisted bets
      }
    }
    return this.getWinGoBets(userId, { durationSec, limit });
  },

  async placeWinGoBet({
    userId,
    durationSec = 60,
    roundNumber,
    roundId,
    betType,
    betValue,
    baseAmount,
    quantity = 1,
    idempotencyKey = null
  }) {
    const cleanDuration = Number(durationSec) || 60;
    const cleanType = String(betType || '').toLowerCase();
    const cleanValue = String(betValue ?? '').toUpperCase();
    const cleanBase = roundMoney(baseAmount);
    const cleanQty = Math.max(1, Math.floor(Number(quantity) || 1));
    const stakeAmount = roundMoney(cleanBase * cleanQty);
    const potentialMultiplier = getWinGoPotentialMultiplier(cleanType, cleanValue);

    if (!userId || !['number', 'color', 'size'].includes(cleanType) || !cleanValue || stakeAmount <= 0) {
      throw new Error('Invalid bet parameters.');
    }

    const betId = `wgb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const idemKey = String(idempotencyKey || `${userId}:${cleanDuration}:${roundNumber}:${cleanType}:${cleanValue}:${stakeAmount}:${Date.now()}`).trim();

    // Idempotency guard: prevent duplicate bet debit on double-click or retry
    const rawAll = safeJsonParse(safeStorageGet(STORAGE_KEYS.WINGO_BETS), []);
    const allBets = Array.isArray(rawAll) ? rawAll : [];
    const dup = allBets.find((b) => b && (b.idempotencyKey === idemKey || b.id === betId));
    if (dup) {
      return { bet: dup, deduplicated: true };
    }

    const userRecord = this.getUsers().find((u) => String(u.id) === String(userId)) || this.getCurrentUser();
    const balBefore = roundMoney(userRecord?.walletBalance ?? 0);
    if (!userRecord || balBefore < stakeAmount) {
      throw new Error('Insufficient wallet balance!');
    }

    const modeLabel = getWinGoModeLabel(cleanDuration);
    const bet = {
      id: betId,
      userId,
      durationSec: cleanDuration,
      roundNumber: Number(roundNumber),
      roundId: String(roundId),
      betType: cleanType,
      betValue: cleanValue,
      baseAmount: cleanBase,
      quantity: cleanQty,
      stakeAmount,
      potentialMultiplier,
      settledMultiplier: 0,
      payout: 0,
      resultNum: null,
      resultColor: null,
      resultSize: null,
      resultIsViolet: null,
      status: 'pending',
      idempotencyKey: idemKey,
      settlementKey: null,
      placedAt: new Date().toISOString(),
      settledAt: null
    };

    // Save pending bet before async DB sync so rapid navigation never drops it
    allBets.unshift(bet);
    this._saveWinGoBets(allBets);

    let newBalance = roundMoney(balBefore - stakeAmount);
    let handledByRpc = false;

    if (isSupabaseReady()) {
      try {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('rpc_place_wingo_bet', {
          p_bet_id: bet.id,
          p_user_id: bet.userId,
          p_duration_sec: bet.durationSec,
          p_round_number: bet.roundNumber,
          p_round_id: bet.roundId,
          p_bet_type: bet.betType,
          p_bet_value: bet.betValue,
          p_base_amount: bet.baseAmount,
          p_quantity: bet.quantity,
          p_idempotency_key: bet.idempotencyKey
        });
        if (!rpcErr && rpcData && !rpcData.deduplicated && rpcData.new_balance !== undefined) {
          handledByRpc = true;
          newBalance = roundMoney(rpcData.new_balance);
        } else if (!rpcErr && rpcData?.deduplicated && rpcData.bet) {
          const existingBet = this._mapDbWinGoBet(rpcData.bet);
          const filtered = allBets.filter((b) => b.id !== bet.id);
          if (existingBet) filtered.unshift(existingBet);
          this._saveWinGoBets(filtered);
          window.dispatchEvent(new Event('crvper_wingo_bets_updated'));
          return { bet: existingBet, deduplicated: true, newBalance: roundMoney(rpcData.new_balance) };
        } else if (rpcErr && String(rpcErr.message || '').toLowerCase().includes('insufficient')) {
          this._saveWinGoBets(allBets.filter((b) => b.id !== bet.id));
          throw new Error('Insufficient wallet balance!');
        }
      } catch (rpcCatch) {
        if (String(rpcCatch?.message || '').toLowerCase().includes('insufficient')) {
          this._saveWinGoBets(allBets.filter((b) => b.id !== bet.id));
          throw rpcCatch;
        }
      }
    }

    // Apply local bucket deduction + wagering progression once (exact match with existing wallet rules)
    await this.updateWalletBalance(
      userId,
      -stakeAmount,
      `Win Go ${modeLabel} Bet on ${cleanValue} (${bet.roundId})`,
      { skipDefaultTx: true }
    );

    const afterUser = this.getUsers().find((u) => String(u.id) === String(userId)) || this.getCurrentUser();
    const balAfter = roundMoney(afterUser?.walletBalance ?? newBalance);

    // Immutable debit_bet ledger entry (idempotent by key)
    this._appendWalletLedger({
      id: `led_debit_${bet.id}`,
      userId,
      betId: bet.id,
      roundId: bet.roundId,
      entryType: 'debit_bet',
      amount: stakeAmount,
      deltaAmount: -stakeAmount,
      balanceBefore: balBefore,
      balanceAfter: balAfter,
      description: `WinGo ${modeLabel} Bet on ${cleanValue} (${bet.roundId})`,
      idempotencyKey: `debit:${bet.id}`,
      syncRemote: !handledByRpc
    });

    if (!handledByRpc) {
      this.addTransaction({
        id: `tx_wgb_d_${bet.id}`,
        userId,
        type: 'WAGER',
        amount: stakeAmount,
        description: `[DEBIT_BET] WinGo ${modeLabel} Bet on ${cleanValue} (${bet.roundId})`,
        status: 'COMPLETED'
      }).catch(() => {});
    }

    window.dispatchEvent(new CustomEvent('crvper_wingo_bets_updated', { detail: { bet, action: 'placed' } }));
    return { bet, deduplicated: false, newBalance: balAfter };
  },

  async settleWinGoBet(betId, { outcomeOverride = null, source = 'background' } = {}) {
    if (!betId) return { alreadySettled: true, bet: null };

    // Synchronous per-bet lock prevents overlapping timer/focus/tab double-settlement
    if (this._inFlightWinGoSettlements.has(betId)) {
      const curr = this.getWinGoBets(null, { limit: 250 }).find((b) => b.id === betId) || null;
      return { alreadySettled: true, bet: curr, inFlight: true };
    }

    this._inFlightWinGoSettlements.add(betId);
    try {
      const rawAll = safeJsonParse(safeStorageGet(STORAGE_KEYS.WINGO_BETS), []);
      const allBets = Array.isArray(rawAll) ? rawAll : [];
      const idx = allBets.findIndex((b) => b && b.id === betId);
      if (idx === -1) {
        return { alreadySettled: true, bet: null };
      }

      const bet = allBets[idx];
      const settleKey = `settle:${bet.id}`;

      // Strict idempotency check: status already settled OR immutable ledger entry already recorded
      const existingLedger = safeJsonParse(safeStorageGet(STORAGE_KEYS.WALLET_LEDGER), []);
      const hasSettlementLedger = Array.isArray(existingLedger) && existingLedger.some((r) => r?.idempotencyKey === settleKey);
      if (bet.status !== 'pending' || hasSettlementLedger) {
        return { alreadySettled: true, bet };
      }

      const outcome = outcomeOverride || getWinGoOutcomeForRound(bet.roundNumber, bet.durationSec);
      const calc = calculateWinGoSettlement(bet, outcome);
      const modeLabel = getWinGoModeLabel(bet.durationSec);
      const settledAt = new Date().toISOString();

      const updatedBet = {
        ...bet,
        status: calc.status,
        settledMultiplier: calc.multiplier,
        payout: calc.payout,
        resultNum: calc.resultNum,
        resultColor: calc.resultColor,
        resultSize: calc.resultSize,
        resultIsViolet: calc.resultIsViolet,
        settlementKey: settleKey,
        settledAt
      };

      // Persist settled status BEFORE wallet credit so concurrent callers immediately see it as settled
      allBets[idx] = updatedBet;
      this._saveWinGoBets(allBets);

      const userBefore = this.getUsers().find((u) => String(u.id) === String(bet.userId)) || this.getCurrentUser();
      const balBefore = roundMoney(userBefore?.walletBalance ?? 0);
      let balAfter = balBefore;
      let handledByRpc = false;

      if (isSupabaseReady()) {
        try {
          const { data: rpcRes, error: rpcErr } = await supabase.rpc('rpc_settle_wingo_bet', {
            p_bet_id: bet.id,
            p_result_num: calc.resultNum,
            p_result_color: calc.resultColor,
            p_result_size: calc.resultSize,
            p_result_is_violet: calc.resultIsViolet
          });
          if (!rpcErr && rpcRes) {
            handledByRpc = true;
            if (rpcRes.already_settled && rpcRes.bet) {
              const serverBet = this._mapDbWinGoBet(rpcRes.bet);
              if (serverBet) {
                allBets[idx] = serverBet;
                this._saveWinGoBets(allBets);
              }
              return { alreadySettled: true, bet: serverBet || updatedBet };
            }
          }
        } catch {
          // Table/RPC not migrated yet; fall through to atomic local + users.wallet_balance sync
        }
      }

      if (calc.won && calc.payout > 0) {
        // WIN: credit EXACT payout (stakeAmount * multiplier) ONCE
        await this.updateWalletBalance(
          bet.userId,
          calc.payout,
          `WinGo ${modeLabel} Won (${calc.resultNum} ${calc.resultColor} • ${calc.multiplier}x • ${bet.roundId})`,
          { skipDefaultTx: true }
        );
        const userAfter = this.getUsers().find((u) => String(u.id) === String(bet.userId)) || this.getCurrentUser();
        balAfter = roundMoney(userAfter?.walletBalance ?? (balBefore + calc.payout));

        this._appendWalletLedger({
          id: `led_win_${bet.id}`,
          userId: bet.userId,
          betId: bet.id,
          roundId: bet.roundId,
          entryType: 'credit_win',
          amount: calc.payout,
          deltaAmount: calc.payout,
          balanceBefore: balBefore,
          balanceAfter: balAfter,
          description: `WinGo ${modeLabel} Won (${bet.betValue} • ${calc.multiplier}x • ${bet.roundId})`,
          idempotencyKey: settleKey,
          syncRemote: !handledByRpc
        });

        if (!handledByRpc) {
          this.addTransaction({
            id: `tx_wgb_w_${bet.id}`,
            userId: bet.userId,
            type: 'WIN',
            amount: calc.payout,
            description: `[CREDIT_WIN] WinGo ${modeLabel} Won (${calc.resultNum} ${calc.resultColor} • ${calc.multiplier}x • ${bet.roundId})`,
            status: 'COMPLETED'
          }).catch(() => {});
        }
      } else {
        // LOSE: payout = 0, ZERO stake refund, ZERO reversal; wallet balance strictly unchanged
        balAfter = balBefore;
        this._appendWalletLedger({
          id: `led_loss_${bet.id}`,
          userId: bet.userId,
          betId: bet.id,
          roundId: bet.roundId,
          entryType: 'settle_loss',
          amount: 0,
          deltaAmount: 0,
          balanceBefore: balBefore,
          balanceAfter: balAfter,
          description: `WinGo ${modeLabel} Lost (${bet.betValue} vs ${calc.resultNum} • No refund)`,
          idempotencyKey: settleKey,
          syncRemote: !handledByRpc
        });
      }

      broadcastRealtime('wingo_bet_settled', {
        userId: bet.userId,
        betId: bet.id,
        roundId: bet.roundId,
        status: updatedBet.status,
        payout: updatedBet.payout
      });

      window.dispatchEvent(new CustomEvent('crvper_wingo_bets_updated', {
        detail: { bet: updatedBet, action: 'settled', source }
      }));
      window.dispatchEvent(new CustomEvent('crvper_wingo_round_settled', {
        detail: {
          bet: updatedBet,
          outcome,
          source,
          balanceAfter: balAfter
        }
      }));

      return { alreadySettled: false, bet: updatedBet, outcome, balanceAfter: balAfter };
    } finally {
      this._inFlightWinGoSettlements.delete(betId);
    }
  },

  async settleDueWinGoBets({ userId = null, nowMs = getSyncedNow(), source = 'background' } = {}) {
    const pending = this.getWinGoBets(userId, { status: 'pending', limit: 250 });
    const settledResults = [];

    for (const bet of pending) {
      const live = getLiveWinGoState(nowMs, bet.durationSec);
      if (Number(bet.roundNumber) < Number(live.roundNumber)) {
        const res = await this.settleWinGoBet(bet.id, { source });
        if (res && !res.alreadySettled && res.bet) {
          settledResults.push(res);
        }
      }
    }

    return settledResults;
  }
};
