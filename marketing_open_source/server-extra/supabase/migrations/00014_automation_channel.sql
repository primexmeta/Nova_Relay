-- ============================================================
-- 00014_automation_channel.sql
-- Each automation card runs on exactly one channel:
--   'web'  = the QR-linked number via whatsapp-web.js (default)
--   'meta' = the WhatsApp Business Platform (Meta Cloud API)
-- Switching the channel in the dashboard turns the other one off, because
-- there is a single `channel` value per card.
--
-- The pseudo-row 'meta_api' is not a card: its config holds the Cloud API
-- connection (phone_number_id, access_token, verify_token, app_secret) and
-- automation_state rows under it hold channel-level worker state (recent
-- contacts, interactive menu → option labels).
-- ============================================================

ALTER TABLE automations
    ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'web'
    CHECK (channel IN ('web', 'meta'));

INSERT INTO automations (key) VALUES ('meta_api') ON CONFLICT (key) DO NOTHING;
