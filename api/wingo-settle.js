import {
  setApiSecurityHeaders,
  checkRateLimit,
  getServiceSupabase,
  readJsonBody
} from './_security.js';
import {
  getLiveWinGoState,
  getWinGoOutcomeForRound
} from '../src/services/globalGameEngine.js';

/**
 * Server-Authoritative Idempotent WinGo Settlement Endpoint.
 * Computes exact deterministic outcomes from UTC round clocks and settles
 * overdue `pending` bets via `rpc_settle_wingo_bet` inside DB transactions.
 * Safe to invoke from background polling, app focus, or Vercel Cron.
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
      error: 'Server wallet RPC unavailable (configure SUPABASE_SERVICE_ROLE_KEY in Vercel).',
      code: 'SERVICE_KEY_MISSING'
    });
    return;
  }

  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const userId = String(body.userId || req.query?.userId || '').trim() || null;
  const specificBetId = String(body.betId || req.query?.betId || '').trim() || null;
  const nowMs = Date.now();

  try {
    let query = sb
      .from('wingo_bets')
      .select('id,user_id,duration_sec,round_number,round_id,status')
      .eq('status', 'pending')
      .order('placed_at', { ascending: true })
      .limit(100);

    if (userId) query = query.eq('user_id', userId);
    if (specificBetId) query = query.eq('id', specificBetId);

    const { data: pendingBets, error } = await query;
    if (error) {
      res.status(500).json({ ok: false, error: error.message });
      return;
    }

    const settled = [];
    const skipped = [];

    for (const bet of pendingBets || []) {
      const durationSec = Number(bet.duration_sec) || 60;
      const live = getLiveWinGoState(nowMs, durationSec);
      const betRound = Number(bet.round_number);

      // Only settle rounds that have closed and rolled over
      if (!Number.isFinite(betRound) || betRound >= live.roundNumber) {
        skipped.push({ id: bet.id, reason: 'round_open' });
        continue;
      }

      const outcome = getWinGoOutcomeForRound(betRound, durationSec);
      const { data: rpcRes, error: rpcErr } = await sb.rpc('rpc_settle_wingo_bet', {
        p_bet_id: bet.id,
        p_result_num: outcome.num,
        p_result_color: outcome.color,
        p_result_size: outcome.size,
        p_result_is_violet: outcome.isViolet
      });

      if (rpcErr) {
        skipped.push({ id: bet.id, reason: rpcErr.message });
      } else {
        settled.push({
          id: bet.id,
          alreadySettled: Boolean(rpcRes?.already_settled),
          bet: rpcRes?.bet || null,
          newBalance: rpcRes?.new_balance
        });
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
    res.status(500).json({ ok: false, error: err?.message || 'Settlement failed' });
  }
}
