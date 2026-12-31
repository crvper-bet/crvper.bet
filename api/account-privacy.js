import {
  setApiSecurityHeaders,
  checkRateLimit,
  getServiceSupabase,
  readJsonBody,
  verifyPlayerRequest,
  verifyAdminRequest,
  sanitizeLogMessage
} from './_security.js';

/**
 * Privacy Data Export & Account Deletion Request Endpoint (#32).
 * Enforces strict player ownership (or verified admin).
 * Never exposes passwords or other users' records.
 */
export default async function handler(req, res) {
  setApiSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (!checkRateLimit(req, res, 'account_privacy', { max: 10, windowMs: 300_000 })) return;

  const player = verifyPlayerRequest(req);
  const admin = verifyAdminRequest(req);
  if (!player && !admin) {
    res.status(401).json({ error: 'Please sign in to manage your data or privacy requests.' });
    return;
  }

  const sb = getServiceSupabase();
  if (!sb) {
    res.status(503).json({ error: 'Privacy service requires SUPABASE_SERVICE_ROLE_KEY on the server.' });
    return;
  }

  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const targetUserId = admin && body.userId ? String(body.userId).trim() : player?.sub;
  if (!targetUserId) {
    res.status(400).json({ error: 'Missing user identifier.' });
    return;
  }

  try {
    if (req.method === 'GET') {
      const [userRes, depRes, wthRes, txRes, betRes] = await Promise.all([
        sb.from('users').select('id,phone,wallet_balance,has_deposited,total_deposited,total_withdrawn,created_at').eq('id', targetUserId).maybeSingle(),
        sb.from('deposits').select('id,amount,utr,status,created_at').eq('user_id', targetUserId).order('created_at', { ascending: false }).limit(50),
        sb.from('withdrawals').select('id,amount,status,created_at').eq('user_id', targetUserId).order('created_at', { ascending: false }).limit(50),
        sb.from('transactions').select('id,type,amount,description,status,timestamp').eq('user_id', targetUserId).order('timestamp', { ascending: false }).limit(100),
        sb.from('wingo_bets').select('id,round_id,duration_sec,bet_type,bet_value,stake_amount,payout,status,placed_at,settled_at').eq('user_id', targetUserId).order('placed_at', { ascending: false }).limit(100)
      ]);
      res.status(200).json({
        exportedAt: new Date().toISOString(),
        account: userRes.data || null,
        deposits: depRes.data || [],
        withdrawals: wthRes.data || [],
        transactions: txRes.data || [],
        wingoBets: betRes.data || []
      });
      return;
    }

    if (req.method === 'POST' && String(body.action || '').toUpperCase() === 'DELETE_REQUEST') {
      const reqId = `prv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const { error } = await sb.from('privacy_requests').insert({
        id: reqId,
        user_id: targetUserId,
        request_type: 'DELETE',
        status: 'PENDING'
      });
      if (error) {
        console.error('[account-privacy] insert error:', sanitizeLogMessage(error.message));
        res.status(500).json({ error: 'Unable to submit deletion request right now. Please contact support.' });
        return;
      }
      res.status(201).json({
        ok: true,
        requestId: reqId,
        status: 'PENDING',
        message: 'Your account deletion request has been logged for verification.'
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported privacy request.' });
  } catch (err) {
    console.error('[account-privacy] error:', sanitizeLogMessage(err?.message));
    res.status(500).json({ error: 'Privacy service temporarily unavailable.' });
  }
}
