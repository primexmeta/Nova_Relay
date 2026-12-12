-- ============================================================
-- 00019_wa_leads_followup.sql
-- Tracks whether the one-shot follow-up nudge has already gone out for a
-- lead, so the ticker never sends it twice.
-- ============================================================

ALTER TABLE wa_leads ADD COLUMN IF NOT EXISTS followup_sent_at TIMESTAMPTZ;
