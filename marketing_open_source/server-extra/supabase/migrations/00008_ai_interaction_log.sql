-- ---------------------------------------------------------------------------
-- Dedicated AI interaction logs for Claude request/response observability
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ai_interaction_log (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform            automation_platform NOT NULL,
    contact_identifier  TEXT NOT NULL,
    model               TEXT NOT NULL,
    status              TEXT NOT NULL CHECK (status IN ('success', 'error')),
    system_prompt       TEXT,
    user_input          TEXT,
    request_messages    JSONB NOT NULL DEFAULT '[]',
    response_text       TEXT,
    raw_response        JSONB,
    error_message       TEXT,
    latency_ms          INTEGER,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_interaction_log_platform_created
    ON ai_interaction_log (platform, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_interaction_log_contact
    ON ai_interaction_log (contact_identifier, created_at DESC);

ALTER TABLE ai_interaction_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_ai_interaction_log"
    ON ai_interaction_log FOR ALL TO service_role USING (true) WITH CHECK (true);
