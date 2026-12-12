--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: audience_type_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.audience_type_enum AS ENUM (
    'whatsapp',
    'instagram',
    'sms',
    'email'
);


--
-- Name: automation_platform; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.automation_platform AS ENUM (
    'whatsapp',
    'email'
);


--
-- Name: campaign_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.campaign_status AS ENUM (
    'active',
    'inactive',
    'completed',
    'paused',
    'scheduled'
);


--
-- Name: fallback_mode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.fallback_mode AS ENUM (
    'reply',
    'silent'
);


--
-- Name: response_length_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.response_length_type AS ENUM (
    'short',
    'medium',
    'detailed'
);


--
-- Name: response_tone; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.response_tone AS ENUM (
    'friendly',
    'professional',
    'salesy',
    'formal'
);


--
-- Name: status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.status AS ENUM (
    'pending',
    'sent',
    'failed'
);


--
-- Name: task_status_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.task_status_enum AS ENUM (
    'active',
    'inactive'
);


--
-- Name: ensure_single_system_settings(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ensure_single_system_settings() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- Delete all other rows if more than one exists
    IF (SELECT COUNT(*) FROM system_settings) > 1 THEN
        DELETE FROM system_settings WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: ensure_single_whatsapp_settings(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ensure_single_whatsapp_settings() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- Delete all other rows if more than one exists
    IF (SELECT COUNT(*) FROM whatsapp_settings) > 1 THEN
        DELETE FROM whatsapp_settings WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: get_whatsapp_audiences(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_whatsapp_audiences() RETURNS TABLE(id uuid, name text, description text, created_at timestamp with time zone)
    LANGUAGE sql SECURITY DEFINER
    AS $$
  SELECT id, name, description, created_at
  FROM whatsapp_audiences
  ORDER BY created_at DESC;
$$;


--
-- Name: get_whatsapp_campaigns(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_whatsapp_campaigns() RETURNS TABLE(id uuid, name text, status text, sent_at timestamp with time zone, created_at timestamp with time zone, delay_min_minutes integer, delay_max_minutes integer, audience_id uuid, template_id uuid)
    LANGUAGE sql SECURITY DEFINER
    AS $$
  SELECT id, name, status, sent_at, created_at, delay_min_minutes, delay_max_minutes, audience_id, template_id
  FROM whatsapp_campaigns
  ORDER BY created_at DESC;
$$;


--
-- Name: get_whatsapp_contacts(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_whatsapp_contacts(p_audience_id uuid DEFAULT NULL::uuid) RETURNS TABLE(id uuid, phone_number text, name text, company_name text, status text, custom_fields jsonb, created_at timestamp with time zone, audience_id uuid, subscription_status text, source text)
    LANGUAGE sql SECURITY DEFINER
    AS $$
  SELECT id, phone_number, name, company_name, status, custom_fields, created_at, audience_id, subscription_status, source
  FROM whatsapp_contacts 
  WHERE p_audience_id IS NULL OR audience_id = p_audience_id
  ORDER BY created_at DESC;
$$;


--
-- Name: get_whatsapp_templates(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_whatsapp_templates() RETURNS TABLE(id uuid, name text, description text, message_body text, status text, media_url text, created_at timestamp with time zone, updated_at timestamp with time zone)
    LANGUAGE sql SECURITY DEFINER
    AS $$
  SELECT id, name, description, message_body, status, media_url, created_at, updated_at
  FROM whatsapp_templates 
  ORDER BY created_at DESC;
$$;


--
-- Name: ping(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ping() RETURNS timestamp without time zone
    LANGUAGE sql
    AS $$
        SELECT now();
      $$;


--
-- Name: set_execution_time_on_insert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_execution_time_on_insert() RETURNS trigger
    LANGUAGE plpgsql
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


--
-- Name: update_email_audience_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_email_audience_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


--
-- Name: update_whatsapp_audience_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_whatsapp_audience_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: ai_interaction_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_interaction_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    platform public.automation_platform NOT NULL,
    contact_identifier text NOT NULL,
    model text NOT NULL,
    status text NOT NULL,
    system_prompt text,
    user_input text,
    request_messages jsonb DEFAULT '[]'::jsonb NOT NULL,
    response_text text,
    raw_response jsonb,
    error_message text,
    latency_ms integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    final_prompt text,
    feature text,
    input_tokens integer,
    output_tokens integer,
    cost_usd numeric(12,6),
    CONSTRAINT ai_interaction_log_status_check CHECK ((status = ANY (ARRAY['success'::text, 'error'::text])))
);


--
-- Name: ai_prompt_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_prompt_config (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    platform public.automation_platform DEFAULT 'whatsapp'::public.automation_platform NOT NULL,
    general_prompt text DEFAULT ''::text NOT NULL,
    allowed_topics jsonb DEFAULT '[]'::jsonb NOT NULL,
    restricted_topics jsonb DEFAULT '[]'::jsonb NOT NULL,
    fallback_message text DEFAULT 'Sorry, I can only help with our services.'::text NOT NULL,
    fallback_mode public.fallback_mode DEFAULT 'reply'::public.fallback_mode NOT NULL,
    tone public.response_tone DEFAULT 'friendly'::public.response_tone NOT NULL,
    response_length public.response_length_type DEFAULT 'medium'::public.response_length_type NOT NULL,
    formatting_rules jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: audiences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audiences (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: auto_reply_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auto_reply_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    platform public.automation_platform NOT NULL,
    contact_identifier text NOT NULL,
    reply_type text NOT NULL,
    trigger_text text,
    reply_text text,
    flow_id uuid,
    flow_step_id text,
    sent_at timestamp with time zone DEFAULT now(),
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: automation_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.automation_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    platform public.automation_platform DEFAULT 'whatsapp'::public.automation_platform NOT NULL,
    ai_enabled boolean DEFAULT false NOT NULL,
    conditional_enabled boolean DEFAULT false NOT NULL,
    ai_reply_delay_seconds integer DEFAULT 30 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: automation_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.automation_state (
    automation_key text NOT NULL,
    state_key text NOT NULL,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: automation_submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.automation_submissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    automation_key text NOT NULL,
    ref text NOT NULL,
    source text NOT NULL,
    chat_id text NOT NULL,
    contact_id text NOT NULL,
    contact_name text,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: automations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.automations (
    key text NOT NULL,
    platform public.automation_platform DEFAULT 'whatsapp'::public.automation_platform NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    channel text DEFAULT 'web'::text NOT NULL,
    CONSTRAINT automations_channel_check CHECK ((channel = ANY (ARRAY['web'::text, 'meta'::text])))
);


--
-- Name: campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    subject text NOT NULL,
    status public.campaign_status DEFAULT 'inactive'::public.campaign_status NOT NULL,
    sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    delay_min_minutes integer DEFAULT 1 NOT NULL,
    delay_max_minutes integer DEFAULT 5 NOT NULL,
    audience_id uuid,
    template_id uuid
);


--
-- Name: company_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.company_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    website text DEFAULT ''::text NOT NULL,
    logo_url text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: conditional_flow_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conditional_flow_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    platform public.automation_platform DEFAULT 'whatsapp'::public.automation_platform NOT NULL,
    contact_number text NOT NULL,
    flow_id uuid,
    current_step_id text NOT NULL,
    started_at timestamp with time zone DEFAULT now(),
    last_activity timestamp with time zone DEFAULT now(),
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: conditional_flows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conditional_flows (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    platform public.automation_platform DEFAULT 'whatsapp'::public.automation_platform NOT NULL,
    name text NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    trigger_keywords jsonb DEFAULT '[]'::jsonb NOT NULL,
    steps jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    company_name text,
    status text DEFAULT 'new'::text,
    custom_fields jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    audience_id uuid,
    phone_number text,
    company_url text,
    subscription_status text DEFAULT 'subscribed'::text NOT NULL,
    source text
);


--
-- Name: email_audience_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_audience_contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    audience_id uuid NOT NULL,
    email text NOT NULL,
    name text,
    ai_auto_reply boolean DEFAULT false NOT NULL,
    custom_fields jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: email_conversation_summaries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_conversation_summaries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contact_email text NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    email_count integer DEFAULT 0 NOT NULL,
    last_summarized_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: email_sending_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_sending_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    contact_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    sent_at timestamp with time zone,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: inbox_emails; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inbox_emails (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    resend_email_id text NOT NULL,
    from_email text NOT NULL,
    from_name text,
    to_email text NOT NULL,
    to_name text,
    subject text,
    text_content text,
    html_content text,
    reply_to text,
    cc text[],
    bcc text[],
    headers jsonb,
    attachments jsonb,
    raw_data jsonb,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    auto_replied_at timestamp with time zone,
    is_opted_out boolean DEFAULT false
);


--
-- Name: whatsapp_api_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_api_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    message_count integer DEFAULT 100 NOT NULL,
    time_frame_minutes integer DEFAULT 60 NOT NULL,
    break_min_minutes integer DEFAULT 30 NOT NULL,
    break_max_minutes integer DEFAULT 60 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    cooldown_min_seconds integer DEFAULT 2 NOT NULL,
    cooldown_max_seconds integer DEFAULT 5 NOT NULL,
    phone_secret text DEFAULT 'xyz'::text NOT NULL,
    phone_number text NOT NULL
);


--
-- Name: whatsapp_inbox_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_inbox_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    to_number text NOT NULL,
    message_body text,
    media_url text,
    "timestamp" timestamp with time zone DEFAULT now() NOT NULL,
    status text,
    raw_data jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    execution_time timestamp with time zone,
    auto_replied_at timestamp with time zone,
    is_opted_out boolean DEFAULT false
);


--
-- Name: inbox_updates_stats; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.inbox_updates_stats AS
 SELECT count(wsl.*) AS updates_count,
    ws.message_count,
    ws.time_frame_minutes,
    (count(wsl.*) > ws.message_count) AS is_limit_exceeded
   FROM (public.whatsapp_api_settings ws
     LEFT JOIN public.whatsapp_inbox_messages wsl ON (((wsl.status = 'sent'::text) AND (wsl.updated_at >= (now() - ((ws.time_frame_minutes || ' minutes'::text))::interval)))))
  GROUP BY ws.id, ws.message_count, ws.time_frame_minutes;


--
-- Name: instagram_inbox; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.instagram_inbox (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    message_id text NOT NULL,
    conversation_id text NOT NULL,
    from_id text,
    to_id text,
    text text,
    created_time timestamp with time zone,
    synced_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: leads_extractor_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leads_extractor_tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    prompt text NOT NULL,
    audience_type public.audience_type_enum NOT NULL,
    audience_id integer,
    start_time timestamp with time zone NOT NULL,
    end_time timestamp with time zone,
    gap_interval text,
    status public.task_status_enum DEFAULT 'active'::public.task_status_enum NOT NULL,
    ignore_previous_runs boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT leads_extractor_tasks_prompt_check CHECK ((length(prompt) >= 3))
);


--
-- Name: mcp_tool_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mcp_tool_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    server text NOT NULL,
    tool text NOT NULL,
    status text NOT NULL,
    arg_keys text[],
    args_preview text,
    error_message text,
    latency_ms integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mcp_tool_log_status_check CHECK ((status = ANY (ARRAY['success'::text, 'error'::text])))
);


--
-- Name: opted_out_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opted_out_contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    platform public.automation_platform NOT NULL,
    contact_identifier text NOT NULL,
    opted_out_at timestamp with time zone DEFAULT now(),
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: project_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    status text,
    checked_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key text NOT NULL,
    value text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    email_display_name text,
    email_user text,
    email_domain text
);


--
-- Name: sms_audiences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sms_audiences (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sms_campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sms_campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    audience_id uuid,
    template_id uuid,
    status public.campaign_status DEFAULT 'active'::public.campaign_status NOT NULL,
    delay_min_minutes integer DEFAULT 0 NOT NULL,
    delay_max_minutes integer DEFAULT 1 NOT NULL,
    sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sms_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sms_contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    phone_number text NOT NULL,
    name text,
    company_name text,
    audience_id uuid,
    status text DEFAULT 'new'::text,
    subscription_status text DEFAULT 'subscribed'::text NOT NULL,
    source text,
    custom_fields jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sms_sending_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sms_sending_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    contact_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    message_sid text,
    sent_at timestamp with time zone,
    delivered_at timestamp with time zone,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sms_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sms_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    message_count integer DEFAULT 100 NOT NULL,
    time_frame_minutes integer DEFAULT 60 NOT NULL,
    break_min_minutes integer DEFAULT 5 NOT NULL,
    break_max_minutes integer DEFAULT 15 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: sms_stats; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.sms_stats AS
 SELECT count(*) FILTER (WHERE (sl.sent_at > (now() - ((s.time_frame_minutes)::double precision * '00:01:00'::interval)))) AS updates_count,
    s.message_count,
    s.time_frame_minutes,
    (count(*) FILTER (WHERE (sl.sent_at > (now() - ((s.time_frame_minutes)::double precision * '00:01:00'::interval)))) >= s.message_count) AS is_limit_exceeded
   FROM (public.sms_settings s
     LEFT JOIN public.sms_sending_log sl ON ((sl.status = 'sent'::text)))
  GROUP BY s.message_count, s.time_frame_minutes;


--
-- Name: sms_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sms_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    message_body text,
    description text,
    status text DEFAULT 'active'::text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: system_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_name text DEFAULT 'Marketing AI'::text NOT NULL,
    tagline text,
    support_email text,
    logo_url text,
    favicon_url text,
    primary_color text DEFAULT '#1BA4E5'::text,
    secondary_color text DEFAULT '#5866D2'::text,
    accent_color text DEFAULT '#9534CF'::text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    webhook_url text,
    webhook_password text
);


--
-- Name: COLUMN system_settings.webhook_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.system_settings.webhook_url IS 'External webhook URL for WhatsApp message automation';


--
-- Name: COLUMN system_settings.webhook_password; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.system_settings.webhook_password IS 'Authorization password/secret for webhook API calls';


--
-- Name: templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    subject text NOT NULL,
    body text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: whatsapp_sending_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_sending_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    campaign_id uuid NOT NULL,
    contact_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    sent_at timestamp with time zone,
    delivered_at timestamp with time zone,
    read_at timestamp with time zone,
    error_message text,
    message_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: whatsapp_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    message_count integer DEFAULT 100 NOT NULL,
    time_frame_minutes integer DEFAULT 60 NOT NULL,
    break_min_minutes integer DEFAULT 5 NOT NULL,
    break_max_minutes integer DEFAULT 15 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    api_logs text,
    campaign_logs text
);


--
-- Name: updates_stats; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.updates_stats AS
 SELECT count(wsl.*) AS updates_count,
    ws.message_count,
    ws.time_frame_minutes,
    (count(wsl.*) > ws.message_count) AS is_limit_exceeded
   FROM (public.whatsapp_settings ws
     LEFT JOIN public.whatsapp_sending_log wsl ON (((wsl.status = 'sent'::text) AND (wsl.updated_at >= (now() - ((ws.time_frame_minutes || ' minutes'::text))::interval)))))
  GROUP BY ws.id, ws.message_count, ws.time_frame_minutes;


--
-- Name: users_profile; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users_profile (
    id uuid NOT NULL,
    full_name text DEFAULT ''::text NOT NULL,
    role text DEFAULT 'admin'::text NOT NULL,
    company_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_profile_role_check CHECK ((role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'staff'::text])))
);


--
-- Name: wa_booking_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wa_booking_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    chat_id text NOT NULL,
    contact_name text,
    name text,
    preferred_date text,
    preferred_time text,
    reason text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT wa_booking_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'confirmed'::text, 'cancelled'::text])))
);


