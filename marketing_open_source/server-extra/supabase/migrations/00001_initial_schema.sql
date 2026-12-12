


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."campaign_status" AS ENUM (
    'active',
    'inactive',
    'completed',
    'paused',
    'scheduled'
);


ALTER TYPE "public"."campaign_status" OWNER TO "postgres";


CREATE TYPE "public"."status" AS ENUM (
    'pending',
    'sent',
    'failed'
);


ALTER TYPE "public"."status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ensure_single_system_settings"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    -- Delete all other rows if more than one exists
    IF (SELECT COUNT(*) FROM system_settings) > 1 THEN
        DELETE FROM system_settings WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."ensure_single_system_settings"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ensure_single_whatsapp_settings"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    -- Delete all other rows if more than one exists
    IF (SELECT COUNT(*) FROM whatsapp_settings) > 1 THEN
        DELETE FROM whatsapp_settings WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."ensure_single_whatsapp_settings"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_whatsapp_audiences"() RETURNS TABLE("id" "uuid", "name" "text", "description" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
  SELECT id, name, description, created_at
  FROM whatsapp_audiences
  ORDER BY created_at DESC;
$$;


ALTER FUNCTION "public"."get_whatsapp_audiences"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_whatsapp_campaigns"() RETURNS TABLE("id" "uuid", "name" "text", "status" "text", "sent_at" timestamp with time zone, "created_at" timestamp with time zone, "delay_min_minutes" integer, "delay_max_minutes" integer, "audience_id" "uuid", "template_id" "uuid")
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
  SELECT id, name, status, sent_at, created_at, delay_min_minutes, delay_max_minutes, audience_id, template_id
  FROM whatsapp_campaigns
  ORDER BY created_at DESC;
$$;


ALTER FUNCTION "public"."get_whatsapp_campaigns"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_whatsapp_contacts"("p_audience_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("id" "uuid", "phone_number" "text", "name" "text", "company_name" "text", "status" "text", "custom_fields" "jsonb", "created_at" timestamp with time zone, "audience_id" "uuid", "subscription_status" "text", "source" "text")
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
  SELECT id, phone_number, name, company_name, status, custom_fields, created_at, audience_id, subscription_status, source
  FROM whatsapp_contacts 
  WHERE p_audience_id IS NULL OR audience_id = p_audience_id
  ORDER BY created_at DESC;
$$;


ALTER FUNCTION "public"."get_whatsapp_contacts"("p_audience_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_whatsapp_templates"() RETURNS TABLE("id" "uuid", "name" "text", "description" "text", "message_body" "text", "status" "text", "media_url" "text", "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
  SELECT id, name, description, message_body, status, media_url, created_at, updated_at
  FROM whatsapp_templates 
  ORDER BY created_at DESC;
$$;


ALTER FUNCTION "public"."get_whatsapp_templates"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ping"() RETURNS timestamp without time zone
    LANGUAGE "sql"
    AS $$
        SELECT now();
      $$;


ALTER FUNCTION "public"."ping"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_execution_time_on_insert"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
declare
    v_min int;
    v_max int;
    v_random_seconds int;
    v_last_execution_time timestamptz;
begin
    -- Get cooldown range (assuming only one row exists)
    select cooldown_min_seconds, cooldown_max_seconds
    into v_min, v_max
    from public.whatsapp_api_settings
    limit 1;

    -- Generate random seconds between min and max
    v_random_seconds := floor(random() * (v_max - v_min + 1) + v_min);

    -- Get the latest execution_time
    select execution_time
    into v_last_execution_time
    from public.whatsapp_inbox_messages
    where execution_time is not null
    order by execution_time desc
    limit 1;

    -- If no previous execution_time exists
    if v_last_execution_time is null then
        new.execution_time := now() + make_interval(secs => v_random_seconds);
    else
        -- If last execution_time is in the past
        if v_last_execution_time < now() then
            new.execution_time := now() + make_interval(secs => v_random_seconds);
        else
            new.execution_time := v_last_execution_time + make_interval(secs => v_random_seconds);
        end if;
    end if;

    return new;
end;
$$;


ALTER FUNCTION "public"."set_execution_time_on_insert"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."audiences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."audiences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaigns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "subject" "text" NOT NULL,
    "status" "public"."campaign_status" DEFAULT 'inactive'::"public"."campaign_status" NOT NULL,
    "sent_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "delay_min_minutes" integer DEFAULT 1 NOT NULL,
    "delay_max_minutes" integer DEFAULT 5 NOT NULL,
    "audience_id" "uuid",
    "template_id" "uuid"
);


ALTER TABLE "public"."campaigns" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."company_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "website" "text" DEFAULT ''::"text" NOT NULL,
    "logo_url" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."company_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "email" "text" NOT NULL,
    "company_name" "text",
    "status" "text" DEFAULT 'new'::"text",
    "custom_fields" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "audience_id" "uuid",
    "phone_number" "text",
    "company_url" "text",
    "subscription_status" "text" DEFAULT 'subscribed'::"text" NOT NULL,
    "source" "text"
);


