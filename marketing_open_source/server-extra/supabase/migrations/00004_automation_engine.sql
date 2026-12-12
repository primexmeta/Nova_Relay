-- ============================================================
-- 00004_automation_engine.sql
-- AI + Conditional Automation Engine
-- ============================================================

-- Enum for fallback behavior
CREATE TYPE fallback_mode AS ENUM ('reply', 'silent');
-- Enum for response tone
CREATE TYPE response_tone AS ENUM ('friendly', 'professional', 'salesy', 'formal');
-- Enum for response length
CREATE TYPE response_length_type AS ENUM ('short', 'medium', 'detailed');
-- Platform for automation config
CREATE TYPE automation_platform AS ENUM ('whatsapp', 'email');

-- ============================================================
-- 1. AI Prompt Configuration (per platform)
-- ============================================================
CREATE TABLE IF NOT EXISTS ai_prompt_config (
    id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    platform            automation_platform NOT NULL DEFAULT 'whatsapp',
    general_prompt      TEXT NOT NULL DEFAULT '',
    allowed_topics      JSONB NOT NULL DEFAULT '[]',
    restricted_topics   JSONB NOT NULL DEFAULT '[]',
    fallback_message    TEXT NOT NULL DEFAULT 'Sorry, I can only help with our services.',
    fallback_mode       fallback_mode NOT NULL DEFAULT 'reply',
    tone                response_tone NOT NULL DEFAULT 'friendly',
    response_length     response_length_type NOT NULL DEFAULT 'medium',
    formatting_rules    JSONB NOT NULL DEFAULT '{}',
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (platform)
);

-- Seed default rows
INSERT INTO ai_prompt_config (platform, general_prompt)
VALUES
    ('whatsapp', 'You are a helpful assistant. Answer queries related to our services politely and concisely.'),
    ('email', 'You are an email support assistant. Help users with their email queries professionally.')
ON CONFLICT (platform) DO NOTHING;

-- ============================================================
-- 2. Automation Global Settings (per platform)
-- ============================================================
CREATE TABLE IF NOT EXISTS automation_settings (
    id                      UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    platform                automation_platform NOT NULL DEFAULT 'whatsapp',
    ai_enabled              BOOLEAN NOT NULL DEFAULT FALSE,
    conditional_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
    ai_reply_delay_seconds  INTEGER NOT NULL DEFAULT 30,  -- wait before replying (burst guard)
    created_at              TIMESTAMPTZ DEFAULT NOW(),
    updated_at              TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (platform)
);

-- Seed defaults
INSERT INTO automation_settings (platform)
VALUES ('whatsapp'), ('email')
ON CONFLICT (platform) DO NOTHING;

-- ============================================================
-- 3. Conditional Automation Flows
-- ============================================================
CREATE TABLE IF NOT EXISTS conditional_flows (
    id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    platform    automation_platform NOT NULL DEFAULT 'whatsapp',
    name        TEXT NOT NULL,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    trigger_keywords JSONB NOT NULL DEFAULT '[]',  -- array of strings that start this flow
    steps       JSONB NOT NULL DEFAULT '[]',        -- full flow tree (see below)
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- steps JSONB schema (each step):
-- {
--   "id": "step_1",
--   "message": "Hello! Choose an option:\n1. Support\n2. Sales\n3. Billing",
--   "options": [
--     { "match": ["1", "support"], "next_step": "step_support" },
--     { "match": ["2", "sales"],   "next_step": "step_sales" }
--   ],
--   "fallback_step": null   -- null = end flow
-- }

-- ============================================================
-- 4. Conditional Flow Sessions (active user sessions)
-- ============================================================
CREATE TABLE IF NOT EXISTS conditional_flow_sessions (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    platform        automation_platform NOT NULL DEFAULT 'whatsapp',
    contact_number  TEXT NOT NULL,
    flow_id         UUID REFERENCES conditional_flows(id) ON DELETE CASCADE,
    current_step_id TEXT NOT NULL,
    started_at      TIMESTAMPTZ DEFAULT NOW(),
    last_activity   TIMESTAMPTZ DEFAULT NOW(),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (platform, contact_number)  -- one session per contact per platform
);

-- ============================================================
-- RLS Policies
-- ============================================================
ALTER TABLE ai_prompt_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE conditional_flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE conditional_flow_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_ai_prompt_config"
    ON ai_prompt_config FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_automation_settings"
    ON automation_settings FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_conditional_flows"
    ON conditional_flows FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_conditional_flow_sessions"
    ON conditional_flow_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================
-- Updated_at trigger helper
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ai_prompt_config_updated_at
    BEFORE UPDATE ON ai_prompt_config
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_automation_settings_updated_at
    BEFORE UPDATE ON automation_settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_conditional_flows_updated_at
    BEFORE UPDATE ON conditional_flows
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
