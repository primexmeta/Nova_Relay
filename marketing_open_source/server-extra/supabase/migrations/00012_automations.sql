-- ============================================================
-- 00012_automations.sql
-- Automation cards on the WhatsApp Automation page.
--
-- Contract: apps/web only reads/writes `automations` (enabled + config JSON).
-- apps/worker executes the automations and owns `automation_state`.
-- ============================================================

CREATE TABLE IF NOT EXISTS automations (
    key         TEXT PRIMARY KEY,
    platform    automation_platform NOT NULL DEFAULT 'whatsapp',
    enabled     BOOLEAN NOT NULL DEFAULT FALSE,
    config      JSONB NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Worker-only runtime state (e.g. "AI paused for this contact after human handover").
CREATE TABLE IF NOT EXISTS automation_state (
    automation_key  TEXT NOT NULL REFERENCES automations(key) ON DELETE CASCADE,
    state_key       TEXT NOT NULL,
    data            JSONB NOT NULL DEFAULT '{}',
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (automation_key, state_key)
);

INSERT INTO automations (key) VALUES
    ('automod'),
    ('faq'),
    ('prompt_based'),
    ('conditions_based'),
    ('command_based'),
    ('giveaway'),
    ('invite_tracker'),
    ('scheduled_actions'),
    ('quiz_poll_challenge'),
    ('auto_translation'),
    ('hate_speech_prevention')
ON CONFLICT (key) DO NOTHING;

-- Carry the existing WhatsApp AI setup over to the Prompt-based card.
UPDATE automations a
SET enabled = COALESCE(s.ai_enabled, FALSE),
    config = jsonb_build_object(
        'system_prompt',       COALESCE(p.general_prompt, ''),
        'allowed_topics',      COALESCE(p.allowed_topics, '[]'::jsonb),
        'restricted_topics',   COALESCE(p.restricted_topics, '[]'::jsonb),
        'fallback_message',    COALESCE(p.fallback_message, ''),
        'fallback_mode',       COALESCE(p.fallback_mode::text, 'reply'),
        'tone',                COALESCE(p.tone::text, 'friendly'),
        'response_length',     COALESCE(p.response_length::text, 'medium'),
        'reply_delay_seconds', COALESCE(s.ai_reply_delay_seconds, 30)
    )
FROM ai_prompt_config p
LEFT JOIN automation_settings s ON s.platform = 'whatsapp'
WHERE a.key = 'prompt_based'
  AND p.platform = 'whatsapp'
  AND a.config = '{}'::jsonb;

ALTER TABLE automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_automations"
    ON automations FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_all_automation_state"
    ON automation_state FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TRIGGER trg_automations_updated_at
    BEFORE UPDATE ON automations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
