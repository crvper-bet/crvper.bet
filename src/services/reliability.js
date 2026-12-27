/**
 * CRVPER Reliability Engineering Utilities
 * Covers: cache stampede protection (single-flight + TTL jitter),
 * priority task queue, per-user fair-use quotas, idempotency keys,
 * and env-based service discovery / multi-endpoint failover.
 */

const _inFlightMap = new Map();
const _ttlCache = new Map();
const _userQuotaMap = new Map();
const _seenIdempotencyKeys = new Set();

// ── 1. Cache Stampede Protection (Single-Flight + ±15% TTL Jitter) ────────────

export async function singleFlight(key, ttlMs, fetcher) {
  const now = Date.now();
  const cached = _ttlCache.get(key);
  if (cached && now < cached.expiresAt) {
    return cached.value;
  }

  if (_inFlightMap.has(key)) {
    return _inFlightMap.get(key);
  }

  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((result) => {
      if (ttlMs > 0) {
        const jitterFactor = 0.85 + Math.random() * 0.30; // ±15% jitter avoids herd expiry
        _ttlCache.set(key, {
          value: result,
          expiresAt: Date.now() + Math.round(ttlMs * jitterFactor)
        });
      }
      return result;
    })
    .finally(() => {
      _inFlightMap.delete(key);
    });

  _inFlightMap.set(key, promise);
  return promise;
}

export function invalidateSingleFlightCache(keyPrefix = '') {
  if (!keyPrefix) {
    _ttlCache.clear();
    return;
  }
  for (const k of _ttlCache.keys()) {
    if (k.startsWith(keyPrefix)) _ttlCache.delete(k);
  }
}

// ── 2. Priority Task Queue (Wallet/Bets > UI Sync > Prefetch) ─────────────────

const PRIORITY_WEIGHT = { high: 0, normal: 1, low: 2 };

class PriorityTaskQueue {
  constructor(concurrency = 4) {
    this.concurrency = concurrency;
    this.activeCount = 0;
    this.queue = [];
  }

  enqueue(priority = 'normal', taskFn) {
    return new Promise((resolve, reject) => {
      this.queue.push({
        priority: PRIORITY_WEIGHT[priority] ?? 1,
        taskFn,
        resolve,
        reject
      });
      this.queue.sort((a, b) => a.priority - b.priority);
      this._drain();
    });
  }

  _drain() {
    while (this.activeCount < this.concurrency && this.queue.length > 0) {
      const next = this.queue.shift();
      this.activeCount++;
      Promise.resolve()
        .then(() => next.taskFn())
        .then(next.resolve, next.reject)
        .finally(() => {
          this.activeCount--;
          this._drain();
        });
    }
  }
}

export const backgroundQueue = new PriorityTaskQueue(4);

// ── 3. Per-User Fair-Use Quotas ───────────────────────────────────────────────

export function consumeUserQuota(userId, bucket, { maxRequests = 30, windowMs = 60_000 } = {}) {
  const key = `${userId || 'anon'}:${bucket}`;
  const now = Date.now();
  const prev = _userQuotaMap.get(key) || [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    const oldest = active[0];
    const retrySec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    throw new Error(`Fair-use rate limit reached for ${bucket}. Try again in ${retrySec}s.`);
  }
  active.push(now);
  _userQuotaMap.set(key, active);
  return { remaining: maxRequests - active.length };
}

// ── 4. Idempotency Keys ───────────────────────────────────────────────────────

export function generateIdempotencyKey(prefix = 'idem') {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export async function withIdempotency(key, fn) {
  if (_seenIdempotencyKeys.has(key)) {
    throw new Error('Duplicate action prevented by idempotency guard.');
  }
  _seenIdempotencyKeys.add(key);
  try {
    return await fn();
  } catch (err) {
    _seenIdempotencyKeys.delete(key);
    throw err;
  }
}

// ── 5. Service Discovery & Multi-Region Endpoint Resolution ───────────────────

export function resolveServiceEndpoint(serviceName) {
  const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const registry = {
    api: [env.VITE_PRIMARY_API_BASE, env.VITE_FAILOVER_API_BASE, `${origin}/api`],
    time: [env.VITE_TIME_ENDPOINT, `${origin}/api/server-time`],
    supabase: [env.VITE_SUPABASE_URL, env.VITE_SUPABASE_FAILOVER_URL, 'https://kxckzzuhdjptcdtvecwy.supabase.co']
  };

  const candidates = (registry[serviceName] || []).filter(Boolean);
  return candidates[0] || '';
}

export async function fetchWithFailover(urls = [], options = {}, timeoutMs = 6000) {
  const list = urls.filter(Boolean);
  let lastError = null;
  for (const url of list) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller ? controller.signal : options.signal
      });
      if (timer) clearTimeout(timer);
      if (res.ok) return res;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastError = err;
    }
  }
  throw lastError || new Error('All configured service endpoints failed.');
}
