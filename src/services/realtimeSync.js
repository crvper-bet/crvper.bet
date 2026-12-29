// ═══════════════════════════════════════════════════════════════════════════
// CRVPER.BET — Real-Time Cross-Device Synchronization Engine
// ─────────────────────────────────────────────────────────────────────────
// Connects all clients across the internet using Supabase Realtime Broadcast
// and Postgres Changes. Ensures admin actions (approvals, rejections, sound
// uploads, QR changes) and player actions (new deposits/withdrawals) propagate
// immediately across Desktop, Mobile, Promoter, and Admin portals.
// ═══════════════════════════════════════════════════════════════════════════

import { supabase } from './supabase.js';
import { storage } from './storage.js';
import { sounds } from './audio.js';

const CHANNEL_NAME = 'crvper-global-sync';

function emit(name, detail) {
  try {
    window.dispatchEvent(
      detail !== undefined ? new CustomEvent(name, { detail }) : new Event(name)
    );
  } catch {}
}

class RealtimeSyncService {
  constructor() {
    this.channel = null;
    this.isSubscribed = false;
    this.pollTimer = null;
    this._listenersBound = false;
  }

  init() {
    if (typeof window === 'undefined' || !supabase) return;
    if (this.channel) return;

    try {
      this.channel = supabase.channel(CHANNEL_NAME, {
        config: { broadcast: { self: true } }
      });

      // ── Broadcast Event Handlers ──
      this.channel.on('broadcast', { event: 'sound_updated' }, async () => {
        try {
          const { soundStorage } = await import('./soundStorage.js');
          await soundStorage.syncFromRemote(true);
        } catch (e) {
          console.warn('[RealtimeSync] Sound sync error:', e);
        }
      });

      this.channel.on('broadcast', { event: 'settings_updated' }, async (event) => {
        try {
          await storage.getAdminSettingsAsync();
          emit('crvper_settings_updated', event.payload);
        } catch (e) {
          console.warn('[RealtimeSync] Settings sync error:', e);
        }
      });

      this.channel.on('broadcast', { event: 'deposit_updated' }, async (event) => {
        const payload = event.payload || {};
        emit('crvper_deposit_updated', payload);
        emit('crvper_deposits_changed', payload);
        emit('crvper_deposits_updated', payload);
        emit('crvper_transactions_updated', payload);

        const currentUser = storage.getCurrentUser();
        if (currentUser && payload.userId && String(currentUser.id) === String(payload.userId)) {
          await Promise.allSettled([
            storage.refreshCurrentUserFromSupabase(),
            storage.getDepositsAsync({ userId: currentUser.id }),
            storage.getTransactionsAsync(currentUser.id)
          ]);
          if (payload.status === 'APPROVED') {
            try { sounds.playDeposit(); } catch {}
          }
          emit('crvper_deposits_updated', payload);
          emit('crvper_transactions_updated', payload);
        }
      });

      this.channel.on('broadcast', { event: 'deposit_created' }, (event) => {
        const payload = event.payload || {};
        emit('crvper_deposits_changed', payload);
        emit('crvper_deposits_updated', payload);
        emit('crvper_transactions_updated', payload);
      });

      this.channel.on('broadcast', { event: 'withdrawal_updated' }, async (event) => {
        const payload = event.payload || {};
        emit('crvper_withdrawal_updated', payload);
        emit('crvper_withdrawals_changed', payload);
        emit('crvper_withdrawals_updated', payload);
        emit('crvper_transactions_updated', payload);

        const currentUser = storage.getCurrentUser();
        if (currentUser && payload.userId && String(currentUser.id) === String(payload.userId)) {
          await Promise.allSettled([
            storage.refreshCurrentUserFromSupabase(),
            storage.getWithdrawalsAsync({ userId: currentUser.id }),
            storage.getTransactionsAsync(currentUser.id)
          ]);
          emit('crvper_withdrawals_updated', payload);
          emit('crvper_transactions_updated', payload);
        }
      });

      this.channel.on('broadcast', { event: 'withdrawal_created' }, (event) => {
        const payload = event.payload || {};
        emit('crvper_withdrawals_changed', payload);
        emit('crvper_withdrawals_updated', payload);
        emit('crvper_transactions_updated', payload);
      });

      this.channel.on('broadcast', { event: 'support_message' }, async (event) => {
        const payload = event.payload || {};
        try { await storage.getSupportChatsAsync(); } catch {}
        emit('crvper_support_updated', payload);
      });

      this.channel.on('broadcast', { event: 'support_chat_deleted' }, async (event) => {
        const payload = event.payload || {};
        try { await storage.getSupportChatsAsync(); } catch {}
        emit('crvper_support_updated', payload);
      });

      this.channel.on('broadcast', { event: 'promoter_updated' }, async (event) => {
        try {
          await Promise.allSettled([
            storage.refreshCurrentPromoterFromSupabase?.(),
            storage.getPromotersAsync(),
            storage.getPromoterPayoutsAsync(storage.getCurrentPromoter()?.id || null)
          ]);
        } catch {}
        emit('crvper_promoter_updated', event.payload);
        emit('crvper_promoter_payouts_updated', event.payload);
      });

      this.channel.on('broadcast', { event: 'promoter_payout_updated' }, async (event) => {
        try {
          await Promise.allSettled([
            storage.refreshCurrentPromoterFromSupabase?.(),
            storage.getPromoterPayoutsAsync(storage.getCurrentPromoter()?.id || null),
            storage.getPromotersAsync()
          ]);
        } catch {}
        emit('crvper_promoter_payouts_updated', event.payload);
        emit('crvper_promoter_updated', event.payload);
      });

      this.channel.on('broadcast', { event: 'session_revoked' }, (event) => {
        emit('crvper_session_revoked', event.payload || {});
      });

      this.channel.on('broadcast', { event: 'wingo_bet_settled' }, async (event) => {
        const payload = event.payload || {};
        const currentUser = storage.getCurrentUser();
        if (currentUser && payload.userId && String(currentUser.id) === String(payload.userId)) {
          await Promise.allSettled([
            storage.getWinGoBetsAsync(currentUser.id),
            storage.refreshCurrentUserFromSupabase()
          ]);
        }
        emit('crvper_wingo_bets_updated', payload);
      });

      // ── Postgres Changes (Safety Net for direct DB updates) ──
      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'admin_settings' }, async () => {
        try {
          await storage.getAdminSettingsAsync();
          const { soundStorage } = await import('./soundStorage.js');
          await soundStorage.syncFromRemote(true);
        } catch {}
        emit('crvper_settings_updated');
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'deposits' }, async (change) => {
        emit('crvper_deposits_changed');
        emit('crvper_deposits_updated');
        const currentUser = storage.getCurrentUser();
        if (currentUser && change.new && String(currentUser.id) === String(change.new.user_id)) {
          await Promise.allSettled([
            storage.refreshCurrentUserFromSupabase(),
            storage.getDepositsAsync({ userId: currentUser.id })
          ]);
          if (change.new.status === 'APPROVED') {
            try { sounds.playDeposit(); } catch {}
          }
          emit('crvper_deposits_updated');
        }
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'withdrawals' }, async (change) => {
        emit('crvper_withdrawals_changed');
        emit('crvper_withdrawals_updated');
        const currentUser = storage.getCurrentUser();
        if (currentUser && change.new && String(currentUser.id) === String(change.new.user_id)) {
          await Promise.allSettled([
            storage.refreshCurrentUserFromSupabase(),
            storage.getWithdrawalsAsync({ userId: currentUser.id })
          ]);
          emit('crvper_withdrawals_updated');
        }
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, async (change) => {
        const currentUser = storage.getCurrentUser();
        if (currentUser && change.new && String(currentUser.id) === String(change.new.user_id)) {
          try { await storage.getTransactionsAsync(currentUser.id); } catch {}
        }
        emit('crvper_transactions_updated');
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'support_chats' }, async () => {
        try { await storage.getSupportChatsAsync(); } catch {}
        emit('crvper_support_updated');
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, async () => {
        try { await storage.refreshCurrentUserFromSupabase(); } catch {}
        emit('crvper_user_updated');
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'wingo_bets' }, async (change) => {
        const currentUser = storage.getCurrentUser();
        if (currentUser && change.new && String(currentUser.id) === String(change.new.user_id)) {
          await Promise.allSettled([
            storage.getWinGoBetsAsync(currentUser.id),
            storage.refreshCurrentUserFromSupabase()
          ]);
        }
        emit('crvper_wingo_bets_updated');
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'promoters' }, async () => {
        try {
          await Promise.allSettled([
            storage.refreshCurrentPromoterFromSupabase?.(),
            storage.getPromotersAsync()
          ]);
        } catch {}
        emit('crvper_promoter_updated');
      });

      this.channel.on('postgres_changes', { event: '*', schema: 'public', table: 'promoter_withdrawals' }, async () => {
        try {
          await Promise.allSettled([
            storage.refreshCurrentPromoterFromSupabase?.(),
            storage.getPromoterPayoutsAsync(storage.getCurrentPromoter()?.id || null)
          ]);
        } catch {}
        emit('crvper_promoter_payouts_updated');
        emit('crvper_promoter_updated');
      });

      this.channel.subscribe((status) => {
        this.isSubscribed = status === 'SUBSCRIBED';
        emit('crvper_connection_status', {
          status,
          connected: status === 'SUBSCRIBED'
        });
      });

      // Lightweight periodic sync (every 10s when tab is visible)
      if (!this.pollTimer) {
        this.pollTimer = setInterval(async () => {
          if (typeof document !== 'undefined' && document.hidden) return;
          const currentUser = storage.getCurrentUser();
          if (currentUser) {
            await Promise.allSettled([
              storage.settleDueWinGoBets({ userId: currentUser.id, source: 'realtime_poll' }),
              storage.refreshCurrentUserFromSupabase()
            ]);
          }
          const currentPromo = storage.getCurrentPromoter();
          if (currentPromo) {
            await storage.refreshCurrentPromoterFromSupabase?.();
          }
        }, 10000);
      }

      if (!this._listenersBound) {
        this._listenersBound = true;
        const triggerFullResync = async () => {
          const currentUser = storage.getCurrentUser();
          const currentPromo = storage.getCurrentPromoter();
          const jobs = [storage.getAdminSettingsAsync()];
          if (currentUser) jobs.push(storage.refreshCurrentUserFromSupabase());
          if (currentPromo) {
            jobs.push(storage.refreshCurrentPromoterFromSupabase?.());
            jobs.push(storage.getPromoterPayoutsAsync(currentPromo.id));
          }
          await Promise.allSettled(jobs);
          emit('crvper_deposits_updated');
          emit('crvper_withdrawals_updated');
          emit('crvper_transactions_updated');
          emit('crvper_promoter_updated');
        };

        window.addEventListener('focus', triggerFullResync);
        window.addEventListener('online', triggerFullResync);
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', () => {
            if (!document.hidden) triggerFullResync();
          });
        }
      }
    } catch (err) {
      console.warn('[RealtimeSync] Initialization error:', err);
    }
  }

  // Broadcast message to all active clients globally
  async broadcast(event, payload = {}) {
    if (!supabase) return;
    try {
      if (!this.channel) this.init();
      if (this.channel) {
        await this.channel.send({
          type: 'broadcast',
          event,
          payload: {
            ...payload,
            _timestamp: Date.now()
          }
        });
      }
    } catch (err) {
      console.warn(`[RealtimeSync] Broadcast failed for "${event}":`, err);
    }
  }
}

export const realtimeSync = new RealtimeSyncService();
