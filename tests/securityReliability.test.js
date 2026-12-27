import assert from 'node:assert';
import { test, describe, beforeEach } from 'node:test';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { Object.keys(store).forEach((k) => delete store[k]); }
};

const {
  GENERIC_AUTH_ERROR,
  assertSafeOutboundUrl,
  assertRateLimitAllowed,
  recordRateLimitAttempt,
  sanitizeText,
  sanitizeUtr
} = await import('../src/services/security.js');

const {
  singleFlight,
  invalidateSingleFlightCache,
  consumeUserQuota,
  withIdempotency
} = await import('../src/services/reliability.js');

const { formatCurrency, formatDateTime } = await import('../src/services/formatters.js');

describe('Security, Reliability & Formatter Guarantees', () => {
  beforeEach(() => {
    localStorage.clear();
    invalidateSingleFlightCache();
  });

  test('SSRF protection blocks localhost, RFC1918 private IPs, and cloud metadata IPs', () => {
    assert.throws(() => assertSafeOutboundUrl('http://127.0.0.1/admin'), /Blocked|SSRF/i);
    assert.throws(() => assertSafeOutboundUrl('https://169.254.169.254/latest/meta-data'), /SSRF/i);
    assert.throws(() => assertSafeOutboundUrl('https://10.0.0.5/internal'), /SSRF/i);
    assert.throws(() => assertSafeOutboundUrl('https://evil-exfil.example.com/hook'), /Egress/i);
    assert.ok(assertSafeOutboundUrl('https://kxckzzuhdjptcdtvecwy.supabase.co/rest/v1/users'));
  });

  test('Rate limiter locks repeated failed attempts and uses generic auth error', () => {
    assert.strictEqual(GENERIC_AUTH_ERROR, 'Invalid credentials. Please verify your details and try again.');
    for (let i = 0; i < 3; i++) {
      recordRateLimitAttempt('test_login', { maxAttempts: 3, windowMs: 60000, lockMs: 60000 });
    }
    assert.throws(
      () => assertRateLimitAllowed('test_login', { maxAttempts: 3, windowMs: 60000, lockMs: 60000 }),
      /Too many attempts/i
    );
  });

  test('Single-flight deduplicates concurrent fetches (cache stampede guard)', async () => {
    let calls = 0;
    const fetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true, calls };
    };
    const [a, b, c] = await Promise.all([
      singleFlight('stampede_key', 5000, fetcher),
      singleFlight('stampede_key', 5000, fetcher),
      singleFlight('stampede_key', 5000, fetcher)
    ]);
    assert.strictEqual(calls, 1);
    assert.deepStrictEqual(a, b);
    assert.deepStrictEqual(b, c);
  });

  test('Per-user fair-use quota and idempotency block duplicate/burst abuse', async () => {
    consumeUserQuota('u1', 'bet', { maxRequests: 2, windowMs: 60000 });
    consumeUserQuota('u1', 'bet', { maxRequests: 2, windowMs: 60000 });
    assert.throws(() => consumeUserQuota('u1', 'bet', { maxRequests: 2, windowMs: 60000 }), /Fair-use rate limit/i);

    const first = await withIdempotency('idem_123', async () => 'done');
    assert.strictEqual(first, 'done');
    await assert.rejects(() => withIdempotency('idem_123', async () => 'done'), /Duplicate action/i);
  });

  test('Sanitizers and en-IN locale formatters work cleanly', () => {
    assert.strictEqual(sanitizeText('  <script>hello</script>  '), 'scripthello/script');
    assert.strictEqual(sanitizeUtr(' ab-1234567890 '), 'AB1234567890');
    assert.ok(formatCurrency(1250).includes('1,250.00'));
    assert.notStrictEqual(formatDateTime('2026-12-28T00:00:00Z'), '—');
  });
});
