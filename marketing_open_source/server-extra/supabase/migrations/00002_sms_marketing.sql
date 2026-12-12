-- ============================================================
-- SMS Marketing Tables
-- Mirrors the WhatsApp marketing table structure exactly.
-- ============================================================

-- SMS Audiences (mirror of whatsapp_audiences)
CREATE TABLE IF NOT EXISTS sms_audiences (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    description text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- SMS Templates (mirror of whatsapp_templates)
CREATE TABLE IF NOT EXISTS sms_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    message_body text,
    description text,
    status text DEFAULT 'active',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- SMS Settings (mirror of whatsapp_settings — caps / rate limits)
CREATE TABLE IF NOT EXISTS sms_settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    message_count integer NOT NULL DEFAULT 100,
    time_frame_minutes integer NOT NULL DEFAULT 60,
    break_min_minutes integer NOT NULL DEFAULT 5,
    break_max_minutes integer NOT NULL DEFAULT 15,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- SMS Campaigns (mirror of whatsapp_campaigns)
CREATE TABLE IF NOT EXISTS sms_campaigns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    audience_id uuid REFERENCES sms_audiences(id) ON DELETE SET NULL,
    template_id uuid REFERENCES sms_templates(id) ON DELETE SET NULL,
    status campaign_status NOT NULL DEFAULT 'active',
    delay_min_minutes integer NOT NULL DEFAULT 0,
    delay_max_minutes integer NOT NULL DEFAULT 1,
    sent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- SMS Contacts (mirror of whatsapp_contacts)
CREATE TABLE IF NOT EXISTS sms_contacts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number text NOT NULL,
    name text,
    company_name text,
    audience_id uuid REFERENCES sms_audiences(id) ON DELETE SET NULL,
    status text DEFAULT 'new',
    subscription_status text NOT NULL DEFAULT 'subscribed',
    source text,
    custom_fields jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- SMS Sending Log (mirror of whatsapp_sending_log)
CREATE TABLE IF NOT EXISTS sms_sending_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id uuid NOT NULL REFERENCES sms_campaigns(id) ON DELETE CASCADE,
    contact_id uuid NOT NULL REFERENCES sms_contacts(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'pending',
    message_sid text,          -- Twilio message SID
    sent_at timestamptz,
    delivered_at timestamptz,
    error_message text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- SMS Stats View (mirror of updates_stats used for WhatsApp rate limiting)
CREATE OR REPLACE VIEW sms_stats AS
SELECT
    COUNT(*) FILTER (WHERE sl.sent_at > now() - (s.time_frame_minutes * interval '1 minute')) AS updates_count,
    s.message_count,
    s.time_frame_minutes,
    COUNT(*) FILTER (WHERE sl.sent_at > now() - (s.time_frame_minutes * interval '1 minute')) >= s.message_count AS is_limit_exceeded
FROM sms_settings s
LEFT JOIN sms_sending_log sl ON sl.status = 'sent'
GROUP BY s.message_count, s.time_frame_minutes;

-- Seed default SMS settings (one row)
INSERT INTO sms_settings (message_count, time_frame_minutes, break_min_minutes, break_max_minutes)
SELECT 100, 60, 5, 15
WHERE NOT EXISTS (SELECT 1 FROM sms_settings);
