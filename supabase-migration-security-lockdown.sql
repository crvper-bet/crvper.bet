-- =============================================================================
-- CRVPER.BET — Persistent Idempotency, Rate Limiting, Privacy Deletion & RLS
-- Safe, non-destructive migration (run in Supabase Dashboard -> SQL Editor)
-- =============================================================================

-- 1. Persistent cross-instance API Idempotency Keys table (#25, #22)
CREATE TABLE IF NOT EXISTS api_idempotency_keys (
  key TEXT PRIMARY KEY,
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_api_idem_expires ON api_idempotency_keys (expires_at);

CREATE OR REPLACE FUNCTION rpc_consume_idempotency_key(
  p_key TEXT,
  p_ttl_seconds INTEGER DEFAULT 86400
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing api_idempotency_keys%ROWTYPE;
BEGIN
  DELETE FROM api_idempotency_keys WHERE expires_at < NOW();

  SELECT * INTO v_existing FROM api_idempotency_keys WHERE key = p_key;
  IF FOUND THEN
    RETURN jsonb_build_object('duplicate', TRUE, 'result', v_existing.result);
  END IF;

  INSERT INTO api_idempotency_keys (key, result, expires_at)
  VALUES (p_key, '{}'::jsonb, NOW() + MAKE_INTERVAL(secs => GREATEST(60, p_ttl_seconds)))
  ON CONFLICT (key) DO NOTHING;

  RETURN jsonb_build_object('duplicate', FALSE);
END;
$$;

-- 2. Persistent Distributed Rate Limit Buckets (#15, #16)
CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  hit_count INTEGER NOT NULL DEFAULT 1
);

-- 3. Privacy & Data Export/Deletion Request Log (#32)
CREATE TABLE IF NOT EXISTS privacy_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('EXPORT', 'DELETE')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_privacy_requests_user ON privacy_requests (user_id, created_at DESC);

-- 4. Additional Missing Performance Indexes (#03)
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone);
CREATE INDEX IF NOT EXISTS idx_deposits_created ON deposits (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_withdrawals_created ON withdrawals (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_promoters_code_upper ON promoters (UPPER(code));

-- 5. Enable Supabase Storage Buckets for Proofs & QR Images (#23)
-- (Create private bucket 'payment-proofs' & public bucket 'payment-qr' in Storage UI)
INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-proofs', 'payment-proofs', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-qr', 'payment-qr', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 6. STRICT RLS LOCKDOWN TEMPLATE (#17)
-- WARNING: Only uncomment & execute AFTER migrating frontend login/signup to
-- Supabase Auth JWTs or strictly routing all writes through /api/* service-role
-- endpoints! Enabling these while frontend still queries tables directly with
-- anon key will block client logins/balances.
--
-- DROP POLICY IF EXISTS "allow_all_users" ON users;
-- DROP POLICY IF EXISTS "allow_all_deposits" ON deposits;
-- DROP POLICY IF EXISTS "allow_all_withdrawals" ON withdrawals;
-- DROP POLICY IF EXISTS "allow_all_transactions" ON transactions;
-- DROP POLICY IF EXISTS "allow_all_wingo_bets" ON wingo_bets;
-- DROP POLICY IF EXISTS "allow_all_wallet_ledger" ON wallet_ledger;
--
-- CREATE POLICY "users_own_row" ON users FOR SELECT USING (auth.uid()::text = id);
-- CREATE POLICY "deposits_own_rows" ON deposits FOR SELECT USING (auth.uid()::text = user_id);
-- CREATE POLICY "withdrawals_own_rows" ON withdrawals FOR SELECT USING (auth.uid()::text = user_id);
-- CREATE POLICY "transactions_own_rows" ON transactions FOR SELECT USING (auth.uid()::text = user_id);
-- CREATE POLICY "wingo_bets_own_rows" ON wingo_bets FOR SELECT USING (auth.uid()::text = user_id);
-- CREATE POLICY "wallet_ledger_own_rows" ON wallet_ledger FOR SELECT USING (auth.uid()::text = user_id);
