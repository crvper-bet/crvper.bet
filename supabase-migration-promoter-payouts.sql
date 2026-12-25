-- ============================================================================
-- CRVPER.BET — Promoter Commission Withdrawals & Atomic Payout Migration
-- Run this script once in Supabase Dashboard → SQL Editor
-- Safe to re-run (idempotent).
-- ============================================================================

-- 1. Optional additive columns on promoters for auditing and safety
ALTER TABLE promoters
  ADD COLUMN IF NOT EXISTS total_paid_commission NUMERIC(12,2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'promoters_commission_balance_nonnegative'
  ) THEN
    ALTER TABLE promoters
      ADD CONSTRAINT promoters_commission_balance_nonnegative
      CHECK (commission_balance >= 0);
  END IF;
END $$;

-- 2. Dedicated Promoter Withdrawals Table
CREATE TABLE IF NOT EXISTS promoter_withdrawals (
  id TEXT PRIMARY KEY,
  promoter_id TEXT NOT NULL REFERENCES promoters(id) ON DELETE RESTRICT,
  promoter_name TEXT,
  promoter_phone TEXT,
  promoter_code TEXT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PROCESSING', 'REJECTED', 'SUCCESSFUL')),
  admin_remarks TEXT,
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  request_key TEXT UNIQUE,
  processed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processing_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promoter_withdrawals_promoter_id
  ON promoter_withdrawals (promoter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_promoter_withdrawals_status
  ON promoter_withdrawals (status, created_at DESC);

-- 3. Enable RLS (matches current app anon-key pattern; upgrade to JWT RLS with Supabase Auth)
ALTER TABLE promoter_withdrawals ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'promoter_withdrawals' AND policyname = 'allow_all_promoter_withdrawals'
  ) THEN
    CREATE POLICY "allow_all_promoter_withdrawals"
      ON promoter_withdrawals FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 4. Enable Supabase Realtime on promoter_withdrawals (safe if already added)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'promoter_withdrawals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE promoter_withdrawals;
  END IF;
END $$;

-- 5. Atomic RPC: Create Promoter Withdrawal Request
--    Locks the promoter row FOR UPDATE so commission can never be double-deducted.
CREATE OR REPLACE FUNCTION request_promoter_withdrawal(
  p_id TEXT,
  p_promoter_id TEXT,
  p_amount NUMERIC,
  p_payment_details TEXT,
  p_request_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_promo promoters%ROWTYPE;
  v_existing promoter_withdrawals%ROWTYPE;
  v_clean_amount NUMERIC(12,2);
  v_clean_details TEXT;
  v_next_balance NUMERIC(12,2);
  v_now TIMESTAMPTZ := NOW();
  v_history JSONB;
  v_created promoter_withdrawals%ROWTYPE;
BEGIN
  v_clean_amount := ROUND(COALESCE(p_amount, 0)::NUMERIC, 2);
  v_clean_details := TRIM(COALESCE(p_payment_details, ''));

  IF p_promoter_id IS NULL OR TRIM(p_promoter_id) = '' THEN
    RAISE EXCEPTION 'Promoter ID is required.';
  END IF;

  IF v_clean_amount < 100 THEN
    RAISE EXCEPTION 'Minimum promoter commission withdrawal is 100.';
  END IF;

  IF v_clean_details = '' THEN
    RAISE EXCEPTION 'Payment details are required.';
  END IF;

  -- Idempotency check: if this exact request_key already succeeded, return existing row
  IF p_request_key IS NOT NULL AND TRIM(p_request_key) <> '' THEN
    SELECT * INTO v_existing
    FROM promoter_withdrawals
    WHERE request_key = p_request_key;

    IF FOUND THEN
      SELECT * INTO v_promo FROM promoters WHERE id = v_existing.promoter_id;
      RETURN jsonb_build_object(
        'payout', to_jsonb(v_existing),
        'promoter_balance', COALESCE(v_promo.commission_balance, 0),
        'duplicate', TRUE
      );
    END IF;
  END IF;

  -- Lock promoter row to prevent concurrent double-deduction
  SELECT * INTO v_promo
  FROM promoters
  WHERE id = p_promoter_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Promoter account not found.';
  END IF;

  -- Prevent accidental duplicate active submission (same amount & payment details within 60s)
  SELECT * INTO v_existing
  FROM promoter_withdrawals
  WHERE promoter_id = p_promoter_id
    AND amount = v_clean_amount
    AND payment_details = v_clean_details
    AND status IN ('PENDING', 'PROCESSING')
    AND created_at > (v_now - INTERVAL '60 seconds')
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'A matching withdrawal request (%) is already pending review.', v_existing.id;
  END IF;

  IF COALESCE(v_promo.commission_balance, 0) < v_clean_amount THEN
    RAISE EXCEPTION 'Requested amount (%) exceeds available commission balance (%).',
      v_clean_amount, COALESCE(v_promo.commission_balance, 0);
  END IF;

  v_next_balance := ROUND((COALESCE(v_promo.commission_balance, 0) - v_clean_amount)::NUMERIC, 2);

  UPDATE promoters
  SET commission_balance = v_next_balance
  WHERE id = p_promoter_id;

  v_history := jsonb_build_array(
    jsonb_build_object(
      'status', 'PENDING',
      'at', v_now,
      'by', COALESCE(v_promo.social_username, v_promo.phone, p_promoter_id),
      'remarks', 'Withdrawal request submitted and moved to pending review.'
    )
  );

  INSERT INTO promoter_withdrawals (
    id, promoter_id, promoter_name, promoter_phone, promoter_code,
    amount, payment_details, status, admin_remarks, status_history,
    request_key, created_at, updated_at
  ) VALUES (
    p_id, p_promoter_id, v_promo.social_username, v_promo.phone, v_promo.code,
    v_clean_amount, v_clean_details, 'PENDING', NULL, v_history,
    NULLIF(TRIM(COALESCE(p_request_key, '')), ''), v_now, v_now
  )
  RETURNING * INTO v_created;

  RETURN jsonb_build_object(
    'payout', to_jsonb(v_created),
    'promoter_balance', v_next_balance,
    'duplicate', FALSE
  );
END;
$$;

-- 6. Atomic RPC: Transition Promoter Withdrawal Status
--    Allowed transitions:
--      PENDING    -> PROCESSING
--      PENDING    -> REJECTED   (refunds amount back to commission_balance)
--      PROCESSING -> SUCCESSFUL (permanently marks paid, increments total_paid_commission)
--      PROCESSING -> REJECTED   (refunds amount back to commission_balance)
CREATE OR REPLACE FUNCTION transition_promoter_withdrawal(
  p_id TEXT,
  p_new_status TEXT,
  p_admin_remarks TEXT DEFAULT NULL,
  p_processed_by TEXT DEFAULT 'Admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_row promoter_withdrawals%ROWTYPE;
  v_promo promoters%ROWTYPE;
  v_target TEXT := UPPER(TRIM(COALESCE(p_new_status, '')));
  v_now TIMESTAMPTZ := NOW();
  v_remarks TEXT := NULLIF(TRIM(COALESCE(p_admin_remarks, '')), '');
  v_next_balance NUMERIC(12,2);
  v_history JSONB;
  v_updated promoter_withdrawals%ROWTYPE;
BEGIN
  IF v_target NOT IN ('PROCESSING', 'REJECTED', 'SUCCESSFUL') THEN
    RAISE EXCEPTION 'Invalid target status: %', v_target;
  END IF;

  -- Lock withdrawal record to prevent double-payout or double-refund
  SELECT * INTO v_row
  FROM promoter_withdrawals
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Withdrawal request (%) not found.', p_id;
  END IF;

  IF NOT (
    (v_row.status = 'PENDING'    AND v_target IN ('PROCESSING', 'REJECTED')) OR
    (v_row.status = 'PROCESSING' AND v_target IN ('SUCCESSFUL', 'REJECTED'))
  ) THEN
    RAISE EXCEPTION 'Invalid status transition from % to %.', v_row.status, v_target;
  END IF;

  -- Lock promoter row for balance consistency
  SELECT * INTO v_promo
  FROM promoters
  WHERE id = v_row.promoter_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated promoter account (%) not found.', v_row.promoter_id;
  END IF;

  v_next_balance := COALESCE(v_promo.commission_balance, 0);

  IF v_target = 'REJECTED' THEN
    v_next_balance := ROUND((v_next_balance + v_row.amount)::NUMERIC, 2);
    UPDATE promoters
    SET commission_balance = v_next_balance
    WHERE id = v_row.promoter_id;
  ELSIF v_target = 'SUCCESSFUL' THEN
    UPDATE promoters
    SET total_paid_commission = ROUND((COALESCE(total_paid_commission, 0) + v_row.amount)::NUMERIC, 2)
    WHERE id = v_row.promoter_id;
  END IF;

  v_history := COALESCE(v_row.status_history, '[]'::jsonb) || jsonb_build_array(
    jsonb_build_object(
      'status', v_target,
      'from', v_row.status,
      'at', v_now,
      'by', COALESCE(NULLIF(TRIM(p_processed_by), ''), 'Admin'),
      'remarks', COALESCE(
        v_remarks,
        CASE v_target
          WHEN 'PROCESSING' THEN 'Admin started processing this payout.'
          WHEN 'SUCCESSFUL' THEN 'Payout completed and confirmed.'
          WHEN 'REJECTED' THEN 'Payout rejected and amount refunded to available commission.'
        END
      )
    )
  );

  UPDATE promoter_withdrawals
  SET
    status = v_target,
    admin_remarks = COALESCE(v_remarks, admin_remarks),
    status_history = v_history,
    processed_by = COALESCE(NULLIF(TRIM(p_processed_by), ''), processed_by, 'Admin'),
    processing_at = CASE WHEN v_target = 'PROCESSING' THEN v_now ELSE processing_at END,
    completed_at  = CASE WHEN v_target = 'SUCCESSFUL' THEN v_now ELSE completed_at END,
    rejected_at   = CASE WHEN v_target = 'REJECTED'   THEN v_now ELSE rejected_at END,
    updated_at = v_now
  WHERE id = p_id
  RETURNING * INTO v_updated;

  RETURN jsonb_build_object(
    'payout', to_jsonb(v_updated),
    'promoter_balance', v_next_balance
  );
END;
$$;
