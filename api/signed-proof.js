import crypto from 'node:crypto';
import {
  setApiSecurityHeaders,
  checkRateLimit,
  verifyAdminRequest,
  getSessionSecret,
  timingSafeEqualStr,
  getServiceSupabase
} from './_security.js';

/**
 * Signed / Expiring URL Endpoint for Private Deposit Screenshots & Withdrawal QRs.
 * - POST or GET (without sig): Admin session mints a short-lived HMAC-signed URL (5 min TTL).
 * - GET with ?id=...&type=...&exp=...&sig=...: Verifies expiry + HMAC signature before streaming image.
 */
function signProofParams(id, type, exp) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`proof:${type}:${id}:${exp}`)
    .digest('hex');
}

export default async function handler(req, res) {
  if (!checkRateLimit(req, res, 'signed_proof', { max: 60, windowMs: 60_000 })) return;

  const url = new URL(req.url, 'https://crvper.bet');
  const id = String(url.searchParams.get('id') || '').trim();
  const type = url.searchParams.get('type') === 'withdrawal' ? 'withdrawal' : 'deposit';
  const exp = url.searchParams.get('exp');
  const sig = url.searchParams.get('sig');

  // Case 1: Mint signed expiring proof URL (requires active Admin cookie)
  if (!sig || !exp) {
    setApiSecurityHeaders(res);
    const admin = verifyAdminRequest(req);
    if (!admin) {
      res.status(401).json({ error: 'Admin authentication required to generate signed file URLs.' });
      return;
    }
    if (!id) {
      res.status(400).json({ error: 'id is required.' });
      return;
    }
    const expiresAt = Math.floor(Date.now() / 1000) + 300; // 5 minute expiry
    const tokenSig = signProofParams(id, type, expiresAt);
    const signedUrl = `/api/signed-proof?id=${encodeURIComponent(id)}&type=${type}&exp=${expiresAt}&sig=${tokenSig}`;
    res.status(200).json({ signedUrl, expiresAt });
    return;
  }

  // Case 2: Redeem signed expiring proof URL
  const expNum = Number(exp);
  if (!id || !Number.isFinite(expNum) || Math.floor(Date.now() / 1000) > expNum) {
    setApiSecurityHeaders(res);
    res.status(403).json({ error: 'Signed URL has expired.' });
    return;
  }
  const expectedSig = signProofParams(id, type, expNum);
  if (!timingSafeEqualStr(sig, expectedSig)) {
    setApiSecurityHeaders(res);
    res.status(403).json({ error: 'Invalid signed URL signature.' });
    return;
  }

  const sb = getServiceSupabase();
  if (!sb) {
    setApiSecurityHeaders(res);
    res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY not configured on server.' });
    return;
  }

  const table = type === 'withdrawal' ? 'withdrawals' : 'deposits';
  const column = type === 'withdrawal' ? 'qr_url' : 'screenshot_url';
  const { data, error } = await sb.from(table).select(column).eq('id', id).maybeSingle();
  if (error || !data?.[column]) {
    setApiSecurityHeaders(res);
    res.status(404).json({ error: 'Private proof not found.' });
    return;
  }

  const raw = String(data[column]);
  const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    res.setHeader('Content-Type', match[1]);
    res.setHeader('Cache-Control', 'private, max-age=60, no-transform');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(Buffer.from(match[2], 'base64'));
    return;
  }

  setApiSecurityHeaders(res);
  res.status(200).json({ url: raw });
}
