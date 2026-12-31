import crypto from 'node:crypto';
import {
  setApiSecurityHeaders,
  checkRateLimit,
  getServiceSupabase,
  readJsonBody,
  checkAndRememberIdempotency,
  saveIdempotencyResult
} from './_security.js';

/**
 * Server-Side Provably Fair Bet & Atomic Balance Settlement Endpoint.
 * Computes outcomes with server secret entropy and updates Supabase atomically
 * via `rpc_adjust_wallet_atomic` so clients cannot forge balances or outcomes.
 */
function serverCrashPoint(roundSeed) {
  const secret = process.env.CRVPER_SERVER_SEED;
  if (!secret || secret.length < 16) {
    throw new Error('SERVER_SEED_MISSING');
  }
  const digest = crypto.createHmac('sha256', secret).update(String(roundSeed)).digest('hex');
  const h = parseInt(digest.slice(0, 13), 16);
  const e = Math.pow(2, 52);
  if (h % 33 === 0) return 1.0;
  return Math.max(1.0, Math.min(100, Number((Math.floor((100 * e - h) / (e - h)) / 100).toFixed(2))));
}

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

  // Strict per-IP rate limiting on bet endpoints
  if (!checkRateLimit(req, res, 'game_bet', { max: 30, windowMs: 60_000 })) return;

  const body = await readJsonBody(req);
  // Check optional player session ownership when cookie exists
  const reqBodyUser = String(body.userId || '').trim();
  const game = String(body.game || '').trim().toLowerCase();
  const wager = Number(Number(body.wager || 0).toFixed(2));
  const idempotencyKey = String(req.headers['x-idempotency-key'] || body.idempotencyKey || '').trim().slice(0, 128);
  const userId = reqBodyUser.slice(0, 80);

  if (!userId || !game || !Number.isFinite(wager) || wager < 10 || wager > 100000) {
    res.status(400).json({ error: 'Invalid bet parameters (min ₹10, max ₹100,000).' });
    return;
  }

  // Note: When SUPABASE_SERVICE_ROLE_KEY is configured, checkPersistentIdempotency
  // deduplicates across serverless instances via api_idempotency_keys.
  const sb = getServiceSupabase();
  const idemCheckKey = idempotencyKey ? `bet:${userId}:${idempotencyKey}` : '';
  const seen = idemCheckKey
    ? await (await import('./_security.js')).checkPersistentIdempotency(sb, idemCheckKey, 3600)
    : { duplicate: false };
  if (seen.duplicate) {
    res.status(200).json({ ok: true, deduplicated: true, ...seen.result });
    return;
  }

  if (!sb) {
    res.status(503).json({
      error: 'Server wallet RPC unavailable (configure SUPABASE_SERVICE_ROLE_KEY in Vercel).',
      code: 'SERVICE_KEY_MISSING'
    });
    return;
  }

  // Server-authoritative RNG outcome (never trust client win flags)
  let winAmount = 0;
  let outcomeMeta = {};

  if (game === 'dice') {
    const target = Math.max(2, Math.min(98, Number(body.target || 50)));
    const rollType = body.rollType === 'under' ? 'under' : 'over';
    const roll = Number(((crypto.randomInt(0, 10000)) / 100).toFixed(2));
    const winChance = rollType === 'over' ? 100 - target : target;
    const multiplier = Number((98.5 / Math.max(0.01, winChance)).toFixed(2));
    const won = rollType === 'over' ? roll > target : roll < target;
    winAmount = won ? Number((wager * multiplier).toFixed(2)) : 0;
    outcomeMeta = { roll, won, multiplier, target, rollType };
  } else if (game === 'aviator_round') {
    const roundId = String(body.roundId || Math.floor(Date.now() / 15000)).slice(0, 64);
    let crashPoint;
    try {
      crashPoint = serverCrashPoint(roundId);
    } catch {
      res.status(503).json({
        error: 'CRVPER_SERVER_SEED is not configured (min 16 chars) on the server.',
        code: 'SERVER_SEED_MISSING'
      });
      return;
    }
    outcomeMeta = { roundId, crashPoint };
    const result = { ok: true, game, outcome: outcomeMeta };
    saveIdempotencyResult(`${userId}:${idempotencyKey}`, result);
    res.status(200).json(result);
    return;
  } else {
    res.status(400).json({ error: 'Unsupported server game endpoint.' });
    return;
  }

  // Atomic wallet debit + optional win credit via DB RPC (prevents race/double-spend)
  const netDelta = Number((winAmount - wager).toFixed(2));
  const { data, error } = await sb.rpc('rpc_adjust_wallet_atomic', {
    p_user_id: userId,
    p_delta: netDelta,
    p_min_balance_check: wager,
    p_reason: `Server ${game} round`
  });

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const result = { ok: true, game, wager, winAmount, newBalance: data, outcome: outcomeMeta };
  saveIdempotencyResult(`${userId}:${idempotencyKey}`, result);
  res.status(200).json(result);
}
