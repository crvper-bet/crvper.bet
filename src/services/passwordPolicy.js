// ═══════════════════════════════════════════════════════════════════════════
// CRVPER.BET — Shared Registration & Password Change Policy
// ───────────────────────────────────────────────────────────────────────────
// Exact rules:
//   1. Minimum 8 characters
//   2. At least 1 letter (a-z or A-Z)
//   3. At least 2 digits (0-9)
//   4. Not all identical characters (e.g. "11111111" or "aaaaaaaa")
//
// Combined regex:
//   /^(?=.*[A-Za-z])(?=(?:.*\d){2,})(?!^(.)\1+$).{8,}$/
// ═══════════════════════════════════════════════════════════════════════════

export const PASSWORD_POLICY_REGEX = /^(?=.*[A-Za-z])(?=(?:.*\d){2,})(?!^(.)\1+$).{8,}$/;

export function getPasswordChecks(password) {
  const pwd = String(password ?? '');
  const minLength = pwd.length >= 8;
  const hasLetter = /[A-Za-z]/.test(pwd);
  const hasTwoDigits = (pwd.match(/\d/g) || []).length >= 2;
  const notAllSame = pwd.length > 0 && !/^(.)\1+$/.test(pwd);

  return {
    minLength,
    hasLetter,
    hasTwoDigits,
    notAllSame,
    valid: minLength && hasLetter && hasTwoDigits && notAllSame
  };
}

export function validateNewPassword(password) {
  const pwd = String(password ?? '');
  const checks = getPasswordChecks(pwd);

  if (!checks.minLength) {
    return { ok: false, checks, error: 'Password must be at least 8 characters long.' };
  }
  if (!checks.hasLetter) {
    return { ok: false, checks, error: 'Password must include at least 1 letter (a-z or A-Z).' };
  }
  if (!checks.hasTwoDigits) {
    return { ok: false, checks, error: 'Password must include at least 2 numbers (0-9).' };
  }
  if (!checks.notAllSame) {
    return { ok: false, checks, error: 'Password cannot be all identical characters (e.g. 11111111).' };
  }
  return { ok: true, checks, error: '' };
}
