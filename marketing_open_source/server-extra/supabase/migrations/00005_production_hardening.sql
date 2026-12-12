-- ============================================================
-- 00005_production_hardening.sql
-- Auto-reply dedup, loop protection, opt-out, reply log
-- ============================================================

-- ============================================================
-- 1. auto_reply_log  (tracks every auto-reply sent, both platforms)
-- ============================================================
CREATE TABLE IF NOT EXISTS auto_reply_log (
    id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    platform            automation_platform NOT NULL,          -- 'whatsapp' | 'email'
    contact_identifier  TEXT NOT NULL,                         -- WA: "919876543210@c.us" | Email: "user@example.com"
    reply_type          TEXT NOT NULL,                         -- 'ai' | 'conditional_flow' | 'fallback' | 'opt_out_ack'
    trigger_text        TEXT,                                  -- incoming message/subject that triggered this reply
    reply_text          TEXT,                                  -- what we sent back
    flow_id             UUID REFERENCES conditional_flows(id) ON DELETE SET NULL,
    flow_step_id        TEXT,                                  -- step id within flow
    sent_at             TIMESTAMPTZ DEFAULT NOW(),
    created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auto_reply_log_platform_contact
    ON auto_reply_log (platform, contact_identifier, sent_at DESC);

ALTER TABLE auto_reply_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_all_auto_reply_log"
    ON auto_reply_log FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================
-- 2. Add dedup + opt-out columns to inbox_emails
-- ============================================================
ALTER TABLE inbox_emails
    ADD COLUMN IF NOT EXISTS auto_replied_at   TIMESTAMPTZ,   -- set once auto-reply is sent (dedup guard)
    ADD COLUMN IF NOT EXISTS is_opted_out      BOOLEAN DEFAULT false; -- sender sent STOP/unsubscribe

-- ============================================================
-- 3. Add dedup + opt-out columns to whatsapp_inbox_messages
-- ============================================================
ALTER TABLE whatsapp_inbox_messages
    ADD COLUMN IF NOT EXISTS auto_replied_at   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS is_opted_out      BOOLEAN DEFAULT false;

-- ============================================================
-- 4. opted_out_contacts  (persistent opt-out store per platform)
--    Checked on every incoming message so contacts that opted out
--    long ago are still respected even after DB resets.
-- ============================================================
CREATE TABLE IF NOT EXISTS opted_out_contacts (
    id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    platform            automation_platform NOT NULL,
    contact_identifier  TEXT NOT NULL,
    opted_out_at        TIMESTAMPTZ DEFAULT NOW(),
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (platform, contact_identifier)
);

ALTER TABLE opted_out_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_all_opted_out_contacts"
    ON opted_out_contacts FOR ALL TO service_role USING (true) WITH CHECK (true);

-- updated_at trigger for auto_reply_log (sent_at is immutable, but created_at is fine)
-- No trigger needed — log rows are insert-only.