--
-- Name: wa_contact_last_inbound; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.wa_contact_last_inbound AS
 SELECT to_number AS chat_id,
    max("timestamp") AS last_inbound_at
   FROM public.whatsapp_inbox_messages
  WHERE (status = 'received'::text)
  GROUP BY to_number;


--
-- Name: wa_conversation_tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wa_conversation_tags (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    chat_id text NOT NULL,
    contact_name text,
    sentiment text,
    intent text,
    last_message text,
    message_count integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT wa_conversation_tags_intent_check CHECK ((intent = ANY (ARRAY['sales'::text, 'support'::text, 'complaint'::text, 'other'::text]))),
    CONSTRAINT wa_conversation_tags_sentiment_check CHECK ((sentiment = ANY (ARRAY['positive'::text, 'neutral'::text, 'negative'::text])))
);


--
-- Name: wa_drip_enrollments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wa_drip_enrollments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    chat_id text NOT NULL,
    contact_name text,
    current_step integer DEFAULT 0 NOT NULL,
    next_send_at timestamp with time zone NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    enrolled_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT wa_drip_enrollments_status_check CHECK ((status = ANY (ARRAY['active'::text, 'completed'::text, 'stopped'::text])))
);


--
-- Name: wa_feedback_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wa_feedback_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    chat_id text NOT NULL,
    contact_name text,
    source_type text DEFAULT 'ticket'::text NOT NULL,
    source_id uuid NOT NULL,
    rating smallint,
    comment text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    responded_at timestamp with time zone,
    CONSTRAINT wa_feedback_requests_rating_check CHECK (((rating >= 1) AND (rating <= 5))),
    CONSTRAINT wa_feedback_requests_source_type_check CHECK ((source_type = 'ticket'::text)),
    CONSTRAINT wa_feedback_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'responded'::text, 'skipped'::text])))
);