ALTER TABLE "public"."contacts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_sending_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "contact_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "sent_at" timestamp with time zone,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."email_sending_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inbox_emails" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "resend_email_id" "text" NOT NULL,
    "from_email" "text" NOT NULL,
    "from_name" "text",
    "to_email" "text" NOT NULL,
    "to_name" "text",
    "subject" "text",
    "text_content" "text",
    "html_content" "text",
    "reply_to" "text",
    "cc" "text"[],
    "bcc" "text"[],
    "headers" "jsonb",
    "attachments" "jsonb",
    "raw_data" "jsonb",
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "read_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."inbox_emails" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_api_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "message_count" integer DEFAULT 100 NOT NULL,
    "time_frame_minutes" integer DEFAULT 60 NOT NULL,
    "break_min_minutes" integer DEFAULT 30 NOT NULL,
    "break_max_minutes" integer DEFAULT 60 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "cooldown_min_seconds" integer DEFAULT 2 NOT NULL,
    "cooldown_max_seconds" integer DEFAULT 5 NOT NULL,
    "phone_secret" "text" DEFAULT 'xyz'::"text" NOT NULL
);


ALTER TABLE "public"."whatsapp_api_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_inbox_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "to_number" "text" NOT NULL,
    "message_body" "text",
    "media_url" "text",
    "timestamp" timestamp with time zone DEFAULT "now"() NOT NULL,
    "status" "text",
    "raw_data" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "execution_time" timestamp with time zone
);


ALTER TABLE "public"."whatsapp_inbox_messages" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."inbox_updates_stats" AS
 SELECT "count"("wsl".*) AS "updates_count",
    "ws"."message_count",
    "ws"."time_frame_minutes",
    ("count"("wsl".*) > "ws"."message_count") AS "is_limit_exceeded"
   FROM ("public"."whatsapp_api_settings" "ws"
     LEFT JOIN "public"."whatsapp_inbox_messages" "wsl" ON ((("wsl"."status" = 'sent'::"text") AND ("wsl"."updated_at" >= ("now"() - (("ws"."time_frame_minutes" || ' minutes'::"text"))::interval)))))
  GROUP BY "ws"."id", "ws"."message_count", "ws"."time_frame_minutes";


ALTER VIEW "public"."inbox_updates_stats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."project_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "status" "text",
    "checked_at" timestamp without time zone DEFAULT "now"(),
    "updated_at" timestamp without time zone DEFAULT "now"()
);


ALTER TABLE "public"."project_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "key" "text" NOT NULL,
    "value" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "email_display_name" "text",
    "email_user" "text",
    "email_domain" "text"
);


ALTER TABLE "public"."settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."system_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_name" "text" DEFAULT 'Marketing AI'::"text" NOT NULL,
    "tagline" "text",
    "support_email" "text",
    "logo_url" "text",
    "favicon_url" "text",
    "primary_color" "text" DEFAULT '#1BA4E5'::"text",
    "secondary_color" "text" DEFAULT '#5866D2'::"text",
    "accent_color" "text" DEFAULT '#9534CF'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."system_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "body" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."templates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_sending_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "contact_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "sent_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "read_at" timestamp with time zone,
    "error_message" "text",
    "message_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."whatsapp_sending_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "message_count" integer DEFAULT 100 NOT NULL,
    "time_frame_minutes" integer DEFAULT 60 NOT NULL,
    "break_min_minutes" integer DEFAULT 5 NOT NULL,
    "break_max_minutes" integer DEFAULT 15 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "api_logs" "text",
    "campaign_logs" "text"
);


