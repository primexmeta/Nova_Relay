-- ============================================================
-- 00018_wa_conversation_tags.sql
-- One evolving record per WhatsApp conversation, filled in by the Sentiment &
-- intent tagging automation (automations.key = 'conversation_tags') as it
-- reads messages. Written by apps/worker; the dashboard reads it directly,
-- same as wa_leads.
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_conversation_tags (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    chat_id         TEXT NOT NULL UNIQUE,
    contact_name    TEXT,
    sentiment       TEXT CHECK (sentiment IN ('positive', 'neutral', 'negative')),
    intent          TEXT CHECK (intent IN ('sales', 'support', 'complaint', 'other')),
    last_message    TEXT,
    message_count   INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_conversation_tags_updated ON wa_conversation_tags (updated_at DESC);

ALTER TABLE wa_conversation_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_wa_conversation_tags"
    ON wa_conversation_tags FOR ALL TO service_role USING (true) WITH CHECK (true);
