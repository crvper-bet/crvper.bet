import {
  setApiSecurityHeaders,
  checkRateLimit,
  verifyAdminRequest,
  getServiceSupabase,
  readJsonBody,
  checkPersistentIdempotency,
  saveIdempotencyResult,
  getClientIp,
  sanitizeLogMessage
} from './_security.js';

/**
 * Server-side Admin Action Gateway.
 * Enforces HttpOnly admin session verification, idempotency, rate limits,
 * and atomic DB RPCs (requires SUPABASE_SERVICE_ROLE_KEY in Vercel).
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

  if (!checkRateLimit(req, res, 'admin_action', { max: 40, windowMs: 60_000 })) return;

  const session = verifyAdminRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Unauthorized admin session.' });
    return;
  }

  const sb = getServiceSupabase();
  const idemKey = String(req.headers['x-idempotency-key'] || '').trim().slice(0, 128);
  const seen = await checkPersistentIdempotency(sb, idemKey ? `adm:${idemKey}` : '', 86400);
  if (seen.duplicate) {
    res.status(200).json({ ok: true, deduplicated: true, ...seen.result });
    return;
  }

  if (!sb) {
    res.status(503).json({
      error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
      code: 'SERVICE_KEY_MISSING'
    });
    return;
  }

  const body = await readJsonBody(req);
  const action = String(body.action || '').trim();

  try {
    if (action === 'APPROVE_DEPOSIT') {
      const depositId = String(body.depositId || '').trim();
      if (!depositId) {
        res.status(400).json({ error: 'depositId is required.' });
        return;
      }

      const { data, error } = await sb.rpc('rpc_approve_deposit_atomic', {
        p_deposit_id: depositId,
        p_admin: session.sub || 'admin'
      });

      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }

      await sb.from('transactions').insert({
        id: `tx_aud_${Date.now()}`,
        user_id: data?.user_id || 'admin',
        type: 'BONUS',
        amount: 0,
        description: `[AUDIT] Deposit ${depositId} approved by ${session.sub} from ${getClientIp(req)}`,
        status: 'COMPLETED'
      }).catch(() => {});

      const result = { action, data };
      saveIdempotencyResult(idemKey ? `adm:${idemKey}` : '', result);
      res.status(200).json({ ok: true, ...result });
      return;
    }

    res.status(400).json({ error: 'Unsupported admin action.' });
  } catch (err) {
    console.error('[admin-action] error:', sanitizeLogMessage(err?.message));
    res.status(500).json({ error: 'Admin action could not be completed. Please try again.' });
  }
}