ALTER TABLE "public"."whatsapp_settings" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."updates_stats" AS
 SELECT "count"("wsl".*) AS "updates_count",
    "ws"."message_count",
    "ws"."time_frame_minutes",
    ("count"("wsl".*) > "ws"."message_count") AS "is_limit_exceeded"
   FROM ("public"."whatsapp_settings" "ws"
     LEFT JOIN "public"."whatsapp_sending_log" "wsl" ON ((("wsl"."status" = 'sent'::"text") AND ("wsl"."updated_at" >= ("now"() - (("ws"."time_frame_minutes" || ' minutes'::"text"))::interval)))))
  GROUP BY "ws"."id", "ws"."message_count", "ws"."time_frame_minutes";


ALTER VIEW "public"."updates_stats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."users_profile" (
    "id" "uuid" NOT NULL,
    "full_name" "text" DEFAULT ''::"text" NOT NULL,
    "role" "text" DEFAULT 'admin'::"text" NOT NULL,
    "company_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "users_profile_role_check" CHECK (("role" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'staff'::"text"])))
);


ALTER TABLE "public"."users_profile" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_audiences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_group" boolean DEFAULT false
);


ALTER TABLE "public"."whatsapp_audiences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_campaigns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "status" "public"."campaign_status" DEFAULT 'inactive'::"public"."campaign_status" NOT NULL,
    "sent_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "delay_min_minutes" integer DEFAULT 1 NOT NULL,
    "delay_max_minutes" integer DEFAULT 5 NOT NULL,
    "audience_id" "uuid",
    "template_id" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."whatsapp_campaigns" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_contacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "phone_number" "text" NOT NULL,
    "name" "text",
    "company_name" "text",
    "status" "text" DEFAULT 'new'::"text",
    "custom_fields" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "audience_id" "uuid",
    "subscription_status" "text" DEFAULT 'subscribed'::"text" NOT NULL,
    "source" "text"
);


ALTER TABLE "public"."whatsapp_contacts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."whatsapp_groups" (
    "id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "audience_id" "uuid" NOT NULL,
    "group_id" "text" NOT NULL,
    "group_name" "text"
);


ALTER TABLE "public"."whatsapp_groups" OWNER TO "postgres";


ALTER TABLE "public"."whatsapp_groups" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."whatsapp_groups_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."whatsapp_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "message_body" "text",
    "status" "text" DEFAULT 'draft'::"text",
    "media_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "description" "text"
);


ALTER TABLE "public"."whatsapp_templates" OWNER TO "postgres";


ALTER TABLE ONLY "public"."audiences"
    ADD CONSTRAINT "audiences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_settings"
    ADD CONSTRAINT "company_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_sending_log"
    ADD CONSTRAINT "email_sending_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inbox_emails"
    ADD CONSTRAINT "inbox_emails_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inbox_emails"
    ADD CONSTRAINT "inbox_emails_resend_email_id_key" UNIQUE ("resend_email_id");



ALTER TABLE ONLY "public"."project_logs"
    ADD CONSTRAINT "project_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."settings"
    ADD CONSTRAINT "settings_key_key" UNIQUE ("key");



ALTER TABLE ONLY "public"."settings"
    ADD CONSTRAINT "settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."system_settings"
    ADD CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."templates"
    ADD CONSTRAINT "templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."users_profile"
    ADD CONSTRAINT "users_profile_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_api_settings"
    ADD CONSTRAINT "whatsapp_api_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_audiences"
    ADD CONSTRAINT "whatsapp_audiences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_campaigns"
    ADD CONSTRAINT "whatsapp_campaigns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_contacts"
    ADD CONSTRAINT "whatsapp_contacts_phone_number_key" UNIQUE ("phone_number");



ALTER TABLE ONLY "public"."whatsapp_contacts"
    ADD CONSTRAINT "whatsapp_contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_groups"
    ADD CONSTRAINT "whatsapp_groups_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_inbox_messages"
    ADD CONSTRAINT "whatsapp_inbox_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_sending_log"
    ADD CONSTRAINT "whatsapp_sending_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_settings"
    ADD CONSTRAINT "whatsapp_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."whatsapp_templates"
    ADD CONSTRAINT "whatsapp_templates_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_email_sending_log_status_campaign" ON "public"."email_sending_log" USING "btree" ("status", "campaign_id");



CREATE INDEX "idx_inbox_emails_from_email" ON "public"."inbox_emails" USING "btree" ("from_email");



CREATE INDEX "idx_inbox_emails_received_at" ON "public"."inbox_emails" USING "btree" ("received_at" DESC);