--
-- Name: wa_leads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wa_leads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    chat_id text NOT NULL,
    contact_name text,
    name text,
    email text,
    company text,
    need text,
    status text DEFAULT 'new'::text NOT NULL,
    last_excerpt text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    followup_sent_at timestamp with time zone,
    CONSTRAINT wa_leads_status_check CHECK ((status = ANY (ARRAY['new'::text, 'qualified'::text, 'contacted'::text, 'won'::text, 'lost'::text])))
);


--
-- Name: wa_support_tickets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wa_support_tickets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ref text NOT NULL,
    chat_id text NOT NULL,
    contact_name text,
    issue_summary text,
    order_reference text,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT wa_support_tickets_status_check CHECK ((status = ANY (ARRAY['open'::text, 'in_progress'::text, 'resolved'::text, 'closed'::text])))
);


--
-- Name: webhook_contact; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.webhook_contact (
    id bigint NOT NULL,
    username text NOT NULL,
    contact_number text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: webhook_contact_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.webhook_contact_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: webhook_contact_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.webhook_contact_id_seq OWNED BY public.webhook_contact.id;


--
-- Name: whatsapp_audience_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_audience_contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    phone_number text NOT NULL,
    name text,
    company_name text,
    status text DEFAULT 'new'::text,
    custom_fields jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    audience_id uuid,
    subscription_status text DEFAULT 'subscribed'::text NOT NULL,
    source text
);


--
-- Name: whatsapp_audiences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_audiences (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    is_group boolean DEFAULT false
);


--
-- Name: whatsapp_campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_campaigns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    status public.campaign_status DEFAULT 'inactive'::public.campaign_status NOT NULL,
    sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    delay_min_minutes integer DEFAULT 1 NOT NULL,
    delay_max_minutes integer DEFAULT 5 NOT NULL,
    audience_id uuid,
    template_id uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: whatsapp_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    audience_id uuid NOT NULL,
    phone_number text NOT NULL,
    name text,
    ai_auto_reply boolean DEFAULT false NOT NULL,
    custom_fields jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: whatsapp_conversation_summaries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_conversation_summaries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contact_number text NOT NULL,
    summary text DEFAULT ''::text NOT NULL,
    message_count integer DEFAULT 0 NOT NULL,
    last_summarized_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: whatsapp_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_groups (
    id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    audience_id uuid NOT NULL,
    group_id text NOT NULL,
    group_name text
);


--
-- Name: whatsapp_groups_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_groups ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.whatsapp_groups_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: whatsapp_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    message_body text,
    status text DEFAULT 'draft'::text,
    media_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    description text
);


--
-- Name: webhook_contact id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_contact ALTER COLUMN id SET DEFAULT nextval('public.webhook_contact_id_seq'::regclass);


--
-- Name: ai_interaction_log ai_interaction_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_interaction_log
    ADD CONSTRAINT ai_interaction_log_pkey PRIMARY KEY (id);


--
-- Name: ai_prompt_config ai_prompt_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_prompt_config
    ADD CONSTRAINT ai_prompt_config_pkey PRIMARY KEY (id);


--
-- Name: ai_prompt_config ai_prompt_config_platform_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_prompt_config
    ADD CONSTRAINT ai_prompt_config_platform_key UNIQUE (platform);


--
-- Name: audiences audiences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audiences
    ADD CONSTRAINT audiences_pkey PRIMARY KEY (id);


--
-- Name: auto_reply_log auto_reply_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auto_reply_log
    ADD CONSTRAINT auto_reply_log_pkey PRIMARY KEY (id);


--
-- Name: automation_settings automation_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.automation_settings
    ADD CONSTRAINT automation_settings_pkey PRIMARY KEY (id);


--
-- Name: automation_settings automation_settings_platform_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.automation_settings
    ADD CONSTRAINT automation_settings_platform_key UNIQUE (platform);


--
-- Name: automation_state automation_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.automation_state
    ADD CONSTRAINT automation_state_pkey PRIMARY KEY (automation_key, state_key);


--
-- Name: automation_submissions automation_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.automation_submissions
    ADD CONSTRAINT automation_submissions_pkey PRIMARY KEY (id);


--
-- Name: automations automations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.automations
    ADD CONSTRAINT automations_pkey PRIMARY KEY (key);


--
-- Name: campaigns campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (id);


--
-- Name: company_settings company_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_pkey PRIMARY KEY (id);


--
-- Name: conditional_flow_sessions conditional_flow_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditional_flow_sessions
    ADD CONSTRAINT conditional_flow_sessions_pkey PRIMARY KEY (id);


--
-- Name: conditional_flow_sessions conditional_flow_sessions_platform_contact_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditional_flow_sessions
    ADD CONSTRAINT conditional_flow_sessions_platform_contact_number_key UNIQUE (platform, contact_number);


--
-- Name: conditional_flows conditional_flows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditional_flows
    ADD CONSTRAINT conditional_flows_pkey PRIMARY KEY (id);


--
-- Name: contacts contacts_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_email_key UNIQUE (email);


--
-- Name: contacts contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_pkey PRIMARY KEY (id);


--
-- Name: email_audience_contacts email_audience_email_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_audience_contacts
    ADD CONSTRAINT email_audience_email_unique UNIQUE (email, audience_id);


--
-- Name: email_audience_contacts email_audience_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_audience_contacts
    ADD CONSTRAINT email_audience_pkey PRIMARY KEY (id);


--
-- Name: email_conversation_summaries email_conversation_summaries_contact_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_conversation_summaries
    ADD CONSTRAINT email_conversation_summaries_contact_email_key UNIQUE (contact_email);


