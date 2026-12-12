-- ============================================================
-- 00013_automation_submissions.sql
-- Data collected by automation flows (e.g. a /order command flow).
-- Written by apps/worker only; the dashboard reads it through the worker API.
-- ============================================================

CREATE TABLE IF NOT EXISTS automation_submissions (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    automation_key  TEXT NOT NULL REFERENCES automations(key) ON DELETE CASCADE,
    -- short human reference shown to the customer, e.g. "A7K2Q"
    ref             TEXT NOT NULL,
    -- what produced it, e.g. the command name "order"
    source          TEXT NOT NULL,
    chat_id         TEXT NOT NULL,
    contact_id      TEXT NOT NULL,
    contact_name    TEXT,
    data            JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_automation_submissions_key_created
    ON automation_submissions (automation_key, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_automation_submissions_ref
    ON automation_submissions (automation_key, ref);

ALTER TABLE automation_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_automation_submissions"
    ON automation_submissions FOR ALL TO service_role USING (true) WITH CHECK (true);
