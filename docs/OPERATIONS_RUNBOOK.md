# CRVPER.BET — Production Operations, Backup, Restore & Privacy Runbook

## 1. Daily Backups (#27)
- Automated workflow: `.github/workflows/daily-backup.yml` (runs daily at `02:15 UTC`, keeps 30-day artifacts).
- **Manual setup:** In GitHub → *Settings → Secrets and variables → Actions*, add `SUPABASE_DB_URL` (use Supabase **Session/Direct connection** string with SSL).
- Also enable **Supabase Dashboard → Database → Backups → Daily Backups / Point-in-Time Recovery (PITR)** on Pro plan for off-site redundancy.

## 2. Isolated Restore Drill (#28)
Perform monthly against an **isolated staging/local Postgres DB** (never production!):
```bash
createdb crvper_restore_test
pg_restore --clean --if-exists --no-owner --no-privileges -d crvper_restore_test crvper_backup_YYYYMMDD.dump
psql crvper_restore_test -c "\dt" -c "SELECT count(*) FROM users;" -c "SELECT count(*) FROM wingo_bets;" -c "SELECT count(*) FROM wallet_ledger;"
dropdb crvper_restore_test
```
Record drill date, row counts, and duration in your ops log.

## 3. Automated Rollback & Health Checks (#29, #31)
- Workflow: `.github/workflows/ci-cd-rollback.yml` runs tests, builds, checks `https://www.crvper.org/api/health`, and triggers `vercel rollback --yes` if health check fails.
- **Manual setup:** Add `VERCEL_TOKEN` and `ALERT_WEBHOOK_URL` (Slack/Discord/Telegram webhook) to GitHub Actions secrets.

## 4. Error Alerting & PII Redaction (#30)
- All new API handlers scrub phone numbers, password hashes, and bearer tokens via `sanitizeLogMessage()` in `api/_security.js`.
- **Manual setup:** Configure Sentry (or Vercel Log Drains → BetterStack/Datadog) and set alerts for HTTP 5xx > 2% or `wingo-settle` errors.

## 5. Database Connection Pooling (#24)
- Serverless functions communicate with Supabase over HTTPS PostgREST (`@supabase/supabase-js`) which is pooled server-side by **Supavisor**.
- For any future direct `pg` worker connections, use the **Transaction Pooler port `6543`** with `max: 5` connections per worker.

## 6. Load Balancer / Multi-Instance Readiness (#22)
- Hosted on Vercel serverless functions (horizontally auto-scaled, stateless).
- Note: In-memory `Map` stores in `api/_security.js` reset per cold start. Apply `supabase-migration-security-lockdown.sql` to activate DB-backed `api_idempotency_keys` and consider Upstash Redis / Vercel Firewall for global multi-region rate limiting.

## 7. Object Storage Migration (#23)
- `supabase-migration-security-lockdown.sql` provisions `payment-proofs` (private) and `payment-qr` (public) buckets.
- Wire new uploads through `src/services/storageBuckets.js` and keep `api/signed-proof.js` for expiring proof access.

## 8. Required SQL Migrations (Run Once in Supabase SQL Editor)
1. `supabase-hardening-migration.sql`
2. `supabase-migration-wingo-bets.sql`
3. `supabase-migration-welcome-bonus.sql`
4. `supabase-migration-security-lockdown.sql`

## 9. Required Environment Variables (Vercel Project Settings)
- `SUPABASE_SERVICE_ROLE_KEY` (Server-only — NEVER prefix with `VITE_`)
- `ADMIN_USERNAME` & `ADMIN_PASSWORD` (Server-only)
- `ADMIN_SESSION_SECRET` (min 32 random chars)
- `CRVPER_SERVER_SEED` (min 32 random chars)
- `WEBHOOK_SIGNING_SECRET` (min 32 random chars)