--
-- Name: email_conversation_summaries email_conversation_summaries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_conversation_summaries
    ADD CONSTRAINT email_conversation_summaries_pkey PRIMARY KEY (id);


--
-- Name: email_sending_log email_sending_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_sending_log
    ADD CONSTRAINT email_sending_log_pkey PRIMARY KEY (id);


--
-- Name: inbox_emails inbox_emails_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inbox_emails
    ADD CONSTRAINT inbox_emails_pkey PRIMARY KEY (id);


--
-- Name: inbox_emails inbox_emails_resend_email_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inbox_emails
    ADD CONSTRAINT inbox_emails_resend_email_id_key UNIQUE (resend_email_id);


--
-- Name: instagram_inbox instagram_inbox_message_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.instagram_inbox
    ADD CONSTRAINT instagram_inbox_message_id_key UNIQUE (message_id);


--
-- Name: instagram_inbox instagram_inbox_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.instagram_inbox
    ADD CONSTRAINT instagram_inbox_pkey PRIMARY KEY (id);


--
-- Name: leads_extractor_tasks leads_extractor_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads_extractor_tasks
    ADD CONSTRAINT leads_extractor_tasks_pkey PRIMARY KEY (id);


--
-- Name: mcp_tool_log mcp_tool_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_tool_log
    ADD CONSTRAINT mcp_tool_log_pkey PRIMARY KEY (id);


--
-- Name: opted_out_contacts opted_out_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opted_out_contacts
    ADD CONSTRAINT opted_out_contacts_pkey PRIMARY KEY (id);


--
-- Name: opted_out_contacts opted_out_contacts_platform_contact_identifier_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opted_out_contacts
    ADD CONSTRAINT opted_out_contacts_platform_contact_identifier_key UNIQUE (platform, contact_identifier);


--
-- Name: project_logs project_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_logs
    ADD CONSTRAINT project_logs_pkey PRIMARY KEY (id);


--
-- Name: settings settings_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_key_key UNIQUE (key);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (id);


--
-- Name: sms_audiences sms_audiences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_audiences
    ADD CONSTRAINT sms_audiences_pkey PRIMARY KEY (id);


--
-- Name: sms_campaigns sms_campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_campaigns
    ADD CONSTRAINT sms_campaigns_pkey PRIMARY KEY (id);


--
-- Name: sms_contacts sms_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_contacts
    ADD CONSTRAINT sms_contacts_pkey PRIMARY KEY (id);


--
-- Name: sms_sending_log sms_sending_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_sending_log
    ADD CONSTRAINT sms_sending_log_pkey PRIMARY KEY (id);


--
-- Name: sms_settings sms_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_settings
    ADD CONSTRAINT sms_settings_pkey PRIMARY KEY (id);


--
-- Name: sms_templates sms_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_templates
    ADD CONSTRAINT sms_templates_pkey PRIMARY KEY (id);


--
-- Name: system_settings system_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_settings
    ADD CONSTRAINT system_settings_pkey PRIMARY KEY (id);


--
-- Name: templates templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templates
    ADD CONSTRAINT templates_pkey PRIMARY KEY (id);


--
-- Name: users_profile users_profile_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users_profile
    ADD CONSTRAINT users_profile_pkey PRIMARY KEY (id);


--
-- Name: wa_booking_requests wa_booking_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_booking_requests
    ADD CONSTRAINT wa_booking_requests_pkey PRIMARY KEY (id);


--
-- Name: wa_conversation_tags wa_conversation_tags_chat_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_conversation_tags
    ADD CONSTRAINT wa_conversation_tags_chat_id_key UNIQUE (chat_id);


--
-- Name: wa_conversation_tags wa_conversation_tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_conversation_tags
    ADD CONSTRAINT wa_conversation_tags_pkey PRIMARY KEY (id);


--
-- Name: wa_drip_enrollments wa_drip_enrollments_chat_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_drip_enrollments
    ADD CONSTRAINT wa_drip_enrollments_chat_id_key UNIQUE (chat_id);


--
-- Name: wa_drip_enrollments wa_drip_enrollments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_drip_enrollments
    ADD CONSTRAINT wa_drip_enrollments_pkey PRIMARY KEY (id);


--
-- Name: wa_feedback_requests wa_feedback_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_feedback_requests
    ADD CONSTRAINT wa_feedback_requests_pkey PRIMARY KEY (id);


--
-- Name: wa_leads wa_leads_chat_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_leads
    ADD CONSTRAINT wa_leads_chat_id_key UNIQUE (chat_id);


--
-- Name: wa_leads wa_leads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_leads
    ADD CONSTRAINT wa_leads_pkey PRIMARY KEY (id);


--
-- Name: wa_support_tickets wa_support_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_support_tickets
    ADD CONSTRAINT wa_support_tickets_pkey PRIMARY KEY (id);


--
-- Name: wa_support_tickets wa_support_tickets_ref_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wa_support_tickets
    ADD CONSTRAINT wa_support_tickets_ref_key UNIQUE (ref);


--
-- Name: webhook_contact webhook_contact_contact_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_contact
    ADD CONSTRAINT webhook_contact_contact_number_key UNIQUE (contact_number);


--
-- Name: webhook_contact webhook_contact_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_contact
    ADD CONSTRAINT webhook_contact_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_api_settings whatsapp_api_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_api_settings
    ADD CONSTRAINT whatsapp_api_settings_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_contacts whatsapp_audience_phone_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_contacts
    ADD CONSTRAINT whatsapp_audience_phone_number_unique UNIQUE (phone_number, audience_id);


--
-- Name: whatsapp_contacts whatsapp_audience_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_contacts
    ADD CONSTRAINT whatsapp_audience_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_audiences whatsapp_audiences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_audiences
    ADD CONSTRAINT whatsapp_audiences_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_campaigns whatsapp_campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_campaigns
    ADD CONSTRAINT whatsapp_campaigns_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_audience_contacts whatsapp_contacts_phone_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_audience_contacts
    ADD CONSTRAINT whatsapp_contacts_phone_number_key UNIQUE (phone_number);


--
-- Name: whatsapp_audience_contacts whatsapp_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_audience_contacts
    ADD CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_conversation_summaries whatsapp_conversation_summaries_contact_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_conversation_summaries
    ADD CONSTRAINT whatsapp_conversation_summaries_contact_number_key UNIQUE (contact_number);


--
-- Name: whatsapp_conversation_summaries whatsapp_conversation_summaries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_conversation_summaries
    ADD CONSTRAINT whatsapp_conversation_summaries_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_groups whatsapp_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_groups
    ADD CONSTRAINT whatsapp_groups_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_inbox_messages whatsapp_inbox_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_inbox_messages
    ADD CONSTRAINT whatsapp_inbox_messages_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_sending_log whatsapp_sending_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_sending_log
    ADD CONSTRAINT whatsapp_sending_log_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_settings whatsapp_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_settings
    ADD CONSTRAINT whatsapp_settings_pkey PRIMARY KEY (id);


--
-- Name: whatsapp_templates whatsapp_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_templates
    ADD CONSTRAINT whatsapp_templates_pkey PRIMARY KEY (id);


--
-- Name: idx_ai_interaction_log_contact; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_interaction_log_contact ON public.ai_interaction_log USING btree (contact_identifier, created_at DESC);


--
-- Name: idx_ai_interaction_log_feature_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_interaction_log_feature_created ON public.ai_interaction_log USING btree (feature, created_at DESC);


--
-- Name: idx_ai_interaction_log_platform_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_interaction_log_platform_created ON public.ai_interaction_log USING btree (platform, created_at DESC);


--
-- Name: idx_auto_reply_log_platform_contact; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auto_reply_log_platform_contact ON public.auto_reply_log USING btree (platform, contact_identifier, sent_at DESC);


