-- ============================================================
-- 00023_wa_drip_enrollments.sql
-- One active drip sequence per chat (automations.key = 'drip_campaigns').
-- A chat is enrolled once when it first matches the trigger; re-triggering
-- while already enrolled or completed is a no-op, so nobody gets the same
-- sequence twice.
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_drip_enrollments (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    chat_id         TEXT NOT NULL UNIQUE,
    contact_name    TEXT,
    current_step    INTEGER NOT NULL DEFAULT 0,
    next_send_at    TIMESTAMPTZ NOT NULL,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'stopped')),
    enrolled_at     TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_drip_enrollments_due ON wa_drip_enrollments (next_send_at) WHERE status = 'active';

ALTER TABLE wa_drip_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_wa_drip_enrollments"
    ON wa_drip_enrollments FOR ALL TO service_role USING (true) WITH CHECK (true);