CREATE INDEX "idx_inbox_emails_resend_email_id" ON "public"."inbox_emails" USING "btree" ("resend_email_id");



CREATE INDEX "idx_inbox_emails_to_email" ON "public"."inbox_emails" USING "btree" ("to_email");



CREATE INDEX "idx_whatsapp_contacts_audience" ON "public"."whatsapp_contacts" USING "btree" ("audience_id");



CREATE INDEX "idx_whatsapp_contacts_phone" ON "public"."whatsapp_contacts" USING "btree" ("phone_number");



CREATE INDEX "idx_whatsapp_inbox_timestamp" ON "public"."whatsapp_inbox_messages" USING "btree" ("timestamp" DESC);



CREATE INDEX "idx_whatsapp_sending_log_status_campaign" ON "public"."whatsapp_sending_log" USING "btree" ("status", "campaign_id");



CREATE INDEX "settings_key_idx" ON "public"."settings" USING "btree" ("key");



CREATE OR REPLACE TRIGGER "enforce_single_system_settings" AFTER INSERT ON "public"."system_settings" FOR EACH ROW EXECUTE FUNCTION "public"."ensure_single_system_settings"();



CREATE OR REPLACE TRIGGER "enforce_single_whatsapp_settings" AFTER INSERT ON "public"."whatsapp_settings" FOR EACH ROW EXECUTE FUNCTION "public"."ensure_single_whatsapp_settings"();



CREATE OR REPLACE TRIGGER "sending_updated_at" AFTER UPDATE ON "public"."audiences" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_set_execution_time" BEFORE INSERT ON "public"."whatsapp_inbox_messages" FOR EACH ROW EXECUTE FUNCTION "public"."set_execution_time_on_insert"();



CREATE OR REPLACE TRIGGER "update_campain_updated_at" AFTER UPDATE ON "public"."whatsapp_campaigns" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_settings_updated_at" BEFORE UPDATE ON "public"."settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_whatsapp_inbox_updated_at" BEFORE UPDATE ON "public"."whatsapp_inbox_messages" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_whatsapp_templates_updated_at" BEFORE UPDATE ON "public"."whatsapp_templates" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_audience_id_fkey" FOREIGN KEY ("audience_id") REFERENCES "public"."audiences"("id");



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_audience_id_fkey" FOREIGN KEY ("audience_id") REFERENCES "public"."audiences"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."email_sending_log"
    ADD CONSTRAINT "email_sending_log_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."email_sending_log"
    ADD CONSTRAINT "email_sending_log_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."users_profile"
    ADD CONSTRAINT "users_profile_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."company_settings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."users_profile"
    ADD CONSTRAINT "users_profile_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."whatsapp_campaigns"
    ADD CONSTRAINT "whatsapp_campaigns_audience_id_fkey" FOREIGN KEY ("audience_id") REFERENCES "public"."whatsapp_audiences"("id");



ALTER TABLE ONLY "public"."whatsapp_campaigns"
    ADD CONSTRAINT "whatsapp_campaigns_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "public"."whatsapp_templates"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."whatsapp_contacts"
    ADD CONSTRAINT "whatsapp_contacts_audience_id_fkey" FOREIGN KEY ("audience_id") REFERENCES "public"."whatsapp_audiences"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."whatsapp_groups"
    ADD CONSTRAINT "whatsapp_groups_audience_id_fkey" FOREIGN KEY ("audience_id") REFERENCES "public"."audiences"("id");



ALTER TABLE ONLY "public"."whatsapp_sending_log"
    ADD CONSTRAINT "whatsapp_sending_log_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."whatsapp_campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."whatsapp_sending_log"
    ADD CONSTRAINT "whatsapp_sending_log_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."whatsapp_contacts"("id") ON DELETE CASCADE;



