-- ============================================================
-- 00016_wa_inbox_contact_actions.sql
-- Chat header actions: block / unblock (mirrors the channel's block list) and rename.
-- ============================================================

ALTER TABLE wa_conversations ADD COLUMN IF NOT EXISTS blocked BOOLEAN NOT NULL DEFAULT FALSE;
