-- ---------------------------------------------------------------------------
-- Per-call token usage and cost for every Claude request, plus the feature
-- that made it (so the AI logs can be broken down by automation / builder).
-- ---------------------------------------------------------------------------

ALTER TABLE ai_interaction_log
    ADD COLUMN IF NOT EXISTS feature        TEXT,
    ADD COLUMN IF NOT EXISTS input_tokens   INTEGER,
    ADD COLUMN IF NOT EXISTS output_tokens  INTEGER,
    ADD COLUMN IF NOT EXISTS cost_usd       NUMERIC(12, 6);

CREATE INDEX IF NOT EXISTS idx_ai_interaction_log_feature_created
    ON ai_interaction_log (feature, created_at DESC);
