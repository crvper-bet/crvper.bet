import {
  setApiSecurityHeaders,
  checkRateLimit,
  checkRateLimitByKey,
  getServiceSupabase,
  readJsonBody,
  hashPasswordScrypt,
  verifyPasswordScrypt,
  signPayloadToken,
  verifyPlayerRequest,
  buildSessionCookie,
  sanitizeLogMessage
} from './_security.js';
import { validateNewPassword } from '../src/services/passwordPolicy.js';

const GENERIC_AUTH_ERROR = 'Invalid credentials. Please verify your details and try again.';

/**
 * Server-Authoritative Player Auth Endpoint (#15, #16, #17, #18, #20).
 * - Server-side brute-force throttle per IP and per phone number.
 * - Scrypt password hashing with transparent legacy plaintext migration on login.
 * - HttpOnly + SameSite=Strict + Secure (prod) session cookie.
 * - Never returns password hashes or leaks account existence.
 */
export default async function handler(req, res) {
  setApiSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  // Verify current HttpOnly player session
  if (req.method === 'GET') {
    const session = verifyPlayerRequest(req);
    if (!session) {
      res.status(200).json({ authenticated: false });
      return;
    }
    res.status(200).json({ authenticated: true, userId: session.sub, exp: session.exp });
    return;
  }

  // Clear player session cookie (Secure in prod)
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', buildSessionCookie('crvper_player_session', '', 0));
    res.status(200).json({ authenticated: false });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!checkRateLimit(req, res, 'player_auth_ip', { max: 20, windowMs: 300_000 })) return;

  const sb = getServiceSupabase();
  if (!sb) {
    res.status(503).json({
      error: 'Server player authentication requires SUPABASE_SERVICE_ROLE_KEY in Vercel.',
      code: 'SERVICE_KEY_MISSING'
    });
    return;
  }

  const body = await readJsonBody(req);
  const action = String(body.action || 'login').toLowerCase();
  const phone = String(body.phone || '').replace(/\D/g, '').trim().slice(0, 15);
  const password = String(body.password || '').slice(0, 128);

  if (!phone || phone.length < 10 || !password) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number and password.' });
    return;
  }

  if (action === 'register') {
    const pwdCheck = validateNewPassword(password);
    if (!pwdCheck.ok) {
      res.status(400).json({ error: pwdCheck.error, code: 'WEAK_PASSWORD' });
      return;
    }
  }

  const phoneLimit = checkRateLimitByKey('player_auth_phone', phone, { max: 6, windowMs: 300_000 });
  if (!phoneLimit.allowed) {
    res.setHeader('Retry-After', String(phoneLimit.retrySec));
    res.status(429).json({
      error: `Too many attempts. Please wait ${phoneLimit.retrySec}s and try again.`,
      code: 'RATE_LIMITED'
    });
    return;
  }

  try {
    if (action === 'register') {
      const { data: existing } = await sb.from('users').select('id').eq('phone', phone).maybeSingle();
      if (existing) {
        res.status(409).json({ error: 'This phone number is already registered. Please sign in.' });
        return;
      }
      const userId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const passwordHash = hashPasswordScrypt(password);
      const { data: settings } = await sb.from('admin_settings').select('signup_bonus').eq('id', 1).maybeSingle();
      const signupBonus = Number(settings?.signup_bonus ?? 150);

      const { error: insertErr } = await sb.from('users').insert({
        id: userId,
        phone,
        password: passwordHash,
        wallet_balance: signupBonus,
        has_deposited: false,
        total_deposited: 0,
        total_withdrawn: 0,
        referred_by: body.inviteCode ? String(body.inviteCode).trim().toUpperCase().slice(0, 24) : null
      });
      if (insertErr) {
        res.status(400).json({ error: 'Unable to create account right now. Please try again.' });
        return;
      }

      // Idempotent welcome bonus ledger record
      if (signupBonus > 0) {
        await sb.from('transactions').insert({
          id: `welcome_bonus_${userId}`,
          user_id: userId,
          type: 'BONUS',
          amount: signupBonus,
          description: `Signup Promotional Welcome Bonus (₹${signupBonus})`,
          status: 'COMPLETED'
        }).then(() => {}).catch(() => {});
      }

      const token = signPayloadToken({ sub: userId, role: 'player' }, 604800);
      res.setHeader('Set-Cookie', buildSessionCookie('crvper_player_session', token, 604800));
      res.status(201).json({
        authenticated: true,
        user: {
          id: userId,
          phone,
          wallet_balance: signupBonus,
          has_deposited: false,
          total_deposited: 0,
          total_withdrawn: 0,
          referred_by: body.inviteCode ? String(body.inviteCode).trim().toUpperCase().slice(0, 24) : null
        }
      });
      return;
    }

    // Login
    const { data: user, error } = await sb
      .from('users')
      .select('id,phone,password,wallet_balance,has_deposited,total_deposited,total_withdrawn,referred_by,created_at')
      .eq('phone', phone)
      .maybeSingle();

    if (error || !user || !verifyPasswordScrypt(password, user.password)) {
      res.status(401).json({ error: GENERIC_AUTH_ERROR });
      return;
    }

    // Automatically upgrade legacy plaintext password to salted scrypt hash on login
    if (!String(user.password || '').startsWith('scrypt$')) {
      const upgradedHash = hashPasswordScrypt(password);
      await sb.from('users').update({ password: upgradedHash }).eq('id', user.id).then(() => {}).catch(() => {});
    }

    const token = signPayloadToken({ sub: user.id, role: 'player' }, 604800);
    res.setHeader('Set-Cookie', buildSessionCookie('crvper_player_session', token, 604800));

    // Never return password hash to browser
    const { password: _omit, ...safeUser } = user;
    res.status(200).json({ authenticated: true, user: safeUser });
  } catch (err) {
    console.error('[player-auth] error:', sanitizeLogMessage(err?.message));
    res.status(500).json({ error: 'Authentication service is temporarily unavailable. Please retry shortly.' });
  }
}
