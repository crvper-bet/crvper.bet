/**
 * Human-readable error message normalizer (#10).
 * Translates raw database, network, HTTP, and constraint errors into
 * clear, actionable user-facing messages with zero stack traces or SQL leaks.
 */
export function toUserFriendlyError(err, fallback = 'Something went wrong. Please try again in a moment.') {
  const raw = String(err?.message || err || '').trim();
  if (!raw) return fallback;

  const lower = raw.toLowerCase();

  if (lower.includes('networkerror') || lower.includes('failed to fetch') || lower.includes('timed out') || lower.includes('aborted')) {
    return 'Connection lost or timed out. Please check your internet and tap retry.';
  }
  if (lower.includes('duplicate key') || lower.includes('unique constraint') || lower.includes('already exists')) {
    return 'This record already exists. Please refresh to see the latest status.';
  }
  if (lower.includes('schema cache') || lower.includes('does not exist') || lower.includes('pgrst')) {
    return 'This feature is currently syncing with the server. Please try again shortly.';
  }
  if (lower.includes('jwt') || lower.includes('unauthorized') || lower.includes('401')) {
    return 'Your session has expired. Please sign in again to continue.';
  }
  if (lower.includes('forbidden') || lower.includes('403') || lower.includes('permission denied')) {
    return 'You do not have permission to perform this action.';
  }
  if (lower.includes('too many') || lower.includes('429') || lower.includes('rate limit')) {
    return raw; // Already human-friendly with retry seconds
  }
  if (lower.includes('insufficient') || lower.includes('minimum') || lower.includes('wager') || lower.includes('invalid credentials')) {
    return raw; // Already tailored user guidance
  }
  if (lower.includes('syntax error') || lower.includes('undefined') || lower.includes('null is not') || lower.includes('stack')) {
    return fallback;
  }

  return raw.length > 180 ? fallback : raw;
}