--
-- Name: idx_automation_submissions_key_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_automation_submissions_key_created ON public.automation_submissions USING btree (automation_key, created_at DESC);


--
-- Name: idx_automation_submissions_ref; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_automation_submissions_ref ON public.automation_submissions USING btree (automation_key, ref);


--
-- Name: idx_email_audience_audience_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_email_audience_audience_id ON public.email_audience_contacts USING btree (audience_id);


--
-- Name: idx_email_audience_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_email_audience_email ON public.email_audience_contacts USING btree (email);


--
-- Name: idx_email_conv_summary_contact; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_email_conv_summary_contact ON public.email_conversation_summaries USING btree (contact_email);


--
-- Name: idx_email_sending_log_status_campaign; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_email_sending_log_status_campaign ON public.email_sending_log USING btree (status, campaign_id);


--
-- Name: idx_inbox_emails_from_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_inbox_emails_from_email ON public.inbox_emails USING btree (from_email);


--
-- Name: idx_inbox_emails_received_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_inbox_emails_received_at ON public.inbox_emails USING btree (received_at DESC);


--
-- Name: idx_inbox_emails_resend_email_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_inbox_emails_resend_email_id ON public.inbox_emails USING btree (resend_email_id);


--
-- Name: idx_inbox_emails_to_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_inbox_emails_to_email ON public.inbox_emails USING btree (to_email);


--
-- Name: idx_instagram_inbox_conversation; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_instagram_inbox_conversation ON public.instagram_inbox USING btree (conversation_id, created_time DESC);


--
-- Name: idx_leads_tasks_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_tasks_created_at ON public.leads_extractor_tasks USING btree (created_at DESC);


--
-- Name: idx_leads_tasks_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_tasks_status ON public.leads_extractor_tasks USING btree (status);


--
-- Name: idx_leads_tasks_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_tasks_user_id ON public.leads_extractor_tasks USING btree (user_id);


--
-- Name: idx_mcp_tool_log_server_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_tool_log_server_created ON public.mcp_tool_log USING btree (server, created_at DESC);


--
-- Name: idx_mcp_tool_log_tool_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mcp_tool_log_tool_created ON public.mcp_tool_log USING btree (tool, created_at DESC);


--
-- Name: idx_wa_booking_requests_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wa_booking_requests_created ON public.wa_booking_requests USING btree (created_at DESC);


--
-- Name: idx_wa_conv_summary_contact; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wa_conv_summary_contact ON public.whatsapp_conversation_summaries USING btree (contact_number);


--
-- Name: idx_wa_conversation_tags_updated; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wa_conversation_tags_updated ON public.wa_conversation_tags USING btree (updated_at DESC);


--
-- Name: idx_wa_drip_enrollments_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wa_drip_enrollments_due ON public.wa_drip_enrollments USING btree (next_send_at) WHERE (status = 'active'::text);


--
-- Name: idx_wa_feedback_requests_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wa_feedback_requests_created ON public.wa_feedback_requests USING btree (created_at DESC);


--
-- Name: idx_wa_feedback_requests_source; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_wa_feedback_requests_source ON public.wa_feedback_requests USING btree (source_type, source_id);


--
-- Name: idx_wa_leads_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wa_leads_created ON public.wa_leads USING btree (created_at DESC);


--
-- Name: idx_wa_support_tickets_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wa_support_tickets_created ON public.wa_support_tickets USING btree (created_at DESC);


--
-- Name: idx_whatsapp_audience_audience_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_whatsapp_audience_audience_id ON public.whatsapp_contacts USING btree (audience_id);


--
-- Name: idx_whatsapp_audience_phone_number; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_whatsapp_audience_phone_number ON public.whatsapp_contacts USING btree (phone_number);


--
-- Name: idx_whatsapp_contacts_audience; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_whatsapp_contacts_audience ON public.whatsapp_audience_contacts USING btree (audience_id);


--
-- Name: idx_whatsapp_contacts_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_whatsapp_contacts_phone ON public.whatsapp_audience_contacts USING btree (phone_number);


--
-- Name: idx_whatsapp_inbox_timestamp; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_whatsapp_inbox_timestamp ON public.whatsapp_inbox_messages USING btree ("timestamp" DESC);


--
-- Name: idx_whatsapp_sending_log_status_campaign; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_whatsapp_sending_log_status_campaign ON public.whatsapp_sending_log USING btree (status, campaign_id);


--
-- Name: settings_key_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX settings_key_idx ON public.settings USING btree (key);


--
-- Name: system_settings enforce_single_system_settings; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER enforce_single_system_settings AFTER INSERT ON public.system_settings FOR EACH ROW EXECUTE FUNCTION public.ensure_single_system_settings();


--
-- Name: whatsapp_settings enforce_single_whatsapp_settings; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER enforce_single_whatsapp_settings AFTER INSERT ON public.whatsapp_settings FOR EACH ROW EXECUTE FUNCTION public.ensure_single_whatsapp_settings();


--
-- Name: audiences sending_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER sending_updated_at AFTER UPDATE ON public.audiences FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: ai_prompt_config trg_ai_prompt_config_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_ai_prompt_config_updated_at BEFORE UPDATE ON public.ai_prompt_config FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: automation_settings trg_automation_settings_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_automation_settings_updated_at BEFORE UPDATE ON public.automation_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: automations trg_automations_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_automations_updated_at BEFORE UPDATE ON public.automations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: conditional_flows trg_conditional_flows_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_conditional_flows_updated_at BEFORE UPDATE ON public.conditional_flows FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: whatsapp_inbox_messages trg_set_execution_time; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_execution_time BEFORE INSERT ON public.whatsapp_inbox_messages FOR EACH ROW EXECUTE FUNCTION public.set_execution_time_on_insert();


--
-- Name: whatsapp_campaigns update_campain_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_campain_updated_at AFTER UPDATE ON public.whatsapp_campaigns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: email_audience_contacts update_email_audience_updated_at_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_email_audience_updated_at_trigger BEFORE UPDATE ON public.email_audience_contacts FOR EACH ROW EXECUTE FUNCTION public.update_email_audience_updated_at();


--
-- Name: leads_extractor_tasks update_leads_tasks_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_leads_tasks_updated_at BEFORE UPDATE ON public.leads_extractor_tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: settings update_settings_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: whatsapp_contacts update_whatsapp_audience_updated_at_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_whatsapp_audience_updated_at_trigger BEFORE UPDATE ON public.whatsapp_contacts FOR EACH ROW EXECUTE FUNCTION public.update_whatsapp_audience_updated_at();


--
-- Name: whatsapp_inbox_messages update_whatsapp_inbox_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_whatsapp_inbox_updated_at BEFORE UPDATE ON public.whatsapp_inbox_messages FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: whatsapp_templates update_whatsapp_templates_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_whatsapp_templates_updated_at BEFORE UPDATE ON public.whatsapp_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: auto_reply_log auto_reply_log_flow_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auto_reply_log
    ADD CONSTRAINT auto_reply_log_flow_id_fkey FOREIGN KEY (flow_id) REFERENCES public.conditional_flows(id) ON DELETE SET NULL;


--
-- Name: automation_state automation_state_automation_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.automation_state
    ADD CONSTRAINT automation_state_automation_key_fkey FOREIGN KEY (automation_key) REFERENCES public.automations(key) ON DELETE CASCADE;


--
-- Name: automation_submissions automation_submissions_automation_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.automation_submissions
    ADD CONSTRAINT automation_submissions_automation_key_fkey FOREIGN KEY (automation_key) REFERENCES public.automations(key) ON DELETE CASCADE;


--
-- Name: campaigns campaigns_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.audiences(id);


