import {
  setApiSecurityHeaders,
  checkRateLimit,
  getServiceSupabase,
  sanitizeLogMessage
} from './_security.js';

/**
 * Public Non-Private Configuration Endpoint (#01 Safe Caching).
 * ONLY returns public, non-user-specific configuration (min/max limits, signup bonus,
 * payee display name). NEVER includes user data, secrets, or private records.
 */
export default async function handler(req, res) {
  setApiSecurityHeaders(res);
  // Override no-store for strictly public, non-PII config only
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=300');

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!checkRateLimit(req, res, 'public_config', { max: 120, windowMs: 60_000 })) return;

  const defaults = {
    payeeName: 'SHYAM-U',
    minDeposit: 100,
    maxDeposit: 100000,
    minWithdraw: 100,
    signupBonus: 150
  };

  const sb = getServiceSupabase();
  if (!sb) {
    res.status(200).json({ ok: true, source: 'defaults', config: defaults });
    return;
  }

  try {
    const { data, error } = await sb
      .from('admin_settings')
      .select('payee_name,min_deposit,max_deposit,min_withdraw,signup_bonus,updated_at')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) {
      res.status(200).json({ ok: true, source: 'defaults', config: defaults });
      return;
    }
    res.status(200).json({
      ok: true,
      source: 'db',
      config: {
        payeeName: data.payee_name || defaults.payeeName,
        minDeposit: Number(data.min_deposit ?? defaults.minDeposit),
        maxDeposit: Number(data.max_deposit ?? defaults.maxDeposit),
        minWithdraw: Number(data.min_withdraw ?? defaults.minWithdraw),
        signupBonus: Number(data.signup_bonus ?? defaults.signupBonus),
        updatedAt: data.updated_at || null
      }
    });
  } catch (err) {
    console.warn('[public-config] fallback:', sanitizeLogMessage(err?.message));
    res.status(200).json({ ok: true, source: 'defaults', config: defaults });
  }
}
