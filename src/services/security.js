/**
 * CRVPER Frontend & Shared Security Utilities
 * Covers: input sanitization, enumeration-safe auth errors, SSRF URL allowlists,
 * Web Crypto field-level encryption for local PII/drafts, client brute-force rate limiting,
 * and device session tracking/revocation.
 */

export const GENERIC_AUTH_ERROR = 'Invalid credentials. Please verify your details and try again.';

const RATE_LIMIT_KEY = 'crvper_rate_limits_v1';
const DEVICE_SESSIONS_KEY = 'crvper_device_sessions_v1';
const CURRENT_SESSION_ID_KEY = 'crvper_current_session_id_v1';

function getStorage() {
  return globalThis.localStorage ?? (typeof window !== 'undefined' ? window.localStorage : null);
}

// ── Input Sanitization ────────────────────────────────────────────────────────

export function sanitizeText(value, maxLength = 300) {
  return String(value ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizePhone(phone) {
  return String(phone ?? '').replace(/\D/g, '').trim().slice(0, 15);
}

export function sanitizeUtr(utr) {
  return String(utr ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 35);
}

export function maskPhone(phone) {
  const clean = sanitizePhone(phone);
  if (clean.length < 4) return '••••';
  return `${clean.slice(0, 2)}••••••${clean.slice(-2)}`;
}

/**
 * Strip raw passwords before caching user/promoter objects in browser storage.
 */
export function scrubSensitiveRecord(record) {
  if (!record || typeof record !== 'object') return record;
  const copy = { ...record };
  if ('password' in copy) {
    copy.password = '[PROTECTED]';
  }
  return copy;
}

// ── SSRF & Egress URL Allowlist Protection ────────────────────────────────────

const DEFAULT_ALLOWED_HOSTS = new Set([
  'kxckzzuhdjptcdtvecwy.supabase.co',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

function isPrivateOrBlockedHostname(hostname) {
  const host = String(hostname || '').toLowerCase().trim();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '169.254.169.254'
  ) {
    return true;
  }

  // Block private IPv4 literals (10/8, 127/8, 169.254/16, 172.16-31/12, 192.168/16, 100.64/10)
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  return false;
}

export function assertSafeOutboundUrl(rawUrl, extraAllowedHosts = []) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new Error('Blocked invalid URL.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Blocked URL containing embedded credentials.');
  }

  const isLocalDevHost = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (parsed.protocol !== 'https:' && !(isLocalDevHost && parsed.protocol === 'http:')) {
    throw new Error(`Blocked insecure protocol "${parsed.protocol}" for outbound request.`);
  }

  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    throw new Error(`SSRF Guard: blocked private/internal host "${parsed.hostname}".`);
  }

  const allowed = new Set(DEFAULT_ALLOWED_HOSTS);
  if (typeof window !== 'undefined' && window.location?.hostname) {
    allowed.add(window.location.hostname.toLowerCase());
  }
  for (const h of extraAllowedHosts) {
    if (h) allowed.add(String(h).toLowerCase());
  }
  const envUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || '';
  if (envUrl) {
    try {
      allowed.add(new URL(envUrl).hostname.toLowerCase());
    } catch {}
  }

  const hostLower = parsed.hostname.toLowerCase();
  const isAllowed = allowed.has(hostLower) || hostLower.endsWith('.supabase.co') || hostLower.endsWith('.vercel.app');
  if (!isAllowed) {
    throw new Error(`Egress Guard: host "${parsed.hostname}" is not in the outbound allowlist.`);
  }

  return parsed.toString();
}

// ── Client-Side Brute-Force & Abuse Rate Limiting ─────────────────────────────

