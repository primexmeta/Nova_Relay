-- ---------------------------------------------------------------------------
-- Instagram direct-message inbox (pull-based persistence via the MCP ig_sync_inbox tool)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS instagram_inbox (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id      TEXT NOT NULL UNIQUE,
    conversation_id TEXT NOT NULL,
    from_id         TEXT,
    to_id           TEXT,
    text            TEXT,
    created_time    TIMESTAMPTZ,
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_instagram_inbox_conversation
    ON instagram_inbox (conversation_id, created_time DESC);

ALTER TABLE instagram_inbox ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_instagram_inbox"
    ON instagram_inbox FOR ALL TO service_role USING (true) WITH CHECK (true);
