-- =============================================================================
-- CRVPER.BET — Security, Reliability, Indexing, Archival & Atomic RPC Migration
-- Run in Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. Ensure transactions type constraint allows all ledger & commission records
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE transactions
  ADD CONSTRAINT transactions_type_check
  CHECK (type IN ('BONUS','DEPOSIT','WITHDRAW','REFUND','GAME_WIN','GAME_LOSS','COMMISSION'));

-- 2. Device Sessions table (for multi-device tracking & remote revoke/sign-out)
CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'player',
  device_label TEXT,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id, revoked, created_at DESC);

-- 3. Immutable Audit Logs table
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);

-- 4. High-speed query indexes (Deposits, Withdrawals, Transactions)
CREATE INDEX IF NOT EXISTS idx_deposits_user_status ON deposits (user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deposits_utr_upper ON deposits (UPPER(utr));
CREATE INDEX IF NOT EXISTS idx_withdrawals_user_created ON withdrawals (user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_time ON transactions (user_id, timestamp DESC);

-- 5. Fast Reporting Materialized View (Refresh via pg_cron or admin trigger)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_platform_daily_metrics AS
SELECT
  date_trunc('day', created_at) AS metric_day,
  COUNT(*) FILTER (WHERE status IN ('APPROVED','CONFIRMED')) AS approved_deposit_count,
  COALESCE(SUM(amount) FILTER (WHERE status IN ('APPROVED','CONFIRMED')), 0) AS approved_deposit_volume
FROM deposits
GROUP BY 1
ORDER BY 1 DESC;

-- 6. Archival tables + 90-day retention procedure
CREATE TABLE IF NOT EXISTS transactions_archive (LIKE transactions INCLUDING ALL);
CREATE TABLE IF NOT EXISTS audit_logs_archive (LIKE audit_logs INCLUDING ALL);

CREATE OR REPLACE FUNCTION archive_old_platform_records(retention_days INTEGER DEFAULT 90)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  moved_count INTEGER := 0;
BEGIN
  WITH moved AS (
    DELETE FROM transactions
    WHERE timestamp < NOW() - MAKE_INTERVAL(days => retention_days)
    RETURNING *
  )
  INSERT INTO transactions_archive SELECT * FROM moved ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS moved_count = ROW_COUNT;

  WITH moved_logs AS (
    DELETE FROM audit_logs
    WHERE created_at < NOW() - MAKE_INTERVAL(days => retention_days)
    RETURNING *
  )
  INSERT INTO audit_logs_archive SELECT * FROM moved_logs ON CONFLICT DO NOTHING;

  RETURN moved_count;
END;
$$;

-- 7. Atomic Wallet Adjustment RPC (prevents race conditions & negative-balance double spend)
CREATE OR REPLACE FUNCTION rpc_adjust_wallet_atomic(
  p_user_id TEXT,
  p_delta NUMERIC,
  p_min_balance_check NUMERIC DEFAULT 0,
  p_reason TEXT DEFAULT 'Game Activity'
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_cur NUMERIC;
  v_next NUMERIC;
BEGIN
  SELECT wallet_balance INTO v_cur
  FROM users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF p_min_balance_check > 0 AND v_cur < p_min_balance_check THEN
    RAISE EXCEPTION 'Insufficient wallet balance';
  END IF;

  v_next := ROUND(GREATEST(0, v_cur + p_delta)::numeric, 2);

  UPDATE users
  SET wallet_balance = v_next
  WHERE id = p_user_id;

  INSERT INTO transactions (id, user_id, type, amount, description, status)
  VALUES (
    'tx_rpc_' || extract(epoch from clock_timestamp())::bigint || '_' || substr(md5(random()::text), 1, 5),
    p_user_id,
    CASE WHEN p_delta >= 0 THEN 'GAME_WIN' ELSE 'GAME_LOSS' END,
    ABS(p_delta),
    p_reason,
    'COMPLETED'
  );

  RETURN v_next;
END;
$$;

-- 8. Atomic Deposit Approval RPC (single atomic transaction for status + wallet + 20% promoter commission)
CREATE OR REPLACE FUNCTION rpc_approve_deposit_atomic(
  p_deposit_id TEXT,
  p_admin TEXT DEFAULT 'admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_dep deposits%ROWTYPE;
  v_user users%ROWTYPE;
  v_promo_code TEXT;
  v_comm NUMERIC;
  v_new_bal NUMERIC;
BEGIN
  SELECT * INTO v_dep FROM deposits WHERE id = p_deposit_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deposit not found';
  END IF;
  IF v_dep.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Deposit already processed (%).', v_dep.status;
  END IF;

  UPDATE deposits
  SET status = 'APPROVED', approved_at = NOW()
  WHERE id = p_deposit_id;

  SELECT * INTO v_user FROM users WHERE id = v_dep.user_id FOR UPDATE;
  v_new_bal := ROUND((COALESCE(v_user.wallet_balance, 0) + v_dep.amount)::numeric, 2);

  UPDATE users
  SET
    wallet_balance = v_new_bal,
    total_deposited = ROUND((COALESCE(total_deposited, 0) + v_dep.amount)::numeric, 2),
    has_deposited = TRUE
  WHERE id = v_dep.user_id;

  v_promo_code := COALESCE(NULLIF(TRIM(v_dep.promoter_code), ''), v_user.referred_by);
  IF v_promo_code IS NOT NULL AND v_promo_code <> '' THEN
    v_comm := ROUND((v_dep.amount * 0.20)::numeric, 2);
    UPDATE promoters
    SET
      commission_balance = ROUND((COALESCE(commission_balance, 0) + v_comm)::numeric, 2),
      total_deposits_from_invited = ROUND((COALESCE(total_deposits_from_invited, 0) + v_dep.amount)::numeric, 2)
    WHERE UPPER(code) = UPPER(v_promo_code);
  END IF;

  INSERT INTO audit_logs (id, actor, action, target_type, target_id, metadata)
  VALUES (
    'aud_' || extract(epoch from clock_timestamp())::bigint,
    p_admin,
    'APPROVE_DEPOSIT',
    'deposit',
    p_deposit_id,
    jsonb_build_object('amount', v_dep.amount, 'user_id', v_dep.user_id)
  );

  RETURN jsonb_build_object('deposit_id', p_deposit_id, 'user_id', v_dep.user_id, 'new_balance', v_new_bal);
END;
$$;
