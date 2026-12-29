// ═══════════════════════════════════════════════════════════════════════════
// CRVPER.BET — Persistent Route-Independent WinGo Background Settler
// ───────────────────────────────────────────────────────────────────────────
// Runs globally inside App.jsx so leaving WinGo (to Home, Wallet, Activity,
// Account, Deposit, or another game) NEVER drops, cancels, or pauses a placed
// bet. Reconciles overdue bets on:
//   - app mount & login
//   - 1-second lightweight tick (no-op when no pending bets exist)
//   - window focus / visibilitychange (returning to tab or waking phone)
//   - cross-tab localStorage updates
// Also requests server-side idempotent settlement via /api/wingo-settle when
// online so Supabase stays authoritative.
// ═══════════════════════════════════════════════════════════════════════════

import { storage } from './storage.js';
import { getSyncedNow } from './globalGameEngine.js';

class WinGoBackgroundSettler {
  constructor() {
    this._timer = null;
    this._running = false;
    this._listenersBound = false;
    this._lastServerSyncAt = 0;
  }

  start() {
    if (typeof window === 'undefined' || this._timer) return;

    // Immediate reconciliation on boot
    this.tick('mount');

    this._timer = setInterval(() => {
      this.tick('interval');
    }, 1000);

    if (!this._listenersBound) {
      this._listenersBound = true;
      const onWake = () => this.tick('focus');
      const onVisibility = () => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          this.tick('visibility');
        }
      };
      const onStorage = (e) => {
        if (e.key === 'crvper_wingo_bets_v1' || e.key === 'crvper_current_user_v1') {
          this.tick('storage');
        }
      };
      const onOnline = () => this.tick('online');

      window.addEventListener('focus', onWake);
      window.addEventListener('online', onOnline);
      window.addEventListener('storage', onStorage);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibility);
      }

      this._cleanupListeners = () => {
        window.removeEventListener('focus', onWake);
        window.removeEventListener('online', onOnline);
        window.removeEventListener('storage', onStorage);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibility);
        }
        this._listenersBound = false;
      };
    }
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (this._cleanupListeners) {
      this._cleanupListeners();
      this._cleanupListeners = null;
    }
  }

  async tick(source = 'interval') {
    if (this._running) return;
    const currentUser = storage.getCurrentUser();
    if (!currentUser?.id) return;

    // Fast path: skip if user has no pending bets and this is just a routine interval tick
    const pendingBets = storage.getWinGoBets(currentUser.id).filter((b) => b.status === 'pending');
    if (pendingBets.length === 0 && source === 'interval') {
      return;
    }

    this._running = true;
    try {
      const nowMs = getSyncedNow();
      await storage.settleDueWinGoBets({
        userId: currentUser.id,
        nowMs,
        source
      });

      // Best-effort server-authoritative reconciliation (throttled to avoid request spam)
      const nowWall = Date.now();
      if (
        typeof fetch !== 'undefined' &&
        (pendingBets.length > 0 || source === 'mount' || source === 'focus') &&
        nowWall - this._lastServerSyncAt > 4000
      ) {
        this._lastServerSyncAt = nowWall;
        fetch('/api/wingo-settle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUser.id })
        })
          .then((res) => (res.ok ? res.json() : null))
          .then(async (data) => {
            if (data?.settledCount > 0) {
              await Promise.allSettled([
                storage.getWinGoBetsAsync(currentUser.id),
                storage.refreshCurrentUserFromSupabase()
              ]);
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      console.warn('[WinGoSettler] tick notice:', err?.message);
    } finally {
      this._running = false;
    }
  }
}

export const wingoBackgroundSettler = new WinGoBackgroundSettler();
