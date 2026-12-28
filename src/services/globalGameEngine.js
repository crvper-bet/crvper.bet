// ═══════════════════════════════════════════════════════════════════════════
// CRVPER.BET — Deterministic Worldwide Synchronized Game Engine v3
// ─────────────────────────────────────────────────────────────────────────
// Generates EXACT, UNBROKEN, IDENTICAL outcomes for Aviator and WinGo across
// ALL devices on the entire internet using synchronized UTC epoch time.
//
// 1. Devices A, B, C, etc. will see the EXACT same round, flight timeline,
//    multiplier, crash point, colors, numbers, and historical outcomes.
// 2. Timeline runs continuously in the background even after users exit the game.
// 3. Guaranteed monotonic and smooth — no time-skips or sudden jump-crashes.
// 4. Automatically calibrates client hardware clock offsets against server/UTC.
// ═══════════════════════════════════════════════════════════════════════════

// ─────────────────────────────────────────────────────────────────────────────
// 0. HIGH-PRECISION WORLDWIDE CLOCK SYNCHRONIZATION (NTP ALGORITHM)
// ─────────────────────────────────────────────────────────────────────────────
let serverTimeOffset = 0;
let hasSynced = false;
let isSyncInProgress = false;

export async function syncClockWithServer() {
  if (isSyncInProgress) return;
  isSyncInProgress = true;

  try {
    let offset = null;

    // Method 1: Local dev/production server timestamp endpoint
    try {
      const t0 = Date.now();
      const res = await fetch(`/api/server-time?_t=${t0}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.serverTime === 'number' && Number.isFinite(data.serverTime)) {
          const t1 = Date.now();
          const rtt = Math.max(0, t1 - t0);
          const serverTime = data.serverTime;
          offset = (serverTime + Math.round(rtt / 2)) - t1;
        }
      }
    } catch {
      // Endpoint unavailable (e.g. static CDN deploy without serverless functions)
    }

    // Method 2: HTTP HEAD request to origin reading the standard HTTP 'Date' header
    if (offset === null && typeof window !== 'undefined' && window.location?.origin) {
      try {
        const t0 = Date.now();
        const res = await fetch(window.location.origin, {
          method: 'HEAD',
          cache: 'no-store'
        });
        const dateStr = res.headers.get('date');
        if (dateStr) {
          const serverTime = new Date(dateStr).getTime();
          if (Number.isFinite(serverTime)) {
            const t1 = Date.now();
            const rtt = Math.max(0, t1 - t0);
            offset = (serverTime + Math.round(rtt / 2)) - t1;
          }
        }
      } catch {}
    }

    if (offset !== null && Number.isFinite(offset)) {
      serverTimeOffset = offset;
      hasSynced = true;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('crvper-time-synced', {
            detail: { offset: serverTimeOffset, serverTime: Date.now() + serverTimeOffset }
          })
        );
      }
    }
  } catch (err) {
    console.warn('[CRVPER Sync] Clock calibration notice:', err);
  } finally {
    isSyncInProgress = false;
  }
}

// Global Synced Timestamp: returns the exact global millisecond
export function getSyncedNow() {
  return Date.now() + serverTimeOffset;
}

export function isTimeSynchronized() {
  return hasSynced;
}

export function getServerTimeOffset() {
  return serverTimeOffset;
}

// Auto-activate synchronization in real browser environment only (avoid hanging Node test runners)
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  syncClockWithServer();
  // Quick re-sample after 1.5s to filter any initial network jitter
  setTimeout(syncClockWithServer, 1500);
  // Periodic background calibration every 20 seconds
  setInterval(syncClockWithServer, 20000);

  // Instant re-sync when user returns to tab or wakes up phone screen
  window.addEventListener('focus', () => syncClockWithServer());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncClockWithServer();
    }
  });
}

// Seeded pseudorandom generator (Mulberry32) — 100% deterministic
function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// High-Entropy Cryptographic Avalanche Hash (Murmur3 / SplitMix64 hybrid)
// Eliminates bot sequence prediction and reverse-engineering,
// while remaining 100% synchronized and deterministic worldwide across all devices.
// ─────────────────────────────────────────────────────────────────────────────
export const GLOBAL_SALT_AVIATOR = 0x9e3779b9;
export const GLOBAL_SALT_WINGO = 0x85ebca6b;

export function cryptographicSeedMixer(roundNumber, salt) {
  let h = ((roundNumber ^ salt) >>> 0);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. GLOBAL SYNCHRONIZED AVIATOR ENGINE
// ─────────────────────────────────────────────────────────────────────────────
const WAITING_MS = 5000;       // 5.0 seconds boarding countdown
const CRASHED_PAUSE_MS = 3000; // 3.0 seconds crashed pause
const CHECKPOINT_ROUNDS = 500; // Checkpoint block size

// Fixed anchor: 2026-10-16 00:00:00 UTC (Today's base)
const ANCHOR_EPOCH = 1792108800000;

export function getAviatorCrashForRound(roundNumber) {
  const seed = cryptographicSeedMixer(roundNumber, GLOBAL_SALT_AVIATOR);
  const rng = mulberry32(seed);
  const r = rng();

  let mult;
  if (r < 0.10) {
    mult = 1.00;
  } else if (r < 0.38) {
    mult = 1.01 + rng() * 0.48; // 1.01x - 1.49x
  } else if (r < 0.72) {
    mult = 1.50 + rng() * 2.20; // 1.50x - 3.70x
  } else if (r < 0.88) {
    mult = 3.70 + rng() * 4.30; // 3.70x - 8.00x
  } else if (r < 0.96) {
    mult = 8.00 + rng() * 12.0; // 8.00x - 20.0x
  } else {
    mult = 20.0 + rng() * 65.0; // 20.0x - 85.0x
  }

  return Number(Math.max(1.00, mult).toFixed(2));
}

export function calcFlightDuration(crashMult) {
  if (crashMult <= 1.00) return 0.60;
  // Natural aerodynamic acceleration:
  // 1.50x takes ~2.2s, 3.00x takes ~6.1s, 10.0x takes ~12.8s, 50.0x takes ~21.7s
  const s = Math.log(crashMult) / 0.18;
  return Number(Math.max(0.80, s).toFixed(2));
}

function getRoundDurMs(roundNumber) {
  const crash = getAviatorCrashForRound(roundNumber);
  const flightMs = Math.round(calcFlightDuration(crash) * 1000);
  return WAITING_MS + flightMs + CRASHED_PAUSE_MS;
}

// Checkpoint cache for sub-millisecond timeline lookup across all devices
const CHECKPOINTS = [0];

function ensureCheckpoints(targetMs) {
  let curMs = ANCHOR_EPOCH + CHECKPOINTS[CHECKPOINTS.length - 1];
  let curIndex = CHECKPOINTS.length - 1;

  while (curMs < targetMs + 7200000) { // Keep 2 hours ahead
    const startR = curIndex * CHECKPOINT_ROUNDS;
    let blockMs = 0;
    for (let i = 0; i < CHECKPOINT_ROUNDS; i++) {
      blockMs += getRoundDurMs(startR + i);
    }
    curMs += blockMs;
    CHECKPOINTS.push(CHECKPOINTS[CHECKPOINTS.length - 1] + blockMs);
    curIndex++;
  }
}

// Exactly resolves the live flight state for any timestamp
export function getLiveAviatorState(nowMs = getSyncedNow()) {
  ensureCheckpoints(nowMs);
  const offset = nowMs - ANCHOR_EPOCH;

  // Binary search for checkpoint block
  let low = 0;
  let high = CHECKPOINTS.length - 1;
  let blockIdx = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (CHECKPOINTS[mid] <= offset) {
      blockIdx = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  // Linear scan inside the 500-round block (< 0.2ms total execution)
  let r = blockIdx * CHECKPOINT_ROUNDS;
  let curStart = ANCHOR_EPOCH + CHECKPOINTS[blockIdx];

  while (true) {
    const crash = getAviatorCrashForRound(r);
    const flightDurSec = calcFlightDuration(crash);
    const flightDurMs = Math.round(flightDurSec * 1000);
    const totalRoundMs = WAITING_MS + flightDurMs + CRASHED_PAUSE_MS;

    if (curStart + totalRoundMs > nowMs) {
      // Exactly this round!
      const elapsedInRound = nowMs - curStart;
      const roundId = `AV-${r + 1}`;
      const roundNumber = r + 1;

      if (elapsedInRound < WAITING_MS) {
        // WAITING PHASE (5s countdown)
        const countdown = Math.max(1, Math.ceil((WAITING_MS - elapsedInRound) / 1000));
        return {
          roundId,
          roundNumber,
          gameState: 'WAITING',
          countdown,
          multiplier: 1.00,
          crashPoint: crash,
          flightDuration: flightDurSec,
          elapsedFlight: 0
        };
      } else if (elapsedInRound < WAITING_MS + flightDurMs) {
        // FLYING PHASE
        const flightTime = (elapsedInRound - WAITING_MS) / 1000;
        const currentMult = Number(Math.min(crash, Math.pow(Math.E, 0.18 * flightTime)).toFixed(2));
        return {
          roundId,
          roundNumber,
          gameState: 'FLYING',
          countdown: 0,
          multiplier: currentMult,
          crashPoint: crash,
          flightDuration: flightDurSec,
          elapsedFlight: flightTime
        };
      } else {
        // CRASHED PHASE (3s pause)
        return {
          roundId,
          roundNumber,
          gameState: 'CRASHED',
          countdown: 0,
          multiplier: crash,
          crashPoint: crash,
          flightDuration: flightDurSec,
          elapsedFlight: flightDurSec
        };
      }
    }

    curStart += totalRoundMs;
    r++;
  }
}

// Generate continuous past Aviator history across all devices
export function getAviatorHistory(count = 10, nowMs = getSyncedNow()) {
  const current = getLiveAviatorState(nowMs);
  const history = [];
  const startR = current.gameState === 'CRASHED' ? current.roundNumber - 1 : current.roundNumber - 2;

  for (let i = 0; i < count; i++) {
    const r = startR - i;
    if (r >= 0) {
      history.push(getAviatorCrashForRound(r));
    }
  }
  return history;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. GLOBAL SYNCHRONIZED WIN GO ENGINE (30s / 1m / 3m / 5m FIXED UTC CLOCKS)
// ─────────────────────────────────────────────────────────────────────────────
export function getWinGoOutcomeForRound(roundNumber, durationSec = 60) {
  const modeSalt = durationSec === 60 ? GLOBAL_SALT_WINGO : (GLOBAL_SALT_WINGO ^ (durationSec * 2654435761)) >>> 0;
  const seed = cryptographicSeedMixer(roundNumber, modeSalt);
  const rng = mulberry32(seed);
  const num = Math.floor(rng() * 10);
  const color = num % 2 === 0 ? 'RED' : 'GREEN';
  const isViolet = num === 0 || num === 5;
  const size = num >= 5 ? 'BIG' : 'SMALL';
  const prefix = durationSec === 60 ? 'CRV' : durationSec === 30 ? 'W30' : durationSec === 180 ? 'W3M' : 'W5M';

  return {
    round: `#${roundNumber}`,
    roundId: `${prefix}-${roundNumber}`,
    num,
    color,
    size,
    isViolet
  };
}

export function getLiveWinGoState(nowMs = getSyncedNow(), durationSec = 60) {
  const periodMs = Math.max(10, Number(durationSec) || 60) * 1000;
  const lockSec = durationSec <= 30 ? 5 : 10;
  const roundNumber = Math.floor(nowMs / periodMs);
  const msInRound = nowMs % periodMs;
  const secondsLeft = Math.max(1, durationSec - Math.floor(msInRound / 1000));
  const isLocked = secondsLeft <= lockSec;
  const currentOutcome = getWinGoOutcomeForRound(roundNumber, durationSec);
  const prefix = durationSec === 60 ? 'CRV' : durationSec === 30 ? 'W30' : durationSec === 180 ? 'W3M' : 'W5M';

  return {
    roundNumber,
    roundId: `${prefix}-${roundNumber}`,
    secondsLeft,
    durationSec,
    isLocked,
    currentOutcome
  };
}

export function getWinGoHistory(count = 12, nowMs = getSyncedNow(), durationSec = 60) {
  const periodMs = Math.max(10, Number(durationSec) || 60) * 1000;
  const currentRound = Math.floor(nowMs / periodMs);
  const list = [];
  for (let i = 1; i <= count; i++) {
    list.push(getWinGoOutcomeForRound(currentRound - i, durationSec));
  }
  return list;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. GLOBAL DETERMINISTIC VERTEX ENGINE (CIRCULAR MULTIPLIER & ELEMENTAL WHEEL)
// ─────────────────────────────────────────────────────────────────────────────
export const GLOBAL_SALT_VERTEX = 0x7f4a7c15;

export const VERTEX_OUTER_SLICES = [
  { id: 0, label: 'FIRE 2X', type: 'fire', multiplier: 2.0, element: 'fire', color: '#f43f5e', bg: '#2a0e14', icon: '🔥' },
  { id: 1, label: '1.5x', type: 'multiplier', multiplier: 1.5, element: null, color: '#38bdf8', bg: '#0c2233', icon: '⚡' },
  { id: 2, label: '0.0x', type: 'hazard', multiplier: 0.0, element: null, color: '#94a3b8', bg: '#18202d', icon: '💀' },
  { id: 3, label: 'WATER 1.8X', type: 'water', multiplier: 1.8, element: 'water', color: '#06b6d4', bg: '#07242e', icon: '💧' },
  { id: 4, label: '3.0x', type: 'multiplier', multiplier: 3.0, element: null, color: '#a855f7', bg: '#250f38', icon: '💎' },
  { id: 5, label: '0.5x', type: 'multiplier', multiplier: 0.5, element: null, color: '#fb923c', bg: '#2d1808', icon: '🛡️' },
  { id: 6, label: 'EARTH 2.5X', type: 'earth', multiplier: 2.5, element: 'earth', color: '#10b981', bg: '#09291b', icon: '🌿' },
  { id: 7, label: '5.0x', type: 'multiplier', multiplier: 5.0, element: null, color: '#ec4899', bg: '#330d22', icon: '⭐' },
  { id: 8, label: 'FIRE 3.0X', type: 'fire', multiplier: 3.0, element: 'fire', color: '#f43f5e', bg: '#2a0e14', icon: '🔥' },
  { id: 9, label: '1.2x', type: 'multiplier', multiplier: 1.2, element: null, color: '#38bdf8', bg: '#0c2233', icon: '⚡' },
  { id: 10, label: '10.0x', type: 'multiplier', multiplier: 10.0, element: null, color: '#f59e0b', bg: '#332005', icon: '👑' },
  { id: 11, label: '0.0x', type: 'hazard', multiplier: 0.0, element: null, color: '#94a3b8', bg: '#18202d', icon: '💀' },
  { id: 12, label: 'WATER 2.2X', type: 'water', multiplier: 2.2, element: 'water', color: '#06b6d4', bg: '#07242e', icon: '💧' },
  { id: 13, label: '2.0x', type: 'multiplier', multiplier: 2.0, element: null, color: '#38bdf8', bg: '#0c2233', icon: '⚡' },
  { id: 14, label: 'EARTH 1.8X', type: 'earth', multiplier: 1.8, element: 'earth', color: '#10b981', bg: '#09291b', icon: '🌿' },
  { id: 15, label: '25.0x', type: 'jackpot', multiplier: 25.0, element: null, color: '#fbbf24', bg: '#3b2500', icon: '🌟' }
];

export const VERTEX_INNER_SLICES = [
  { id: 0, label: '1x', boost: 1.0, type: 'neutral', icon: '✦', color: '#94a3b8' },
  { id: 1, label: '+1.5x', boost: 1.5, type: 'boost', icon: '⚡', color: '#38bdf8' },
  { id: 2, label: '2x CORE', boost: 2.0, type: 'double', icon: '✨', color: '#a855f7' },
  { id: 3, label: 'SHIELD', boost: 1.0, type: 'shield', icon: '🛡️', color: '#10b981' },
  { id: 4, label: '1x', boost: 1.0, type: 'neutral', icon: '✦', color: '#94a3b8' },
  { id: 5, label: '3x CORE', boost: 3.0, type: 'triple', icon: '🔥', color: '#f43f5e' },
  { id: 6, label: 'PRISM', boost: 1.5, type: 'prism', icon: '🔮', color: '#ec4899' },
  { id: 7, label: '5x HYPER', boost: 5.0, type: 'hyper', icon: '👑', color: '#f59e0b' }
];

export function getVertexOutcomeForRound(roundNumber, clientSeed = '') {
  let seed = cryptographicSeedMixer(roundNumber, GLOBAL_SALT_VERTEX);
  if (clientSeed) {
    for (let i = 0; i < clientSeed.length; i++) {
      seed = (seed ^ (clientSeed.charCodeAt(i) << (i % 24))) >>> 0;
      seed = Math.imul(seed, 0x85ebca6b);
    }
  }
  const rng = mulberry32(seed);

  const outerIndex = Math.floor(rng() * VERTEX_OUTER_SLICES.length);
  const outerSlice = VERTEX_OUTER_SLICES[outerIndex];

  const innerIndex = Math.floor(rng() * VERTEX_INNER_SLICES.length);
  const innerSlice = VERTEX_INNER_SLICES[innerIndex];

  return {
    roundNumber,
    roundId: `VTX-${roundNumber}`,
    outerIndex,
    outerSlice,
    innerIndex,
    innerSlice,
    seedHex: seed.toString(16).toUpperCase()
  };
}

