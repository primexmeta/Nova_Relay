-- ---------------------------------------------------------------------------
-- Store the exact final prompt payload sent to Claude
-- ---------------------------------------------------------------------------

ALTER TABLE IF EXISTS ai_interaction_log
    ADD COLUMN IF NOT EXISTS final_prompt TEXT;
