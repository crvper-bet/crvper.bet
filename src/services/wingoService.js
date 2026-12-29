// ═══════════════════════════════════════════════════════════════════════════
// CRVPER.BET — Pure Shared WinGo Settlement & Multiplier Math
// ───────────────────────────────────────────────────────────────────────────
// Guarantees IDENTICAL exact payout math across client UI, background settler,
// server API endpoints, and automated test suites — zero hidden deductions,
// zero rounding tricks, zero discrepancy.
// ═══════════════════════════════════════════════════════════════════════════

export function roundMoney(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(2));
}

export function getWinGoModeLabel(durationSec) {
  const sec = Number(durationSec) || 60;
  return sec < 60 ? `${sec}s` : `${sec / 60}Min`;
}

export function getWinGoPotentialMultiplier(betType, betValue) {
  const type = String(betType || '').toLowerCase();
  const val = String(betValue ?? '').toUpperCase();
  if (type === 'number') return 9;
  if (type === 'color' && val === 'VIOLET') return 4.5;
  return 2;
}

export function calculateWinGoSettlement(bet, outcome) {
  const type = String(bet?.betType ?? bet?.bet_type ?? bet?.type ?? '').toLowerCase();
  const value = String(bet?.betValue ?? bet?.bet_value ?? bet?.value ?? '').toUpperCase();
  const stakeAmount = roundMoney(bet?.stakeAmount ?? bet?.stake_amount ?? bet?.amount ?? 0);

  const resultNum = Number(outcome?.num);
  const resultColor = String(outcome?.color || '').toUpperCase();
  const resultSize = String(outcome?.size || '').toUpperCase();
  const isViolet = Boolean(outcome?.isViolet ?? outcome?.is_violet);

  let multiplier = 0;
  if (type === 'number' && value === String(resultNum)) {
    multiplier = 9;
  } else if (type === 'color' && value === resultColor) {
    multiplier = isViolet ? 1.5 : 2;
  } else if (type === 'color' && value === 'VIOLET' && isViolet) {
    multiplier = 4.5;
  } else if (type === 'size' && value === resultSize) {
    multiplier = 2;
  }

  const won = multiplier > 0;
  const payout = won ? roundMoney(stakeAmount * multiplier) : 0;

  return {
    won,
    status: won ? 'won' : 'lost',
    multiplier,
    stakeAmount,
    payout,
    resultNum,
    resultColor,
    resultSize,
    resultIsViolet: isViolet
  };
}
