-- ============================================================
-- 00015_wa_inbox.sql
-- WhatsApp inbox (chat UI) for both channels: the QR-linked number ('web') and the
-- Meta Cloud API ('meta'). Separate from whatsapp_inbox_messages (campaign outbox +
-- automation history), which stores media as base64 and is too heavy for a chat UI.
--
--   wa_conversations  one row per contact per channel; carries the summary the list
--                     needs (last message, unread count) so the list never scans messages
--   wa_messages       one row per message; media lives in Storage (bucket wa-media),
--                     the row only keeps the URL
--
-- apps/worker writes (service role). The dashboard reads directly from the browser
-- (authenticated role, RLS) and subscribes to Realtime on both tables.
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_conversations (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel                TEXT NOT NULL CHECK (channel IN ('web', 'meta')),
    -- "<digits>@c.us" on both channels (the Meta sender strips the suffix)
    chat_id                TEXT NOT NULL,
    phone                  TEXT NOT NULL,
    name                   TEXT,
    last_message_text      TEXT,
    last_message_at        TIMESTAMPTZ,
    last_message_direction TEXT CHECK (last_message_direction IN ('in', 'out')),
    unread_count           INTEGER NOT NULL DEFAULT 0,
    status                 TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    labels                 TEXT[] NOT NULL DEFAULT '{}',
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (channel, chat_id)
);

CREATE INDEX IF NOT EXISTS idx_wa_conversations_last ON wa_conversations (last_message_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS wa_messages (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES wa_conversations(id) ON DELETE CASCADE,
    channel         TEXT NOT NULL CHECK (channel IN ('web', 'meta')),
    chat_id         TEXT NOT NULL,
    direction       TEXT NOT NULL CHECK (direction IN ('in', 'out')),
    -- text | image | video | audio | document | sticker | location | other
    type            TEXT NOT NULL DEFAULT 'text',
    body            TEXT,
    media_url       TEXT,
    media_mime      TEXT,
    -- in: received | out: pending → sent → delivered → read, or failed
    status          TEXT NOT NULL DEFAULT 'sent',
    wa_message_id   TEXT,
    -- set by the dashboard on send so the optimistic bubble can be matched to the row
    client_ref      TEXT,
    sender_name     TEXT,
    error           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_messages_conv_created ON wa_messages (conversation_id, created_at DESC);
-- a plain UNIQUE (NULLs never conflict) so ON CONFLICT (wa_message_id) can be inferred by PostgREST upserts
ALTER TABLE wa_messages ADD CONSTRAINT wa_messages_wa_message_id_key UNIQUE (wa_message_id);
CREATE INDEX IF NOT EXISTS idx_wa_messages_client_ref ON wa_messages (client_ref) WHERE client_ref IS NOT NULL;

-- Keep the conversation summary in step with its messages, so the list is one indexed read.
CREATE OR REPLACE FUNCTION wa_messages_after_insert() RETURNS TRIGGER AS $$
BEGIN
    UPDATE wa_conversations
    SET last_message_text = COALESCE(NEW.body, CASE WHEN NEW.type = 'text' THEN '' ELSE '[' || NEW.type || ']' END),
        last_message_at = NEW.created_at,
        last_message_direction = NEW.direction,
        unread_count = CASE WHEN NEW.direction = 'in' THEN unread_count + 1 ELSE unread_count END,
        status = 'open',
        updated_at = NOW()
    WHERE id = NEW.conversation_id
      AND (last_message_at IS NULL OR NEW.created_at >= last_message_at);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_wa_messages_after_insert ON wa_messages;
CREATE TRIGGER trg_wa_messages_after_insert
    AFTER INSERT ON wa_messages
    FOR EACH ROW EXECUTE FUNCTION wa_messages_after_insert();

CREATE TRIGGER trg_wa_conversations_updated_at
    BEFORE UPDATE ON wa_conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Realtime: the dashboard subscribes to both tables. FULL identity so UPDATE events
-- carry every column (needed to filter message updates by conversation_id).
ALTER TABLE wa_conversations REPLICA IDENTITY FULL;
ALTER TABLE wa_messages REPLICA IDENTITY FULL;
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE wa_conversations;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE wa_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE wa_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_wa_conversations" ON wa_conversations FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all_wa_messages" ON wa_messages FOR ALL TO service_role USING (true) WITH CHECK (true);
-- staff read straight from the browser; every write goes through the worker
CREATE POLICY "authenticated_read_wa_conversations" ON wa_conversations FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_wa_messages" ON wa_messages FOR SELECT TO authenticated USING (true);

-- Media bucket (public read URLs; nothing sensitive beyond what the chat already shows).
INSERT INTO storage.buckets (id, name, public)
VALUES ('wa-media', 'wa-media', true)
ON CONFLICT (id) DO NOTHING;
