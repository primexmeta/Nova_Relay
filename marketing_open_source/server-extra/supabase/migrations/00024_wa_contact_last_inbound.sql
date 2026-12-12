-- ============================================================
-- 00024_wa_contact_last_inbound.sql
-- One row per contact with their most recent inbound WhatsApp message --
-- lets the Re-engagement automation (automations.key = 're_engagement') find
-- dormant contacts without a bespoke aggregate query in the app layer.
-- ============================================================

CREATE OR REPLACE VIEW wa_contact_last_inbound AS
    SELECT to_number AS chat_id, MAX(timestamp) AS last_inbound_at
    FROM whatsapp_inbox_messages
    WHERE status = 'received'
    GROUP BY to_number;
