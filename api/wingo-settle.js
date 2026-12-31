import {
  setApiSecurityHeaders,
  checkRateLimit,
  getServiceSupabase,
  readJsonBody,
  verifyAdminRequest,
  verifyPlayerRequest,
  verifyServiceAuth,
  withSafeRetry,
  sanitizeLogMessage
} from './_security.js';
import {
  getLiveWinGoState,
  getWinGoOutcomeForRound
} from '../src/services/globalGameEngine.js';

/**
 * Server-Authoritative Idempotent WinGo Settlement Endpoint.
 * - Enforces ownership/auth when settling a specific user's bets if configured.
 * - Settles due pending bets in bounded parallel batches (eliminates sequential N+1 loop).
 * - Uses retry/backoff for transient DB errors (safe because rpc_settle_wingo_bet is strictly idempotent).
 */
export default async function handler(req, res) {
  setApiSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!checkRateLimit(req, res, 'wingo_settle', { max: 60, windowMs: 60_000 })) return;

  const sb = getServiceSupabase();
  if (!sb) {
    res.status(503).json({
      ok: false,
      error: 'Settlement service is temporarily unavailable.',
      code: 'SERVICE_KEY_MISSING'
    });
    return;
  }

  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const requestedUserId = String(body.userId || req.query?.userId || '').trim().slice(0, 80) || null;
  const specificBetId = String(body.betId || req.query?.betId || '').trim().slice(0, 80) || null;

  // Ownership check: if caller holds a player session cookie, scope strictly to their own userId
  const adminSession = verifyAdminRequest(req);
  const serviceAuth = verifyServiceAuth(req);
  const playerSession = verifyPlayerRequest(req);
  const isPrivileged = Boolean(adminSession || serviceAuth?.ok);

  if (requestedUserId && playerSession && !isPrivileged && playerSession.sub !== requestedUserId) {
    res.status(403).json({ ok: false, error: 'Forbidden: cannot settle another user\'s bets.' });
    return;
  }

  const userId = isPrivileged ? requestedUserId : (playerSession?.sub || requestedUserId);
  const nowMs = Date.now();

  try {
    let query = sb
      .from('wingo_bets')
      .select('id,user_id,duration_sec,round_number,round_id,status')
      .eq('status', 'pending')
      .order('placed_at', { ascending: true })
      .limit(50);

    if (userId) query = query.eq('user_id', userId);
    if (specificBetId) query = query.eq('id', specificBetId);

    const { data: pendingBets, error } = await query;
    if (error) {
      console.error('[wingo-settle] query error:', sanitizeLogMessage(error.message));
      res.status(500).json({ ok: false, error: 'Unable to load pending rounds right now.' });
      return;
    }

    const dueBets = [];
    const skipped = [];

    for (const bet of pendingBets || []) {
      const durationSec = Number(bet.duration_sec) || 60;
      const live = getLiveWinGoState(nowMs, durationSec);
      const betRound = Number(bet.round_number);
      if (!Number.isFinite(betRound) || betRound >= live.roundNumber) {
        skipped.push({ id: bet.id, reason: 'round_open' });
      } else {
        dueBets.push({ bet, durationSec, betRound });
      }
    }

    // Bounded batch parallelism (5 at a time) eliminates sequential N+1 latency without exhausting DB pool
    const settled = [];
    const BATCH_SIZE = 5;
    for (let i = 0; i < dueBets.length; i += BATCH_SIZE) {
      const chunk = dueBets.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        chunk.map(({ bet, durationSec, betRound }) => {
          const outcome = getWinGoOutcomeForRound(betRound, durationSec);
          return withSafeRetry(
            () =>
              sb.rpc('rpc_settle_wingo_bet', {
                p_bet_id: bet.id,
                p_result_num: outcome.num,
                p_result_color: outcome.color,
                p_result_size: outcome.size,
                p_result_is_violet: outcome.isViolet
              }),
            { retries: 2, baseDelayMs: 180 }
          ).then((r) => ({ bet, r }));
        })
      );

      for (const item of results) {
        if (item.status === 'rejected') {
          skipped.push({ reason: 'settlement_retry_exhausted' });
          continue;
        }
        const { bet, r } = item.value;
        if (r.error) {
          skipped.push({ id: bet.id, reason: 'rpc_error' });
        } else {
          settled.push({
            id: bet.id,
            alreadySettled: Boolean(r.data?.already_settled),
            bet: r.data?.bet || null,
            newBalance: r.data?.new_balance
          });
        }
      }
    }

    res.status(200).json({
      ok: true,
      serverTime: nowMs,
      checked: (pendingBets || []).length,
      settledCount: settled.filter((s) => !s.alreadySettled).length,
      settled,
      skipped
    });
  } catch (err) {
    console.error('[wingo-settle] error:', sanitizeLogMessage(err?.message));
    res.status(500).json({ ok: false, error: 'Settlement failed. Please try again.' });
  }
}
