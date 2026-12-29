-- =============================================================================
-- CRVPER.BET — Persistent WinGo Bets, Immutable Wallet Ledger & Atomic Settlement
-- Run in Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. Persistent WinGo Bets table (survives route changes, refreshes, multi-device)
CREATE TABLE IF NOT EXISTS wingo_bets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duration_sec INTEGER NOT NULL CHECK (duration_sec IN (30, 60, 180, 300)),
  round_number BIGINT NOT NULL,
  round_id TEXT NOT NULL,
  bet_type TEXT NOT NULL CHECK (bet_type IN ('number', 'color', 'size')),
  bet_value TEXT NOT NULL,
  base_amount NUMERIC(12,2) NOT NULL CHECK (base_amount > 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  stake_amount NUMERIC(12,2) NOT NULL CHECK (stake_amount > 0),
  potential_multiplier NUMERIC(8,2) NOT NULL DEFAULT 2.00,
  settled_multiplier NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  payout NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  result_num INTEGER,
  result_color TEXT,
  result_size TEXT,
  result_is_violet BOOLEAN,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'won', 'lost')),
  idempotency_key TEXT UNIQUE,
  settlement_key TEXT UNIQUE,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_wingo_bets_user_placed
  ON wingo_bets (user_id, placed_at DESC);

CREATE INDEX IF NOT EXISTS idx_wingo_bets_pending_due
  ON wingo_bets (status, duration_sec, round_number)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_wingo_bets_round
  ON wingo_bets (round_id, user_id);

-- 2. Immutable Wallet Ledger table (debit_bet, credit_win, settle_loss)
CREATE TABLE IF NOT EXISTS wallet_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bet_id TEXT REFERENCES wingo_bets(id) ON DELETE SET NULL,
  round_id TEXT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('debit_bet', 'credit_win', 'settle_loss')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  delta_amount NUMERIC(12,2) NOT NULL,
  balance_before NUMERIC(12,2) NOT NULL,
  balance_after NUMERIC(12,2) NOT NULL,
  description TEXT,
  idempotency_key TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user_created
  ON wallet_ledger (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_bet_id
  ON wallet_ledger (bet_id);

-- Enable RLS (note: tighten policies to auth.uid() when migrating to Supabase Auth JWT)
ALTER TABLE wingo_bets ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_ledger ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'wingo_bets' AND policyname = 'allow_all_wingo_bets'
  ) THEN
    CREATE POLICY "allow_all_wingo_bets" ON wingo_bets FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'wallet_ledger' AND policyname = 'allow_all_wallet_ledger'
  ) THEN
    CREATE POLICY "allow_all_wallet_ledger" ON wallet_ledger FOR ALL USING (true) WITH CHECK (true);
  END IF;
END
$$;

-- Enable Realtime replication for wingo_bets (safe if already added)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE wingo_bets;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END
$$;

