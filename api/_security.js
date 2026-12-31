import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

// Note: In-memory sliding window protects individual warm serverless instances;
// pair with Cloudflare / Vercel Edge Firewall / Upstash Redis for global DDoS mitigation.
const _rateStore = new Map();
const _idempotencyStore = new Map();

export function setApiSecurityHeaders(res, { allowOrigin = null } = {}) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  if (allowOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
}

export function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || '';
  return String(fwd).split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(req, res, bucket, { max = 60, windowMs = 60_000 } = {}) {
  const key = `${bucket}:${getClientIp(req)}`;
  const now = Date.now();
  const prev = _rateStore.get(key) || [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= max) {
    const retrySec = Math.max(1, Math.ceil((windowMs - (now - active[0])) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    res.status(429).json({
      error: `Too many requests. Please retry after ${retrySec}s.`,
      code: 'RATE_LIMITED'
    });
    return false;
  }
  active.push(now);
  _rateStore.set(key, active);
  return true;
}

export function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) {
    // Burn equal time before returning false
    crypto.timingSafeEqual(Buffer.alloc(32), Buffer.alloc(32));
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getSessionSecret() {
  const explicit = process.env.ADMIN_SESSION_SECRET;
  if (explicit && explicit.length >= 16) return explicit;
  // Ephemeral fallback avoids predictable static secrets if env var is missing
  if (!globalThis.__crvperEphemeralSecret) {
    globalThis.__crvperEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__crvperEphemeralSecret;
}

export function signPayloadToken(payloadObj, ttlSeconds = 43200) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'CRVPER' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      ...payloadObj,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + ttlSeconds
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyPayloadToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${header}.${body}`)
    .digest('base64url');
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed.exp || Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const raw = String(req.headers?.cookie || '');
  const out = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

export function verifyAdminRequest(req) {
  const cookies = parseCookies(req);
  const cookieToken = cookies.crvper_admin_session;
  const parsed = verifyPayloadToken(cookieToken);
  if (parsed && parsed.role === 'admin') return parsed;

  // Optional Bearer token for internal service-to-service tools
  const auth = String(req.headers?.authorization || '');
  if (auth.startsWith('Bearer ')) {
    const bearer = verifyPayloadToken(auth.slice(7).trim());
    if (bearer && bearer.role === 'admin') return bearer;
  }
  return null;
}

/**
 * Service-to-service HMAC + optional mTLS forwarded client certificate verifier.
 */
export function verifyServiceAuth(req) {
  const serviceSecret = process.env.INTERNAL_SERVICE_SECRET;
  if (!serviceSecret) return { ok: false, reason: 'INTERNAL_SERVICE_SECRET not configured' };

  const token = String(req.headers?.['x-crvper-service-signature'] || '');
  const ts = Number(req.headers?.['x-crvper-timestamp'] || 0);
  if (!token || !ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
    return { ok: false, reason: 'Expired or missing service timestamp' };
  }

  // If behind Cloudflare mTLS / Envoy, verify client cert header when enforced
  if (process.env.REQUIRE_MTLS === 'true') {
    const verifyHdr = String(req.headers?.['x-ssl-client-verify'] || req.headers?.['cf-client-cert-verify'] || '').toUpperCase();
    if (verifyHdr !== 'SUCCESS') {
      return { ok: false, reason: 'mTLS client certificate verification failed' };
    }
  }

  const expected = crypto.createHmac('sha256', serviceSecret).update(String(ts)).digest('hex');
  return timingSafeEqualStr(token, expected)
    ? { ok: true }
    : { ok: false, reason: 'Invalid service HMAC signature' };
}

/**
 * Server-side SSRF URL allowlist validator before any outbound fetch/webhook.
 */
export function assertServerSafeUrl(rawUrl, allowedHosts = []) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new Error('Invalid outbound URL.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('Only clean HTTPS URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
  ) {
    throw new Error('SSRF protection: private or metadata network target blocked.');
  }
  const defaultAllowed = ['supabase.co'];
  const combined = [...defaultAllowed, ...allowedHosts.map((h) => String(h).toLowerCase())];
  const ok = combined.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  if (!ok) {
    throw new Error(`Egress allowlist blocked host: ${host}`);
  }
  return parsed.toString();
}

export function checkAndRememberIdempotency(key, ttlMs = 300_000) {
  if (!key) return { duplicate: false };
  const now = Date.now();
  const existing = _idempotencyStore.get(key);
  if (existing && now < existing.expiresAt) {
    return { duplicate: true, result: existing.result };
  }
  return { duplicate: false };
}

export function saveIdempotencyResult(key, result, ttlMs = 300_000) {
  if (!key) return;
  _idempotencyStore.set(key, { result, expiresAt: Date.now() + ttlMs });
}

export function getServiceSupabase() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init = {}) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error('Upstream DB timeout')), 12_000);
        return fetch(input, { ...init, signal: init.signal || controller.signal }).finally(() => clearTimeout(timer));
      }
    }
  });
}

export function hashPasswordScrypt(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPasswordScrypt(plain, stored) {
  const s = String(stored || '');
  if (s.startsWith('scrypt$')) {
    const [, salt, expectedHex] = s.split('$');
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(String(plain), salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  // Legacy plaintext compatibility check (auto-upgraded to scrypt on successful login)
  return timingSafeEqualStr(plain, s);
}

export function verifyPlayerRequest(req) {
  const cookies = parseCookies(req);
  const token = cookies.crvper_player_session;
  const parsed = verifyPayloadToken(token);
  if (parsed && parsed.role === 'player' && parsed.sub) return parsed;
  const auth = String(req.headers?.authorization || '');
  if (auth.startsWith('Bearer ')) {
    const bearer = verifyPayloadToken(auth.slice(7).trim());
    if (bearer && bearer.role === 'player' && bearer.sub) return bearer;
  }
  return null;
}

export function buildSessionCookie(name, value, maxAgeSeconds = 604800) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  return [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
    isProd ? 'Secure' : ''
  ]
    .filter(Boolean)
    .join('; ');
}

export function checkRateLimitByKey(bucket, subjectKey, { max = 6, windowMs = 300_000 } = {}) {
  const key = `${bucket}:${String(subjectKey || 'anon').slice(0, 80)}`;
  const now = Date.now();
  const prev = _rateStore.get(key) || [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= max) {
    return { allowed: false, retrySec: Math.max(1, Math.ceil((windowMs - (now - active[0])) / 1000)) };
  }
  active.push(now);
  _rateStore.set(key, active);
  return { allowed: true, remaining: max - active.length };
}

export async function checkPersistentIdempotency(sb, key, ttlSeconds = 86400) {
  if (!key) return { duplicate: false };
  const mem = checkAndRememberIdempotency(key, ttlSeconds * 1000);
  if (mem.duplicate) return mem;
  if (!sb) return { duplicate: false };
  try {
    const { data, error } = await sb.rpc('rpc_consume_idempotency_key', {
      p_key: key,
      p_ttl_seconds: ttlSeconds
    });
    if (!error && data?.duplicate) {
      return { duplicate: true, result: data.result || {} };
    }
  } catch {
    // Fallback to in-memory store until supabase-migration-security-lockdown.sql is applied
  }
  return { duplicate: false };
}

export async function withSafeRetry(fn, { retries = 2, baseDelayMs = 200 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        const wait = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 80);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  }
  throw lastErr;
}

export function sanitizeLogMessage(msg) {
  return String(msg || '')
    .replace(/\b\d{10,15}\b/g, '[REDACTED_PHONE]')
    .replace(/scrypt\$[a-f0-9]+\$[a-f0-9]+/gi, '[REDACTED_HASH]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .slice(0, 300);
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve) => {
    let raw = '';
    req.on?.('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) raw = raw.slice(0, 1024 * 1024);
    });
    req.on?.('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    if (!req.on) resolve({});
  });
}