--
-- Name: campaigns campaigns_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.templates(id) ON DELETE SET NULL;


--
-- Name: conditional_flow_sessions conditional_flow_sessions_flow_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conditional_flow_sessions
    ADD CONSTRAINT conditional_flow_sessions_flow_id_fkey FOREIGN KEY (flow_id) REFERENCES public.conditional_flows(id) ON DELETE CASCADE;


--
-- Name: contacts contacts_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.audiences(id) ON DELETE CASCADE;


--
-- Name: email_audience_contacts email_audience_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_audience_contacts
    ADD CONSTRAINT email_audience_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.audiences(id) ON DELETE CASCADE;


--
-- Name: email_sending_log email_sending_log_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_sending_log
    ADD CONSTRAINT email_sending_log_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- Name: email_sending_log email_sending_log_contact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_sending_log
    ADD CONSTRAINT email_sending_log_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.contacts(id) ON DELETE CASCADE;


--
-- Name: leads_extractor_tasks leads_extractor_tasks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads_extractor_tasks
    ADD CONSTRAINT leads_extractor_tasks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: sms_campaigns sms_campaigns_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_campaigns
    ADD CONSTRAINT sms_campaigns_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.sms_audiences(id) ON DELETE SET NULL;


--
-- Name: sms_campaigns sms_campaigns_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_campaigns
    ADD CONSTRAINT sms_campaigns_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.sms_templates(id) ON DELETE SET NULL;


--
-- Name: sms_contacts sms_contacts_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_contacts
    ADD CONSTRAINT sms_contacts_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.sms_audiences(id) ON DELETE SET NULL;


--
-- Name: sms_sending_log sms_sending_log_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_sending_log
    ADD CONSTRAINT sms_sending_log_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.sms_campaigns(id) ON DELETE CASCADE;


--
-- Name: sms_sending_log sms_sending_log_contact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sms_sending_log
    ADD CONSTRAINT sms_sending_log_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.sms_contacts(id) ON DELETE CASCADE;


--
-- Name: users_profile users_profile_company_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users_profile
    ADD CONSTRAINT users_profile_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.company_settings(id) ON DELETE CASCADE;


--
-- Name: users_profile users_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users_profile
    ADD CONSTRAINT users_profile_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: whatsapp_contacts whatsapp_audience_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_contacts
    ADD CONSTRAINT whatsapp_audience_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.audiences(id) ON DELETE CASCADE;


--
-- Name: whatsapp_campaigns whatsapp_campaigns_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_campaigns
    ADD CONSTRAINT whatsapp_campaigns_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.whatsapp_audiences(id);


--
-- Name: whatsapp_campaigns whatsapp_campaigns_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_campaigns
    ADD CONSTRAINT whatsapp_campaigns_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.whatsapp_templates(id) ON DELETE SET NULL;


--
-- Name: whatsapp_audience_contacts whatsapp_contacts_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_audience_contacts
    ADD CONSTRAINT whatsapp_contacts_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.whatsapp_audiences(id) ON DELETE CASCADE;


--
-- Name: whatsapp_groups whatsapp_groups_audience_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_groups
    ADD CONSTRAINT whatsapp_groups_audience_id_fkey FOREIGN KEY (audience_id) REFERENCES public.audiences(id);


--
-- Name: whatsapp_sending_log whatsapp_sending_log_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_sending_log
    ADD CONSTRAINT whatsapp_sending_log_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.whatsapp_campaigns(id) ON DELETE CASCADE;


--
-- Name: whatsapp_sending_log whatsapp_sending_log_contact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_sending_log
    ADD CONSTRAINT whatsapp_sending_log_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.whatsapp_audience_contacts(id) ON DELETE CASCADE;


--
-- Name: company_settings Admin and super_admin can update company; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admin and super_admin can update company" ON public.company_settings FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.users_profile
  WHERE ((users_profile.id = auth.uid()) AND (users_profile.role = ANY (ARRAY['admin'::text, 'super_admin'::text])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.users_profile
  WHERE ((users_profile.id = auth.uid()) AND (users_profile.role = ANY (ARRAY['admin'::text, 'super_admin'::text]))))));


--
-- Name: whatsapp_inbox_messages Allow Update for anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow Update for anon" ON public.whatsapp_inbox_messages FOR UPDATE USING (true);


--
-- Name: settings Allow all operations on settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all operations on settings" ON public.settings USING (true) WITH CHECK (true);


--
-- Name: sms_settings Allow all operations on sms_settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all operations on sms_settings" ON public.sms_settings USING (true) WITH CHECK (true);


--
-- Name: system_settings Allow all operations on system_settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all operations on system_settings" ON public.system_settings USING (true) WITH CHECK (true);


--
-- Name: whatsapp_settings Allow all operations on whatsapp_settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all operations on whatsapp_settings" ON public.whatsapp_settings USING (true) WITH CHECK (true);


--
-- Name: audiences Allow authenticated users to delete audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete audiences" ON public.audiences FOR DELETE TO authenticated USING (true);


--
-- Name: campaigns Allow authenticated users to delete campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete campaigns" ON public.campaigns FOR DELETE TO authenticated USING (true);


--
-- Name: contacts Allow authenticated users to delete contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete contacts" ON public.contacts FOR DELETE TO authenticated USING (true);


--
-- Name: email_sending_log Allow authenticated users to delete email_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete email_sending_log" ON public.email_sending_log FOR DELETE TO authenticated USING (true);


--
-- Name: sms_audiences Allow authenticated users to delete sms_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete sms_audiences" ON public.sms_audiences FOR DELETE TO authenticated USING (true);


--
-- Name: sms_campaigns Allow authenticated users to delete sms_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete sms_campaigns" ON public.sms_campaigns FOR DELETE TO authenticated USING (true);


--
-- Name: sms_contacts Allow authenticated users to delete sms_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete sms_contacts" ON public.sms_contacts FOR DELETE TO authenticated USING (true);


--
-- Name: sms_sending_log Allow authenticated users to delete sms_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete sms_sending_log" ON public.sms_sending_log FOR DELETE TO authenticated USING (true);


--
-- Name: sms_templates Allow authenticated users to delete sms_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete sms_templates" ON public.sms_templates FOR DELETE TO authenticated USING (true);


--
-- Name: templates Allow authenticated users to delete templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete templates" ON public.templates FOR DELETE TO authenticated USING (true);


--
-- Name: whatsapp_audiences Allow authenticated users to delete whatsapp_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete whatsapp_audiences" ON public.whatsapp_audiences FOR DELETE TO authenticated USING (true);


--
-- Name: whatsapp_campaigns Allow authenticated users to delete whatsapp_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete whatsapp_campaigns" ON public.whatsapp_campaigns FOR DELETE TO authenticated USING (true);


--
-- Name: whatsapp_audience_contacts Allow authenticated users to delete whatsapp_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete whatsapp_contacts" ON public.whatsapp_audience_contacts FOR DELETE TO authenticated USING (true);


--
-- Name: whatsapp_sending_log Allow authenticated users to delete whatsapp_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete whatsapp_sending_log" ON public.whatsapp_sending_log FOR DELETE TO authenticated USING (true);


--
-- Name: whatsapp_templates Allow authenticated users to delete whatsapp_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to delete whatsapp_templates" ON public.whatsapp_templates FOR DELETE TO authenticated USING (true);


--
-- Name: audiences Allow authenticated users to insert audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert audiences" ON public.audiences FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: campaigns Allow authenticated users to insert campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert campaigns" ON public.campaigns FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: contacts Allow authenticated users to insert contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert contacts" ON public.contacts FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: email_sending_log Allow authenticated users to insert email_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert email_sending_log" ON public.email_sending_log FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: sms_audiences Allow authenticated users to insert sms_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert sms_audiences" ON public.sms_audiences FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: sms_campaigns Allow authenticated users to insert sms_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert sms_campaigns" ON public.sms_campaigns FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: sms_contacts Allow authenticated users to insert sms_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert sms_contacts" ON public.sms_contacts FOR INSERT TO authenticated, anon WITH CHECK (true);


