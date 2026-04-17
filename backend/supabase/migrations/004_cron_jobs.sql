-- ============================================================
-- CRON JOBS (Supabase pg_cron extension)
-- Run: SELECT cron.schedule(...) after enabling pg_cron
-- ============================================================

-- Enable pg_cron (run once as superuser in Supabase SQL editor)
-- CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ── Auto-cancel no-show bookings every 5 minutes ───────────
SELECT cron.schedule(
  'auto-cancel-noshow',
  '*/5 * * * *',
  $$
    SELECT auto_cancel_no_show_bookings();
  $$
);

-- ── Update demand predictions daily at midnight ───────────
SELECT cron.schedule(
  'update-demand-predictions',
  '0 0 * * *',
  $$
    SELECT update_demand_predictions(id) FROM organizations WHERE is_active = true;
  $$
);

-- ── Expire old waitlist entries (older than 7 days) ────────
SELECT cron.schedule(
  'expire-old-waitlist',
  '0 1 * * *',
  $$
    UPDATE waitlist
    SET status = 'expired'
    WHERE status = 'waiting'
      AND created_at < NOW() - INTERVAL '7 days';
  $$
);

-- ── Send check-in reminders (5 minutes before booking) ─────
-- This is handled by application logic / edge functions
-- because it needs to send push notifications per user
