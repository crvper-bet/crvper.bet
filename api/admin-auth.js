import {
  setApiSecurityHeaders,
  checkRateLimit,
  timingSafeEqualStr,
  signPayloadToken,
  verifyAdminRequest,
  readJsonBody,
  getClientIp
} from './_security.js';

const GENERIC_LOGIN_ERROR = 'Invalid credentials. Please verify your details and try again.';

export default async function handler(req, res) {
  setApiSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  // GET: verify active HttpOnly admin cookie
  if (req.method === 'GET') {
    const session = verifyAdminRequest(req);
    if (!session) {
      res.status(200).json({ authenticated: false, mode: 'server' });
      return;
    }
    res.status(200).json({
      authenticated: true,
      admin: session.sub,
      exp: session.exp,
      mode: 'server'
    });
    return;
  }

  // DELETE: logout and clear HttpOnly session cookie (always mirror Secure flag in production)
  if (req.method === 'DELETE') {
    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    const clearFlags = [
      'crvper_admin_session=',
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      'Max-Age=0',
      isProd ? 'Secure' : ''
    ]
      .filter(Boolean)
      .join('; ');
    res.setHeader('Set-Cookie', clearFlags);
    res.status(200).json({ authenticated: false });
    return;
  }

  // POST: authenticate admin strictly on server (never expose ADMIN_PASSWORD to client bundle)
  if (req.method === 'POST') {
    if (!checkRateLimit(req, res, 'admin_login', { max: 8, windowMs: 300_000 })) return;

    const body = await readJsonBody(req);
    const username = String(body.username || '').trim().slice(0, 64);
    const password = String(body.password || '').trim().slice(0, 128);

    const expectedUser = process.env.ADMIN_USERNAME;
    const expectedPass = process.env.ADMIN_PASSWORD;

    if (!expectedUser || !expectedPass) {
      res.status(503).json({
        error: 'Server admin authentication is not configured yet. Set ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_SESSION_SECRET in Vercel.',
        code: 'ADMIN_ENV_MISSING'
      });
      return;
    }

    const userOk = timingSafeEqualStr(username, expectedUser);
    const passOk = timingSafeEqualStr(password, expectedPass);

    if (!userOk || !passOk) {
      res.status(401).json({ error: GENERIC_LOGIN_ERROR });
      return;
    }

    const token = signPayloadToken({ sub: expectedUser, role: 'admin', ip: getClientIp(req) }, 43200);
    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    const cookieFlags = [
      `crvper_admin_session=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      'Max-Age=43200',
      isProd ? 'Secure' : ''
    ]
      .filter(Boolean)
      .join('; ');

    res.setHeader('Set-Cookie', cookieFlags);
    res.status(200).json({
      authenticated: true,
      admin: expectedUser,
      mode: 'server'
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
