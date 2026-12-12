-- ============================================================
-- 00017_wa_leads.sql
-- One evolving record per WhatsApp conversation, filled in by the Lead Capture
-- automation (automations.key = 'lead_capture') as it extracts name/email/
-- company/need from the chat. Written by apps/worker; the dashboard reads it
-- directly via the service-role client, same as auto_reply_log.
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_leads (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    chat_id         TEXT NOT NULL UNIQUE,
    contact_name    TEXT,
    name            TEXT,
    email           TEXT,
    company         TEXT,
    need            TEXT,
    status          TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'qualified', 'contacted', 'won', 'lost')),
    last_excerpt    TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_leads_created ON wa_leads (created_at DESC);

ALTER TABLE wa_leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_wa_leads"
    ON wa_leads FOR ALL TO service_role USING (true) WITH CHECK (true);