function readRateLimitMap() {
  const ls = getStorage();
  if (!ls) return {};
  try {
    return JSON.parse(ls.getItem(RATE_LIMIT_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeRateLimitMap(map) {
  const ls = getStorage();
  if (!ls) return;
  try {
    ls.setItem(RATE_LIMIT_KEY, JSON.stringify(map));
  } catch {}
}

export function assertRateLimitAllowed(bucketKey, { maxAttempts = 5, windowMs = 60_000, lockMs = 120_000 } = {}) {
  const map = readRateLimitMap();
  const now = Date.now();
  const entry = map[bucketKey];
  if (!entry) return;

  if (entry.lockedUntil && now < entry.lockedUntil) {
    const waitSec = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
    throw new Error(`Too many attempts. Please wait ${waitSec}s before trying again.`);
  }

  const recent = (entry.attempts || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxAttempts) {
    map[bucketKey] = { attempts: recent, lockedUntil: now + lockMs };
    writeRateLimitMap(map);
    const waitSec = Math.ceil(lockMs / 1000);
    throw new Error(`Too many attempts. Please wait ${waitSec}s before trying again.`);
  }
}

export function recordRateLimitAttempt(bucketKey, { maxAttempts = 5, windowMs = 60_000, lockMs = 120_000 } = {}) {
  const map = readRateLimitMap();
  const now = Date.now();
  const prev = map[bucketKey] || { attempts: [], lockedUntil: 0 };
  const attempts = [...(prev.attempts || []).filter((ts) => now - ts < windowMs), now];
  const lockedUntil = attempts.length >= maxAttempts ? now + lockMs : 0;
  map[bucketKey] = { attempts, lockedUntil };
  writeRateLimitMap(map);
}

export function clearRateLimit(bucketKey) {
  const map = readRateLimitMap();
  if (map[bucketKey]) {
    delete map[bucketKey];
    writeRateLimitMap(map);
  }
}

// ── Field-Level Encryption (Web Crypto AES-GCM for local drafts/PII) ──────────

async function getBrowserDeviceKey() {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const ls = getStorage();
  let seed = '';
  try {
    seed = ls?.getItem('crvper_device_salt_v1') || '';
    if (!seed) {
      const rand = new Uint8Array(16);
      crypto.getRandomValues(rand);
      seed = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
      ls?.setItem('crvper_device_salt_v1', seed);
    }
  } catch {
    seed = 'crvper-session-ephemeral';
  }
  const encoded = new TextEncoder().encode(`crvper:${seed}`);
  const hash = await crypto.subtle.digest('SHA-256', encoded);
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptSensitiveField(plainText) {
  const str = String(plainText ?? '');
  if (!str) return '';
  try {
    const key = await getBrowserDeviceKey();
    if (!key) return str;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(str)
    );
    const ivHex = Array.from(iv, (b) => b.toString(16).padStart(2, '0')).join('');
    const bytes = new Uint8Array(cipher);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `enc_v1:${ivHex}:${btoa(bin)}`;
  } catch {
    return str;
  }
}

export async function decryptSensitiveField(cipherText) {
  const str = String(cipherText ?? '');
  if (!str.startsWith('enc_v1:')) return str;
  try {
    const parts = str.split(':');
    if (parts.length !== 3) return '';
    const iv = new Uint8Array(parts[1].match(/.{1,2}/g).map((h) => parseInt(h, 16)));
    const bin = atob(parts[2]);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const key = await getBrowserDeviceKey();
    if (!key) return '';
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, buf);
    return new TextDecoder().decode(plain);
  } catch {
    return '';
  }
}

// ── Device Sessions & Remote Revocation ───────────────────────────────────────

export function detectDeviceSummary() {
  if (typeof navigator === 'undefined') return 'Server / Test Runner';
  const ua = navigator.userAgent || '';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
    ? 'Chrome'
    : /Safari/i.test(ua)
    ? 'Safari'
    : /Firefox/i.test(ua)
    ? 'Firefox'
    : 'Browser';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Device';
  return `${browser} on ${os}`;
}

export function getCurrentSessionId() {
  const ls = getStorage();
  if (!ls) return null;
  return ls.getItem(CURRENT_SESSION_ID_KEY);
}

export function registerDeviceSession(userId, role = 'player') {
  const ls = getStorage();
  if (!ls || !userId) return null;
  const sessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const entry = {
    sessionId,
    userId: String(userId),
    role,
    device: detectDeviceSummary(),
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    revoked: false
  };
  try {
    const existing = JSON.parse(ls.getItem(DEVICE_SESSIONS_KEY) || '[]');
    const filtered = (Array.isArray(existing) ? existing : []).filter(
      (s) => s && !s.revoked && Date.now() - new Date(s.createdAt).getTime() < 30 * 86400 * 1000
    );
    filtered.unshift(entry);
    ls.setItem(DEVICE_SESSIONS_KEY, JSON.stringify(filtered.slice(0, 20)));
    ls.setItem(CURRENT_SESSION_ID_KEY, sessionId);
  } catch {}
  return entry;
}

export function getDeviceSessions(userId) {
  const ls = getStorage();
  if (!ls || !userId) return [];
  try {
    const list = JSON.parse(ls.getItem(DEVICE_SESSIONS_KEY) || '[]');
    return (Array.isArray(list) ? list : []).filter(
      (s) => s && String(s.userId) === String(userId) && !s.revoked
    );
  } catch {
    return [];
  }
}

export function revokeDeviceSession(userId, sessionId) {
  const ls = getStorage();
  if (!ls) return false;
  try {
    const list = JSON.parse(ls.getItem(DEVICE_SESSIONS_KEY) || '[]');
    const next = (Array.isArray(list) ? list : []).map((s) =>
      s && String(s.userId) === String(userId) && s.sessionId === sessionId
        ? { ...s, revoked: true, revokedAt: new Date().toISOString() }
        : s
    );
    ls.setItem(DEVICE_SESSIONS_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('crvper_session_revoked', { detail: { userId, sessionId } }));
    }
    return true;
  } catch {
    return false;
  }
}

export function revokeOtherDeviceSessions(userId) {
  const ls = getStorage();
  if (!ls) return 0;
  const currentId = getCurrentSessionId();
  let count = 0;
  try {
    const list = JSON.parse(ls.getItem(DEVICE_SESSIONS_KEY) || '[]');
    const next = (Array.isArray(list) ? list : []).map((s) => {
      if (s && String(s.userId) === String(userId) && !s.revoked && s.sessionId !== currentId) {
        count++;
        return { ...s, revoked: true, revokedAt: new Date().toISOString() };
      }
      return s;
    });
    ls.setItem(DEVICE_SESSIONS_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('crvper_session_revoked', { detail: { userId, keepSessionId: currentId } })
      );
    }
  } catch {}
  return count;
}
