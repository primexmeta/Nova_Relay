-- ============================================================
-- 00022_wa_feedback_requests.sql
-- CSAT/feedback requests sent automatically once a support ticket is
-- resolved (automations.key = 'feedback_requests'). One row per request;
-- a pending row is how the worker recognizes "this chat's next message
-- answers a feedback question" rather than a new automation intent.
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_feedback_requests (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    chat_id         TEXT NOT NULL,
    contact_name    TEXT,
    source_type     TEXT NOT NULL DEFAULT 'ticket' CHECK (source_type IN ('ticket')),
    source_id       UUID NOT NULL,
    rating          SMALLINT CHECK (rating BETWEEN 1 AND 5),
    comment         TEXT,
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'responded', 'skipped')),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    responded_at    TIMESTAMPTZ
);

-- One feedback request per resolved ticket -- the ticker's eligibility query relies on this.
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_feedback_requests_source ON wa_feedback_requests (source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_wa_feedback_requests_created ON wa_feedback_requests (created_at DESC);

ALTER TABLE wa_feedback_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_wa_feedback_requests"
    ON wa_feedback_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