CREATE POLICY "Admin and super_admin can update company" ON "public"."company_settings" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users_profile"
  WHERE (("users_profile"."id" = "auth"."uid"()) AND ("users_profile"."role" = ANY (ARRAY['admin'::"text", 'super_admin'::"text"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users_profile"
  WHERE (("users_profile"."id" = "auth"."uid"()) AND ("users_profile"."role" = ANY (ARRAY['admin'::"text", 'super_admin'::"text"]))))));



CREATE POLICY "Allow Update for anon" ON "public"."whatsapp_inbox_messages" FOR UPDATE USING (true);



CREATE POLICY "Allow all operations on settings" ON "public"."settings" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all operations on system_settings" ON "public"."system_settings" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all operations on whatsapp_settings" ON "public"."whatsapp_settings" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to delete audiences" ON "public"."audiences" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete campaigns" ON "public"."campaigns" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete contacts" ON "public"."contacts" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete email_sending_log" ON "public"."email_sending_log" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete templates" ON "public"."templates" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete whatsapp_audiences" ON "public"."whatsapp_audiences" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete whatsapp_campaigns" ON "public"."whatsapp_campaigns" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete whatsapp_contacts" ON "public"."whatsapp_contacts" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete whatsapp_sending_log" ON "public"."whatsapp_sending_log" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to delete whatsapp_templates" ON "public"."whatsapp_templates" FOR DELETE TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to insert audiences" ON "public"."audiences" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert campaigns" ON "public"."campaigns" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert contacts" ON "public"."contacts" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert email_sending_log" ON "public"."email_sending_log" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert templates" ON "public"."templates" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert whatsapp_audiences" ON "public"."whatsapp_audiences" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert whatsapp_campaigns" ON "public"."whatsapp_campaigns" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert whatsapp_contacts" ON "public"."whatsapp_contacts" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert whatsapp_sending_log" ON "public"."whatsapp_sending_log" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to insert whatsapp_templates" ON "public"."whatsapp_templates" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Allow authenticated users to read audiences" ON "public"."audiences" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to read campaigns" ON "public"."campaigns" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to read contacts" ON "public"."contacts" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to read email_sending_log" ON "public"."email_sending_log" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to read templates" ON "public"."templates" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to read whatsapp_audiences" ON "public"."whatsapp_audiences" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Allow authenticated users to read whatsapp_campaigns" ON "public"."whatsapp_campaigns" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Allow authenticated users to read whatsapp_contacts" ON "public"."whatsapp_contacts" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Allow authenticated users to read whatsapp_sending_log" ON "public"."whatsapp_sending_log" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Allow authenticated users to read whatsapp_templates" ON "public"."whatsapp_templates" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Allow authenticated users to update audiences" ON "public"."audiences" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update campaigns" ON "public"."campaigns" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update contacts" ON "public"."contacts" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update email_sending_log" ON "public"."email_sending_log" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update templates" ON "public"."templates" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update whatsapp_audiences" ON "public"."whatsapp_audiences" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update whatsapp_campaigns" ON "public"."whatsapp_campaigns" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update whatsapp_contacts" ON "public"."whatsapp_contacts" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update whatsapp_sending_log" ON "public"."whatsapp_sending_log" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);



CREATE POLICY "Allow authenticated users to update whatsapp_templates" ON "public"."whatsapp_templates" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);



CREATE POLICY "Allow insert for anon" ON "public"."whatsapp_inbox_messages" FOR INSERT TO "anon" WITH CHECK (true);



CREATE POLICY "Allow public to update subscription status" ON "public"."contacts" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);



CREATE POLICY "Allow public to update whatsapp subscription status" ON "public"."whatsapp_contacts" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);



CREATE POLICY "Allow select for anon" ON "public"."whatsapp_api_settings" FOR SELECT TO "anon" USING (true);



CREATE POLICY "Allow select for anon" ON "public"."whatsapp_campaigns" FOR SELECT TO "anon" USING (true);



CREATE POLICY "Allow select for anon" ON "public"."whatsapp_inbox_messages" FOR SELECT USING (true);



CREATE POLICY "Allow select for anon" ON "public"."whatsapp_settings" FOR SELECT TO "anon" USING (true);



CREATE POLICY "Allow update for anon" ON "public"."whatsapp_campaigns" FOR UPDATE USING (true);



CREATE POLICY "Only super_admin can insert company" ON "public"."company_settings" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users_profile" "up"
  WHERE (("up"."id" = "auth"."uid"()) AND ("up"."role" = 'super_admin'::"text")))));



CREATE POLICY "Service role can manage all inbox emails" ON "public"."inbox_emails" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage whatsapp inbox" ON "public"."whatsapp_inbox_messages" USING (true) WITH CHECK (true);



CREATE POLICY "Users can view their own company" ON "public"."company_settings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users_profile"
  WHERE (("users_profile"."id" = "auth"."uid"()) AND ("users_profile"."company_id" = "company_settings"."id")))));