--
-- Name: sms_sending_log Allow authenticated users to insert sms_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert sms_sending_log" ON public.sms_sending_log FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: sms_templates Allow authenticated users to insert sms_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert sms_templates" ON public.sms_templates FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: templates Allow authenticated users to insert templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert templates" ON public.templates FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: whatsapp_audiences Allow authenticated users to insert whatsapp_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert whatsapp_audiences" ON public.whatsapp_audiences FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: whatsapp_campaigns Allow authenticated users to insert whatsapp_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert whatsapp_campaigns" ON public.whatsapp_campaigns FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: whatsapp_audience_contacts Allow authenticated users to insert whatsapp_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert whatsapp_contacts" ON public.whatsapp_audience_contacts FOR INSERT TO authenticated, anon WITH CHECK (true);


--
-- Name: whatsapp_sending_log Allow authenticated users to insert whatsapp_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert whatsapp_sending_log" ON public.whatsapp_sending_log FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: whatsapp_templates Allow authenticated users to insert whatsapp_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to insert whatsapp_templates" ON public.whatsapp_templates FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: audiences Allow authenticated users to read audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read audiences" ON public.audiences FOR SELECT TO authenticated USING (true);


--
-- Name: campaigns Allow authenticated users to read campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read campaigns" ON public.campaigns FOR SELECT TO authenticated USING (true);


--
-- Name: contacts Allow authenticated users to read contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read contacts" ON public.contacts FOR SELECT TO authenticated USING (true);


--
-- Name: email_sending_log Allow authenticated users to read email_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read email_sending_log" ON public.email_sending_log FOR SELECT TO authenticated USING (true);


--
-- Name: sms_audiences Allow authenticated users to read sms_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read sms_audiences" ON public.sms_audiences FOR SELECT TO authenticated, anon USING (true);


--
-- Name: sms_campaigns Allow authenticated users to read sms_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read sms_campaigns" ON public.sms_campaigns FOR SELECT TO authenticated, anon USING (true);


--
-- Name: sms_contacts Allow authenticated users to read sms_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read sms_contacts" ON public.sms_contacts FOR SELECT TO authenticated, anon USING (true);


--
-- Name: sms_sending_log Allow authenticated users to read sms_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read sms_sending_log" ON public.sms_sending_log FOR SELECT TO authenticated, anon USING (true);


--
-- Name: sms_templates Allow authenticated users to read sms_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read sms_templates" ON public.sms_templates FOR SELECT TO authenticated, anon USING (true);


--
-- Name: templates Allow authenticated users to read templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read templates" ON public.templates FOR SELECT TO authenticated USING (true);


--
-- Name: whatsapp_audiences Allow authenticated users to read whatsapp_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read whatsapp_audiences" ON public.whatsapp_audiences FOR SELECT TO authenticated, anon USING (true);


--
-- Name: whatsapp_campaigns Allow authenticated users to read whatsapp_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read whatsapp_campaigns" ON public.whatsapp_campaigns FOR SELECT TO authenticated USING (true);


--
-- Name: whatsapp_audience_contacts Allow authenticated users to read whatsapp_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read whatsapp_contacts" ON public.whatsapp_audience_contacts FOR SELECT TO authenticated, anon USING (true);


--
-- Name: whatsapp_sending_log Allow authenticated users to read whatsapp_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read whatsapp_sending_log" ON public.whatsapp_sending_log FOR SELECT TO authenticated, anon USING (true);


--
-- Name: whatsapp_templates Allow authenticated users to read whatsapp_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to read whatsapp_templates" ON public.whatsapp_templates FOR SELECT TO authenticated, anon USING (true);


--
-- Name: audiences Allow authenticated users to update audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update audiences" ON public.audiences FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: campaigns Allow authenticated users to update campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update campaigns" ON public.campaigns FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: contacts Allow authenticated users to update contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update contacts" ON public.contacts FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: email_sending_log Allow authenticated users to update email_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update email_sending_log" ON public.email_sending_log FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: sms_audiences Allow authenticated users to update sms_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update sms_audiences" ON public.sms_audiences FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: sms_campaigns Allow authenticated users to update sms_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update sms_campaigns" ON public.sms_campaigns FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);


--
-- Name: sms_contacts Allow authenticated users to update sms_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update sms_contacts" ON public.sms_contacts FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);


--
-- Name: sms_sending_log Allow authenticated users to update sms_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update sms_sending_log" ON public.sms_sending_log FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);


--
-- Name: sms_templates Allow authenticated users to update sms_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update sms_templates" ON public.sms_templates FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: templates Allow authenticated users to update templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update templates" ON public.templates FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: whatsapp_audiences Allow authenticated users to update whatsapp_audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update whatsapp_audiences" ON public.whatsapp_audiences FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: whatsapp_campaigns Allow authenticated users to update whatsapp_campaigns; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update whatsapp_campaigns" ON public.whatsapp_campaigns FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: whatsapp_audience_contacts Allow authenticated users to update whatsapp_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update whatsapp_contacts" ON public.whatsapp_audience_contacts FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: whatsapp_sending_log Allow authenticated users to update whatsapp_sending_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update whatsapp_sending_log" ON public.whatsapp_sending_log FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);


--
-- Name: whatsapp_templates Allow authenticated users to update whatsapp_templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated users to update whatsapp_templates" ON public.whatsapp_templates FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: whatsapp_inbox_messages Allow insert for anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow insert for anon" ON public.whatsapp_inbox_messages FOR INSERT TO anon WITH CHECK (true);


--
-- Name: contacts Allow public to update subscription status; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow public to update subscription status" ON public.contacts FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);


--
-- Name: whatsapp_audience_contacts Allow public to update whatsapp subscription status; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow public to update whatsapp subscription status" ON public.whatsapp_audience_contacts FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);


--
-- Name: whatsapp_api_settings Allow select for anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow select for anon" ON public.whatsapp_api_settings FOR SELECT TO anon USING (true);


--
-- Name: whatsapp_campaigns Allow select for anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow select for anon" ON public.whatsapp_campaigns FOR SELECT TO anon USING (true);


--
-- Name: whatsapp_inbox_messages Allow select for anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow select for anon" ON public.whatsapp_inbox_messages FOR SELECT USING (true);


--
-- Name: whatsapp_settings Allow select for anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow select for anon" ON public.whatsapp_settings FOR SELECT TO anon USING (true);


--
-- Name: whatsapp_campaigns Allow update for anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow update for anon" ON public.whatsapp_campaigns FOR UPDATE USING (true);


--
-- Name: company_settings Only super_admin can insert company; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Only super_admin can insert company" ON public.company_settings FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM public.users_profile up
  WHERE ((up.id = auth.uid()) AND (up.role = 'super_admin'::text)))));


--
-- Name: inbox_emails Service role can manage all inbox emails; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can manage all inbox emails" ON public.inbox_emails USING (true) WITH CHECK (true);


--
-- Name: whatsapp_inbox_messages Service role can manage whatsapp inbox; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can manage whatsapp inbox" ON public.whatsapp_inbox_messages USING (true) WITH CHECK (true);


--
-- Name: company_settings Users can view their own company; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own company" ON public.company_settings FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.users_profile
  WHERE ((users_profile.id = auth.uid()) AND (users_profile.company_id = company_settings.id)))));