-- 3. Atomic Bet Placement RPC (checks idempotency, debits stake once, inserts pending bet + debit_bet ledger)
CREATE OR REPLACE FUNCTION rpc_place_wingo_bet(
  p_bet_id TEXT,
  p_user_id TEXT,
  p_duration_sec INTEGER,
  p_round_number BIGINT,
  p_round_id TEXT,
  p_bet_type TEXT,
  p_bet_value TEXT,
  p_base_amount NUMERIC,
  p_quantity INTEGER DEFAULT 1,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing wingo_bets%ROWTYPE;
  v_user users%ROWTYPE;
  v_stake NUMERIC(12,2);
  v_pot_mult NUMERIC(8,2);
  v_bal_before NUMERIC(12,2);
  v_bal_after NUMERIC(12,2);
  v_idem TEXT;
  v_bet wingo_bets%ROWTYPE;
BEGIN
  v_idem := COALESCE(NULLIF(TRIM(p_idempotency_key), ''), p_bet_id);

  -- Check idempotency first so retries never double-debit
  SELECT * INTO v_existing
  FROM wingo_bets
  WHERE idempotency_key = v_idem OR id = p_bet_id
  LIMIT 1;

  IF FOUND THEN
    SELECT * INTO v_user FROM users WHERE id = v_existing.user_id;
    RETURN jsonb_build_object(
      'deduplicated', TRUE,
      'bet', to_jsonb(v_existing),
      'new_balance', COALESCE(v_user.wallet_balance, 0)
    );
  END IF;

  v_stake := ROUND((p_base_amount * GREATEST(1, p_quantity))::numeric, 2);
  IF v_stake <= 0 THEN
    RAISE EXCEPTION 'Invalid stake amount';
  END IF;

  v_pot_mult := CASE
    WHEN p_bet_type = 'number' THEN 9.00
    WHEN p_bet_type = 'color' AND UPPER(p_bet_value) = 'VIOLET' THEN 4.50
    ELSE 2.00
  END;

  -- Lock user row to prevent race conditions / double spend
  SELECT * INTO v_user
  FROM users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  v_bal_before := ROUND(COALESCE(v_user.wallet_balance, 0)::numeric, 2);
  IF v_bal_before < v_stake THEN
    RAISE EXCEPTION 'Insufficient wallet balance';
  END IF;

  v_bal_after := ROUND((v_bal_before - v_stake)::numeric, 2);

  UPDATE users
  SET wallet_balance = v_bal_after
  WHERE id = p_user_id;

  INSERT INTO wingo_bets (
    id, user_id, duration_sec, round_number, round_id,
    bet_type, bet_value, base_amount, quantity, stake_amount,
    potential_multiplier, status, idempotency_key
  )
  VALUES (
    p_bet_id, p_user_id, p_duration_sec, p_round_number, p_round_id,
    p_bet_type, UPPER(p_bet_value), ROUND(p_base_amount::numeric, 2), GREATEST(1, p_quantity), v_stake,
    v_pot_mult, 'pending', v_idem
  )
  RETURNING * INTO v_bet;

  INSERT INTO wallet_ledger (
    id, user_id, bet_id, round_id, entry_type,
    amount, delta_amount, balance_before, balance_after,
    description, idempotency_key
  )
  VALUES (
    'led_debit_' || p_bet_id,
    p_user_id, p_bet_id, p_round_id, 'debit_bet',
    v_stake, -v_stake, v_bal_before, v_bal_after,
    'WinGo ' || p_duration_sec || 's Bet (' || UPPER(p_bet_value) || ' • ' || p_round_id || ')',
    'debit:' || p_bet_id
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  INSERT INTO transactions (id, user_id, type, amount, description, status)
  VALUES (
    'tx_wgb_d_' || p_bet_id,
    p_user_id, 'GAME_LOSS', v_stake,
    '[DEBIT_BET] WinGo ' || p_duration_sec || 's Bet on ' || UPPER(p_bet_value) || ' (' || p_round_id || ')',
    'COMPLETED'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN jsonb_build_object(
    'deduplicated', FALSE,
    'bet', to_jsonb(v_bet),
    'new_balance', v_bal_after
  );
END;
$$;

-- 4. Atomic Idempotent Bet Settlement RPC
-- Win: credit exact stake_amount * multiplier ONCE (credit_win)
-- Lose: set payout = 0, NO refund, NO reversal (settle_loss)
CREATE OR REPLACE FUNCTION rpc_settle_wingo_bet(
  p_bet_id TEXT,
  p_result_num INTEGER,
  p_result_color TEXT,
  p_result_size TEXT,
  p_result_is_violet BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_bet wingo_bets%ROWTYPE;
  v_user users%ROWTYPE;
  v_mult NUMERIC(8,2) := 0;
  v_payout NUMERIC(12,2) := 0;
  v_bal_before NUMERIC(12,2);
  v_bal_after NUMERIC(12,2);
  v_settle_key TEXT;
  v_status TEXT;
BEGIN
  SELECT * INTO v_bet
  FROM wingo_bets
  WHERE id = p_bet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WinGo bet not found: %', p_bet_id;
  END IF;

  -- Strictly idempotent: never settle twice
  IF v_bet.status <> 'pending' THEN
    SELECT * INTO v_user FROM users WHERE id = v_bet.user_id;
    RETURN jsonb_build_object(
      'already_settled', TRUE,
      'bet', to_jsonb(v_bet),
      'new_balance', COALESCE(v_user.wallet_balance, 0)
    );
  END IF;

  -- Exact server settlement multiplier (no hidden deductions or rounding tricks)
  IF v_bet.bet_type = 'number' AND v_bet.bet_value = p_result_num::text THEN
    v_mult := 9.00;
  ELSIF v_bet.bet_type = 'color' AND UPPER(v_bet.bet_value) = UPPER(p_result_color) THEN
    v_mult := CASE WHEN p_result_is_violet THEN 1.50 ELSE 2.00 END;
  ELSIF v_bet.bet_type = 'color' AND UPPER(v_bet.bet_value) = 'VIOLET' AND p_result_is_violet THEN
    v_mult := 4.50;
  ELSIF v_bet.bet_type = 'size' AND UPPER(v_bet.bet_value) = UPPER(p_result_size) THEN
    v_mult := 2.00;
  ELSE
    v_mult := 0.00;
  END IF;

  v_payout := ROUND((v_bet.stake_amount * v_mult)::numeric, 2);
  v_settle_key := 'settle:' || p_bet_id;
  v_status := CASE WHEN v_payout > 0 THEN 'won' ELSE 'lost' END;

  SELECT * INTO v_user
  FROM users
  WHERE id = v_bet.user_id
  FOR UPDATE;

  v_bal_before := ROUND(COALESCE(v_user.wallet_balance, 0)::numeric, 2);

  IF v_payout > 0 THEN
    v_bal_after := ROUND((v_bal_before + v_payout)::numeric, 2);

    UPDATE users
    SET wallet_balance = v_bal_after
    WHERE id = v_bet.user_id;

    INSERT INTO wallet_ledger (
      id, user_id, bet_id, round_id, entry_type,
      amount, delta_amount, balance_before, balance_after,
      description, idempotency_key
    )
    VALUES (
      'led_win_' || p_bet_id,
      v_bet.user_id, p_bet_id, v_bet.round_id, 'credit_win',
      v_payout, v_payout, v_bal_before, v_bal_after,
      'WinGo ' || v_bet.duration_sec || 's Won (' || v_bet.bet_value || ' • ' || v_mult || 'x • ' || v_bet.round_id || ')',
      v_settle_key
    )
    ON CONFLICT (idempotency_key) DO NOTHING;

    INSERT INTO transactions (id, user_id, type, amount, description, status)
    VALUES (
      'tx_wgb_w_' || p_bet_id,
      v_bet.user_id, 'GAME_WIN', v_payout,
      '[CREDIT_WIN] WinGo ' || v_bet.duration_sec || 's Won (' || p_result_num || ' ' || UPPER(p_result_color) || ' • ' || v_mult || 'x • ' || v_bet.round_id || ')',
      'COMPLETED'
    )
    ON CONFLICT (id) DO NOTHING;
  ELSE
    -- Loss: zero stake refund, zero reversal, wallet balance remains untouched
    v_bal_after := v_bal_before;

    INSERT INTO wallet_ledger (
      id, user_id, bet_id, round_id, entry_type,
      amount, delta_amount, balance_before, balance_after,
      description, idempotency_key
    )
    VALUES (
      'led_loss_' || p_bet_id,
      v_bet.user_id, p_bet_id, v_bet.round_id, 'settle_loss',
      0.00, 0.00, v_bal_before, v_bal_after,
      'WinGo ' || v_bet.duration_sec || 's Lost (' || v_bet.bet_value || ' vs ' || p_result_num || ' • No refund)',
      v_settle_key
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;

  UPDATE wingo_bets
  SET
    status = v_status,
    settled_multiplier = v_mult,
    payout = v_payout,
    result_num = p_result_num,
    result_color = UPPER(p_result_color),
    result_size = UPPER(p_result_size),
    result_is_violet = p_result_is_violet,
    settlement_key = v_settle_key,
    settled_at = NOW()
  WHERE id = p_bet_id
  RETURNING * INTO v_bet;

  RETURN jsonb_build_object(
    'already_settled', FALSE,
    'bet', to_jsonb(v_bet),
    'new_balance', v_bal_after
  );
END;
$$;
