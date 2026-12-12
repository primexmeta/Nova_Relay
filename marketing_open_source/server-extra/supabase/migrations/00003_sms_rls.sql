-- ============================================================
-- RLS for SMS Marketing Tables
-- Mirrors the WhatsApp RLS policy pattern exactly.
-- ============================================================

-- Enable RLS on all SMS tables
ALTER TABLE "public"."sms_audiences"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."sms_templates"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."sms_settings"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."sms_campaigns"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."sms_contacts"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."sms_sending_log"   ENABLE ROW LEVEL SECURITY;

-- ── sms_audiences ────────────────────────────────────────────
CREATE POLICY "Allow authenticated users to read sms_audiences"
    ON "public"."sms_audiences" FOR SELECT TO "authenticated", "anon" USING (true);

CREATE POLICY "Allow authenticated users to insert sms_audiences"
    ON "public"."sms_audiences" FOR INSERT TO "authenticated" WITH CHECK (true);

CREATE POLICY "Allow authenticated users to update sms_audiences"
    ON "public"."sms_audiences" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users to delete sms_audiences"
    ON "public"."sms_audiences" FOR DELETE TO "authenticated" USING (true);

-- ── sms_templates ────────────────────────────────────────────
CREATE POLICY "Allow authenticated users to read sms_templates"
    ON "public"."sms_templates" FOR SELECT TO "authenticated", "anon" USING (true);

CREATE POLICY "Allow authenticated users to insert sms_templates"
    ON "public"."sms_templates" FOR INSERT TO "authenticated" WITH CHECK (true);

CREATE POLICY "Allow authenticated users to update sms_templates"
    ON "public"."sms_templates" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users to delete sms_templates"
    ON "public"."sms_templates" FOR DELETE TO "authenticated" USING (true);

-- ── sms_settings ─────────────────────────────────────────────
-- Backend reads settings using anon key; allow full access like whatsapp_settings
CREATE POLICY "Allow all operations on sms_settings"
    ON "public"."sms_settings" USING (true) WITH CHECK (true);

-- ── sms_campaigns ────────────────────────────────────────────
CREATE POLICY "Allow authenticated users to read sms_campaigns"
    ON "public"."sms_campaigns" FOR SELECT TO "authenticated", "anon" USING (true);

CREATE POLICY "Allow authenticated users to insert sms_campaigns"
    ON "public"."sms_campaigns" FOR INSERT TO "authenticated" WITH CHECK (true);

-- anon included for UPDATE because the backend (anon key) updates campaign status
CREATE POLICY "Allow authenticated users to update sms_campaigns"
    ON "public"."sms_campaigns" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users to delete sms_campaigns"
    ON "public"."sms_campaigns" FOR DELETE TO "authenticated" USING (true);

-- ── sms_contacts ─────────────────────────────────────────────
CREATE POLICY "Allow authenticated users to read sms_contacts"
    ON "public"."sms_contacts" FOR SELECT TO "authenticated", "anon" USING (true);

-- anon included for INSERT because the backend upserts contacts using anon key
CREATE POLICY "Allow authenticated users to insert sms_contacts"
    ON "public"."sms_contacts" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);

CREATE POLICY "Allow authenticated users to update sms_contacts"
    ON "public"."sms_contacts" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users to delete sms_contacts"
    ON "public"."sms_contacts" FOR DELETE TO "authenticated" USING (true);

-- ── sms_sending_log ──────────────────────────────────────────
CREATE POLICY "Allow authenticated users to read sms_sending_log"
    ON "public"."sms_sending_log" FOR SELECT TO "authenticated", "anon" USING (true);

CREATE POLICY "Allow authenticated users to insert sms_sending_log"
    ON "public"."sms_sending_log" FOR INSERT TO "authenticated" WITH CHECK (true);

-- anon included for UPDATE because the backend (anon key) updates log status after sending
CREATE POLICY "Allow authenticated users to update sms_sending_log"
    ON "public"."sms_sending_log" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users to delete sms_sending_log"
    ON "public"."sms_sending_log" FOR DELETE TO "authenticated" USING (true);
