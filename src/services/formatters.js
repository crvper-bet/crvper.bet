/**
 * Locale-aware currency, numeric, and date/time formatters (defaults to en-IN / INR).
 */

export function getUserLocale() {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }
  return 'en-IN';
}

export function formatCurrency(amount, { currency = 'INR', locale = 'en-IN', decimals = 2 } = {}) {
  const num = Number(amount || 0);
  const safeNum = Number.isFinite(num) ? num : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(safeNum);
  } catch {
    return `₹${safeNum.toFixed(decimals)}`;
  }
}

export function formatDateTime(value, locale = getUserLocale()) {
  if (!value) return '—';
  try {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return '—';
    return new Intl.DateTimeFormat(locale || 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(dt);
  } catch {
    return '—';
  }
}

export function formatShortDate(value, locale = getUserLocale()) {
  if (!value) return '—';
  try {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return '—';
    return new Intl.DateTimeFormat(locale || 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(dt);
  } catch {
    return '—';
  }
}

export function formatTimeAgo(value) {
  if (!value) return '';
  try {
    const diffSec = Math.floor((Date.now() - new Date(value).getTime()) / 1000);
    if (!Number.isFinite(diffSec) || diffSec < 0) return 'just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  } catch {
    return '';
  }
}
