-- =============================================================================
-- CRVPER.BET — Idempotent ₹150 Welcome Bonus Claim & Seen Persistence
-- Run in Supabase Dashboard -> SQL Editor
-- =============================================================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS welcome_bonus_claimed BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS welcome_bonus_seen BOOLEAN NOT NULL DEFAULT FALSE;

-- Atomic once-only welcome bonus credit RPC (keyed by welcome_bonus_<user_id>)
CREATE OR REPLACE FUNCTION rpc_claim_welcome_bonus(
  p_user_id TEXT,
  p_amount NUMERIC DEFAULT 150.00
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_tx_id TEXT;
  v_exists BOOLEAN;
  v_new_bal NUMERIC(12,2);
  v_credit NUMERIC(12,2);
BEGIN
  v_tx_id := 'welcome_bonus_' || p_user_id;
  v_credit := ROUND(GREATEST(0, COALESCE(p_amount, 150.00))::numeric, 2);

  SELECT * INTO v_user
  FROM users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  SELECT EXISTS (SELECT 1 FROM transactions WHERE id = v_tx_id) INTO v_exists;
  IF v_exists OR COALESCE(v_user.welcome_bonus_claimed, FALSE) THEN
    RETURN jsonb_build_object(
      'already_claimed', TRUE,
      'wallet_balance', COALESCE(v_user.wallet_balance, 0),
      'welcome_bonus_seen', COALESCE(v_user.welcome_bonus_seen, FALSE)
    );
  END IF;

  v_new_bal := ROUND((COALESCE(v_user.wallet_balance, 0) + v_credit)::numeric, 2);

  UPDATE users
  SET
    wallet_balance = v_new_bal,
    welcome_bonus_claimed = TRUE
  WHERE id = p_user_id;

  INSERT INTO transactions (id, user_id, type, amount, description, status)
  VALUES (
    v_tx_id,
    p_user_id,
    'BONUS',
    v_credit,
    'Signup Promotional Welcome Bonus (₹' || v_credit::text || ')',
    'COMPLETED'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN jsonb_build_object(
    'already_claimed', FALSE,
    'wallet_balance', v_new_bal,
    'amount', v_credit,
    'welcome_bonus_seen', COALESCE(v_user.welcome_bonus_seen, FALSE)
  );
END;
$$;