ALTER TABLE "public"."audiences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaigns" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_sending_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inbox_emails" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."system_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_api_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_audiences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_campaigns" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_groups" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_inbox_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_sending_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."whatsapp_templates" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

























































































































































GRANT ALL ON FUNCTION "public"."ensure_single_system_settings"() TO "anon";
GRANT ALL ON FUNCTION "public"."ensure_single_system_settings"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."ensure_single_system_settings"() TO "service_role";



GRANT ALL ON FUNCTION "public"."ensure_single_whatsapp_settings"() TO "anon";
GRANT ALL ON FUNCTION "public"."ensure_single_whatsapp_settings"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."ensure_single_whatsapp_settings"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_whatsapp_audiences"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_whatsapp_audiences"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_whatsapp_audiences"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_whatsapp_campaigns"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_whatsapp_campaigns"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_whatsapp_campaigns"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_whatsapp_contacts"("p_audience_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_whatsapp_contacts"("p_audience_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_whatsapp_contacts"("p_audience_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_whatsapp_templates"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_whatsapp_templates"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_whatsapp_templates"() TO "service_role";



GRANT ALL ON FUNCTION "public"."ping"() TO "anon";
GRANT ALL ON FUNCTION "public"."ping"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."ping"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_execution_time_on_insert"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_execution_time_on_insert"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_execution_time_on_insert"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";


















GRANT ALL ON TABLE "public"."audiences" TO "anon";
GRANT ALL ON TABLE "public"."audiences" TO "authenticated";
GRANT ALL ON TABLE "public"."audiences" TO "service_role";



GRANT ALL ON TABLE "public"."campaigns" TO "anon";
GRANT ALL ON TABLE "public"."campaigns" TO "authenticated";
GRANT ALL ON TABLE "public"."campaigns" TO "service_role";



GRANT ALL ON TABLE "public"."company_settings" TO "anon";
GRANT ALL ON TABLE "public"."company_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."company_settings" TO "service_role";



GRANT ALL ON TABLE "public"."contacts" TO "anon";
GRANT ALL ON TABLE "public"."contacts" TO "authenticated";
GRANT ALL ON TABLE "public"."contacts" TO "service_role";



GRANT ALL ON TABLE "public"."email_sending_log" TO "anon";
GRANT ALL ON TABLE "public"."email_sending_log" TO "authenticated";
GRANT ALL ON TABLE "public"."email_sending_log" TO "service_role";



GRANT ALL ON TABLE "public"."inbox_emails" TO "anon";
GRANT ALL ON TABLE "public"."inbox_emails" TO "authenticated";
GRANT ALL ON TABLE "public"."inbox_emails" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_api_settings" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_api_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_api_settings" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_inbox_messages" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_inbox_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_inbox_messages" TO "service_role";



GRANT ALL ON TABLE "public"."inbox_updates_stats" TO "anon";
GRANT ALL ON TABLE "public"."inbox_updates_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."inbox_updates_stats" TO "service_role";



GRANT ALL ON TABLE "public"."project_logs" TO "anon";
GRANT ALL ON TABLE "public"."project_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."project_logs" TO "service_role";



GRANT ALL ON TABLE "public"."settings" TO "anon";
GRANT ALL ON TABLE "public"."settings" TO "authenticated";
GRANT ALL ON TABLE "public"."settings" TO "service_role";



GRANT ALL ON TABLE "public"."system_settings" TO "anon";
GRANT ALL ON TABLE "public"."system_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."system_settings" TO "service_role";



GRANT ALL ON TABLE "public"."templates" TO "anon";
GRANT ALL ON TABLE "public"."templates" TO "authenticated";
GRANT ALL ON TABLE "public"."templates" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_sending_log" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_sending_log" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_sending_log" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_settings" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_settings" TO "service_role";



GRANT ALL ON TABLE "public"."updates_stats" TO "anon";
GRANT ALL ON TABLE "public"."updates_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."updates_stats" TO "service_role";



GRANT ALL ON TABLE "public"."users_profile" TO "anon";
GRANT ALL ON TABLE "public"."users_profile" TO "authenticated";
GRANT ALL ON TABLE "public"."users_profile" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_audiences" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_audiences" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_audiences" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_campaigns" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_campaigns" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_campaigns" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_contacts" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_contacts" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_contacts" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_groups" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_groups" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_groups" TO "service_role";



GRANT ALL ON SEQUENCE "public"."whatsapp_groups_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."whatsapp_groups_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."whatsapp_groups_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_templates" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_templates" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































