import crypto from 'node:crypto';
import {
  setApiSecurityHeaders,
  checkRateLimit,
  timingSafeEqualStr,
  checkPersistentIdempotency,
  saveIdempotencyResult,
  getServiceSupabase,
  readJsonBody
} from './_security.js';

/**
 * Idempotent Payment / Event Webhook Receiver.
 * Validates HMAC signature (`x-crvper-signature`) and deduplicates retries via `x-event-id`.
 */
export default async function handler(req, res) {
  setApiSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!checkRateLimit(req, res, 'webhook', { max: 100, windowMs: 60_000 })) return;

  const secret = process.env.WEBHOOK_SIGNING_SECRET;
  if (!secret) {
    res.status(503).json({ error: 'WEBHOOK_SIGNING_SECRET is not configured on the server.' });
    return;
  }

  const body = await readJsonBody(req);
  const sig = String(req.headers['x-crvper-signature'] || '');
  const expected = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(body))
    .digest('hex');

  if (!timingSafeEqualStr(sig, expected)) {
    res.status(401).json({ error: 'Invalid webhook HMAC signature.' });
    return;
  }

  const eventId = String(req.headers['x-event-id'] || body.eventId || '').trim();
  if (!eventId) {
    res.status(400).json({ error: 'Missing eventId for idempotent webhook processing.' });
    return;
  }

  const sb = getServiceSupabase();
  const seen = await checkPersistentIdempotency(sb, `wh:${eventId}`, 24 * 3600);
  if (seen.duplicate) {
    res.status(200).json({ ok: true, deduplicated: true, eventId });
    return;
  }

  saveIdempotencyResult(`wh:${eventId}`, { accepted: true }, 24 * 3600 * 1000);
  res.status(200).json({ ok: true, deduplicated: false, eventId, receivedAt: new Date().toISOString() });
}