--
-- Name: ai_interaction_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_interaction_log ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_prompt_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_prompt_config ENABLE ROW LEVEL SECURITY;

--
-- Name: audiences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audiences ENABLE ROW LEVEL SECURITY;

--
-- Name: auto_reply_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.auto_reply_log ENABLE ROW LEVEL SECURITY;

--
-- Name: automation_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.automation_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: automation_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.automation_state ENABLE ROW LEVEL SECURITY;

--
-- Name: automation_submissions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.automation_submissions ENABLE ROW LEVEL SECURITY;

--
-- Name: automations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;

--
-- Name: campaigns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

--
-- Name: company_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: conditional_flow_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conditional_flow_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: conditional_flows; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conditional_flows ENABLE ROW LEVEL SECURITY;

--
-- Name: contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: email_audience_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_audience_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: email_conversation_summaries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_conversation_summaries ENABLE ROW LEVEL SECURITY;

--
-- Name: email_sending_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_sending_log ENABLE ROW LEVEL SECURITY;

--
-- Name: inbox_emails; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inbox_emails ENABLE ROW LEVEL SECURITY;

--
-- Name: instagram_inbox; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.instagram_inbox ENABLE ROW LEVEL SECURITY;

--
-- Name: leads_extractor_tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.leads_extractor_tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: leads_extractor_tasks leads_extractor_tasks_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY leads_extractor_tasks_own ON public.leads_extractor_tasks TO authenticated USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));


--
-- Name: mcp_tool_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mcp_tool_log ENABLE ROW LEVEL SECURITY;

--
-- Name: opted_out_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.opted_out_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: project_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_interaction_log service_role_all_ai_interaction_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_ai_interaction_log ON public.ai_interaction_log TO service_role USING (true) WITH CHECK (true);


--
-- Name: ai_prompt_config service_role_all_ai_prompt_config; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_ai_prompt_config ON public.ai_prompt_config TO service_role USING (true) WITH CHECK (true);


--
-- Name: auto_reply_log service_role_all_auto_reply_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_auto_reply_log ON public.auto_reply_log TO service_role USING (true) WITH CHECK (true);


--
-- Name: automation_settings service_role_all_automation_settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_automation_settings ON public.automation_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: automation_state service_role_all_automation_state; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_automation_state ON public.automation_state TO service_role USING (true) WITH CHECK (true);


--
-- Name: automation_submissions service_role_all_automation_submissions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_automation_submissions ON public.automation_submissions TO service_role USING (true) WITH CHECK (true);


--
-- Name: automations service_role_all_automations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_automations ON public.automations TO service_role USING (true) WITH CHECK (true);


--
-- Name: conditional_flow_sessions service_role_all_conditional_flow_sessions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_conditional_flow_sessions ON public.conditional_flow_sessions TO service_role USING (true) WITH CHECK (true);


--
-- Name: conditional_flows service_role_all_conditional_flows; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_conditional_flows ON public.conditional_flows TO service_role USING (true) WITH CHECK (true);


--
-- Name: email_audience_contacts service_role_all_email_audience_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_email_audience_contacts ON public.email_audience_contacts TO service_role USING (true) WITH CHECK (true);


--
-- Name: email_conversation_summaries service_role_all_email_conv_summary; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_email_conv_summary ON public.email_conversation_summaries TO service_role USING (true) WITH CHECK (true);


--
-- Name: instagram_inbox service_role_all_instagram_inbox; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_instagram_inbox ON public.instagram_inbox TO service_role USING (true) WITH CHECK (true);


--
-- Name: leads_extractor_tasks service_role_all_leads_extractor_tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_leads_extractor_tasks ON public.leads_extractor_tasks TO service_role USING (true) WITH CHECK (true);


--
-- Name: mcp_tool_log service_role_all_mcp_tool_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_mcp_tool_log ON public.mcp_tool_log TO service_role USING (true) WITH CHECK (true);


--
-- Name: opted_out_contacts service_role_all_opted_out_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_opted_out_contacts ON public.opted_out_contacts TO service_role USING (true) WITH CHECK (true);


--
-- Name: project_logs service_role_all_project_logs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_project_logs ON public.project_logs TO service_role USING (true) WITH CHECK (true);


--
-- Name: users_profile service_role_all_users_profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_users_profile ON public.users_profile TO service_role USING (true) WITH CHECK (true);


--
-- Name: wa_booking_requests service_role_all_wa_booking_requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_wa_booking_requests ON public.wa_booking_requests TO service_role USING (true) WITH CHECK (true);


--
-- Name: whatsapp_conversation_summaries service_role_all_wa_conv_summary; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_wa_conv_summary ON public.whatsapp_conversation_summaries TO service_role USING (true) WITH CHECK (true);


--
-- Name: wa_conversation_tags service_role_all_wa_conversation_tags; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_wa_conversation_tags ON public.wa_conversation_tags TO service_role USING (true) WITH CHECK (true);


--
-- Name: wa_drip_enrollments service_role_all_wa_drip_enrollments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_wa_drip_enrollments ON public.wa_drip_enrollments TO service_role USING (true) WITH CHECK (true);


--
-- Name: wa_feedback_requests service_role_all_wa_feedback_requests; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_wa_feedback_requests ON public.wa_feedback_requests TO service_role USING (true) WITH CHECK (true);


--
-- Name: wa_leads service_role_all_wa_leads; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_wa_leads ON public.wa_leads TO service_role USING (true) WITH CHECK (true);


--
-- Name: wa_support_tickets service_role_all_wa_support_tickets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_wa_support_tickets ON public.wa_support_tickets TO service_role USING (true) WITH CHECK (true);


--
-- Name: webhook_contact service_role_all_webhook_contact; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_webhook_contact ON public.webhook_contact TO service_role USING (true) WITH CHECK (true);


--
-- Name: whatsapp_contacts service_role_all_whatsapp_contacts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_whatsapp_contacts ON public.whatsapp_contacts TO service_role USING (true) WITH CHECK (true);


--
-- Name: settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

--
-- Name: sms_audiences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sms_audiences ENABLE ROW LEVEL SECURITY;

--
-- Name: sms_campaigns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sms_campaigns ENABLE ROW LEVEL SECURITY;

--
-- Name: sms_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sms_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: sms_sending_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sms_sending_log ENABLE ROW LEVEL SECURITY;

--
-- Name: sms_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sms_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: sms_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sms_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: system_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;

--
-- Name: users_profile; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users_profile ENABLE ROW LEVEL SECURITY;

--
-- Name: users_profile users_profile_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_profile_insert_own ON public.users_profile FOR INSERT TO authenticated WITH CHECK ((id = auth.uid()));


--
-- Name: users_profile users_profile_select_authenticated; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_profile_select_authenticated ON public.users_profile FOR SELECT TO authenticated USING (true);


--
-- Name: users_profile users_profile_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY users_profile_update_own ON public.users_profile FOR UPDATE TO authenticated USING ((id = auth.uid())) WITH CHECK ((id = auth.uid()));


--
-- Name: wa_booking_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.wa_booking_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: wa_conversation_tags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.wa_conversation_tags ENABLE ROW LEVEL SECURITY;

--
-- Name: wa_drip_enrollments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.wa_drip_enrollments ENABLE ROW LEVEL SECURITY;

--
-- Name: wa_feedback_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.wa_feedback_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: wa_leads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.wa_leads ENABLE ROW LEVEL SECURITY;

--
-- Name: wa_support_tickets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.wa_support_tickets ENABLE ROW LEVEL SECURITY;

--
-- Name: webhook_contact; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.webhook_contact ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_api_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_api_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_audience_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_audience_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_audiences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_audiences ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_campaigns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_campaigns ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_conversation_summaries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_conversation_summaries ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_inbox_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_inbox_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_sending_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_sending_log ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--


