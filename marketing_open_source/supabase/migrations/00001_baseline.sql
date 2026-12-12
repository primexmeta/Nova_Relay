-- =====================================================================================================================
-- 00001_baseline.sql
--
-- The whole database for the open-source Marketing AI: one owner, WhatsApp only (QR-linked WhatsApp Web session).
--
-- Who touches what:
--   * The Node server (Express /v1, /mcp, the WhatsApp worker, server actions) uses the service_role key, which
--     bypasses RLS. Almost every write goes through it.
--   * The browser uses the authenticated role. Every table lets it in only when public.is_owner() is true, i.e. the
--     signed-in account's email is listed in public.app_config.owner_emails (the server copies OWNER_EMAILS there on
--     boot). Anyone else who manages to sign in sees nothing.
--   * anon has no rights on anything in public.
--
-- House rules applied here (checked by supabase/tests/schema_rules.test.sql):
--   RLS on every table with policies, an index on every foreign key, a COMMENT ON TABLE for every table.
-- =====================================================================================================================

set check_function_bodies = false;

-- ---------------------------------------------------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------------------------------------------------

-- Kept as an enum (one value) so the automation tables keep their `platform` column and unique keys unchanged.
create type public.automation_platform as enum ('whatsapp');
create type public.campaign_status as enum ('active', 'inactive', 'completed', 'paused', 'scheduled');
create type public.fallback_mode as enum ('reply', 'silent');
create type public.response_length_type as enum ('short', 'medium', 'detailed');
create type public.response_tone as enum ('friendly', 'professional', 'salesy', 'formal');

-- ---------------------------------------------------------------------------------------------------------------------
-- Single owner
-- ---------------------------------------------------------------------------------------------------------------------

create table public.app_config (
    id           boolean primary key default true check (id),
    owner_emails text not null default '',
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);
comment on table public.app_config is
    'Install-wide configuration, always exactly one row. owner_emails is the comma-separated list of email addresses '
    'allowed to use the dashboard; the server writes it from the OWNER_EMAILS environment variable on start-up.';
comment on column public.app_config.owner_emails is 'Comma-separated, case-insensitive list of owner email addresses.';

insert into public.app_config (id, owner_emails) values (true, '');

-- True when the request comes from a signed-in account whose email is one of the owner emails.
-- SECURITY DEFINER so it can read app_config whatever the caller's rights; it only ever returns a boolean.
create function public.is_owner() returns boolean
    language sql stable security definer
    set search_path = ''
as $$
    select coalesce(
        (auth.jwt() ->> 'role') = 'authenticated'
        and exists (
            select 1
            from public.app_config c
            cross join lateral unnest(string_to_array(lower(c.owner_emails), ',')) as e(email)
            where btrim(e.email) <> ''
              and btrim(e.email) = lower(auth.jwt() ->> 'email')
        ),
        false
    );
$$;
comment on function public.is_owner() is
    'True when the caller is signed in with an email listed in app_config.owner_emails. Used by every RLS policy.';

-- ---------------------------------------------------------------------------------------------------------------------
-- Shared trigger functions
-- ---------------------------------------------------------------------------------------------------------------------

create function public.update_updated_at_column() returns trigger
    language plpgsql
    set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Profile and settings
-- ---------------------------------------------------------------------------------------------------------------------

create table public.users_profile (
    id         uuid primary key references auth.users (id) on delete cascade,
    full_name  text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
comment on table public.users_profile is
    'One row per signed-in owner account: the display name shown on the profile page. id is the auth.users id.';

create table public.system_settings (
    id               uuid primary key default gen_random_uuid(),
    company_name     text not null default 'Marketing AI',
    tagline          text,
    support_email    text,
    logo_url         text,
    favicon_url      text,
    primary_color    text default '#128C7E',
    secondary_color  text default '#25D366',
    accent_color     text default '#25D366',
    webhook_url      text,
    webhook_password text,
    created_at       timestamptz default now(),
    updated_at       timestamptz default now()
);
comment on table public.system_settings is
    'Always one row: dashboard branding (name, logo, colours) and the outgoing webhook used by the webhook automation.';
comment on column public.system_settings.webhook_url is 'External webhook URL for WhatsApp message automation';
comment on column public.system_settings.webhook_password is 'Authorization password/secret for webhook API calls';
create unique index system_settings_singleton on public.system_settings ((true));
insert into public.system_settings default values;

create table public.settings (
    id         uuid primary key default gen_random_uuid(),
    key        text not null unique,
    value      text,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);
comment on table public.settings is
    'Free-form key/value settings (one row per key) for values that do not deserve their own column.';

-- ---------------------------------------------------------------------------------------------------------------------
-- WhatsApp connection and sending limits
-- ---------------------------------------------------------------------------------------------------------------------

create table public.whatsapp_connections (
    id             smallint primary key default 1 check (id = 1),
    -- names the saved WhatsApp Web login on the server's disk (.wwebjs_auth/session-<auth_client_id>)
    auth_client_id text not null unique default 'wa-automation-bot',
    -- the logged-in number (E.164 with a leading +), null until the first successful login
    phone_number   text,
    status         text not null default 'off'
        check (status in ('off', 'initializing', 'qr', 'authenticated', 'ready', 'error')),
    status_detail  text,
    -- true = start the session when the server boots
    desired        boolean not null default true,
    last_ready_at  timestamptz,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now()
);
comment on table public.whatsapp_connections is
    'Always one row: the state of the QR-linked WhatsApp Web session (QR shown, ready, error...) and the number it is '
    'logged in as. Written by the server, read by the dashboard to show the connect/reconnect screen.';
insert into public.whatsapp_connections (id) values (1);

create table public.whatsapp_settings (
    id                 uuid primary key default gen_random_uuid(),
    message_count      integer not null default 100,
    time_frame_minutes integer not null default 60,
    break_min_minutes  integer not null default 5,
    break_max_minutes  integer not null default 15,
    api_logs           text,
    campaign_logs      text,
    created_at         timestamptz default now(),
    updated_at         timestamptz default now()
);
comment on table public.whatsapp_settings is
    'Always one row: campaign rate limit (messages per time frame) and the random break taken when it is hit.';
create unique index whatsapp_settings_singleton on public.whatsapp_settings ((true));
insert into public.whatsapp_settings default values;

create table public.whatsapp_api_settings (
    id                   uuid primary key default gen_random_uuid(),
    message_count        integer not null default 100,
    time_frame_minutes   integer not null default 60,
    break_min_minutes    integer not null default 30,
    break_max_minutes    integer not null default 60,
    cooldown_min_seconds integer not null default 2,
    cooldown_max_seconds integer not null default 5,
    -- the API key callers of the public WhatsApp REST API send; regenerated from the dashboard
    phone_secret         text not null default replace(gen_random_uuid()::text, '-', ''),
    phone_number         text,
    created_at           timestamptz default now(),
    updated_at           timestamptz default now()
);
comment on table public.whatsapp_api_settings is
    'Always one row: the public REST API key plus the rate limit, per-message cooldown and break for messages sent '
    'through the API and automations.';
create unique index whatsapp_api_settings_singleton on public.whatsapp_api_settings ((true));
insert into public.whatsapp_api_settings default values;

-- ---------------------------------------------------------------------------------------------------------------------
-- Audiences, contacts, templates, campaigns
-- ---------------------------------------------------------------------------------------------------------------------

create table public.whatsapp_audiences (
    id          uuid primary key default gen_random_uuid(),
    name        text not null,
    description text,
    -- true = the audience is a set of WhatsApp groups (whatsapp_groups) instead of contacts
    is_group    boolean default false,
    created_at  timestamptz not null default now()
);
comment on table public.whatsapp_audiences is
    'A named list campaigns are sent to: either phone contacts (whatsapp_audience_contacts) or WhatsApp groups.';
create index whatsapp_audiences_created_idx on public.whatsapp_audiences (created_at desc);

create table public.whatsapp_audience_contacts (
    id                  uuid primary key default gen_random_uuid(),
    audience_id         uuid references public.whatsapp_audiences (id) on delete cascade,
    phone_number        text not null unique,
    name                text,
    company_name        text,
    status              text default 'new',
    subscription_status text not null default 'subscribed',
    source              text,
    custom_fields       jsonb,
    created_at          timestamptz not null default now()
);
comment on table public.whatsapp_audience_contacts is
    'A campaign recipient: one phone number in an audience, imported from CSV, added by hand or through the API.';
create index whatsapp_audience_contacts_audience_idx on public.whatsapp_audience_contacts (audience_id, created_at desc);

create table public.whatsapp_contacts (
    id            uuid primary key default gen_random_uuid(),
    audience_id   uuid not null references public.whatsapp_audiences (id) on delete cascade,
    phone_number  text not null,
    name          text,
    ai_auto_reply boolean not null default false,
    custom_fields jsonb,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now(),
    constraint whatsapp_contacts_audience_phone_key unique (audience_id, phone_number)
);
comment on table public.whatsapp_contacts is
    'A saved WhatsApp contact on the Contacts page, with a per-contact switch for AI auto-replies.';
create index whatsapp_contacts_phone_idx on public.whatsapp_contacts (phone_number);

create table public.whatsapp_groups (
    id          bigint generated by default as identity primary key,
    audience_id uuid not null references public.whatsapp_audiences (id) on delete cascade,
    group_id    text not null,
    group_name  text,
    created_at  timestamptz not null default now(),
    constraint whatsapp_groups_audience_group_key unique (audience_id, group_id)
);
comment on table public.whatsapp_groups is
    'A WhatsApp group (by its WhatsApp id) picked into a group audience; group campaigns post into each one.';

create table public.whatsapp_templates (
    id           uuid primary key default gen_random_uuid(),
    name         text not null,
    description  text,
    message_body text,
    status       text default 'draft',
    media_url    text,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);
comment on table public.whatsapp_templates is
    'A reusable campaign message: body text with {{placeholders}} and an optional media attachment URL.';
create index whatsapp_templates_created_idx on public.whatsapp_templates (created_at desc);

create table public.whatsapp_campaigns (
    id                uuid primary key default gen_random_uuid(),
    name              text not null,
    status            public.campaign_status not null default 'inactive',
    audience_id       uuid references public.whatsapp_audiences (id) on delete set null,
    template_id       uuid references public.whatsapp_templates (id) on delete set null,
    delay_min_minutes integer not null default 1,
    delay_max_minutes integer not null default 5,
    sent_at           timestamptz,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now()
);
comment on table public.whatsapp_campaigns is
    'A bulk send of one template to one audience. The scheduler works through its sending log, oldest active first.';
create index whatsapp_campaigns_audience_idx on public.whatsapp_campaigns (audience_id);
create index whatsapp_campaigns_template_idx on public.whatsapp_campaigns (template_id);
create index whatsapp_campaigns_status_created_idx on public.whatsapp_campaigns (status, created_at);
create index whatsapp_campaigns_created_idx on public.whatsapp_campaigns (created_at desc);

create table public.whatsapp_sending_log (
    id            uuid primary key default gen_random_uuid(),
    campaign_id   uuid not null references public.whatsapp_campaigns (id) on delete cascade,
    contact_id    uuid not null references public.whatsapp_audience_contacts (id) on delete cascade,
    status        text not null default 'pending',
    message_id    text,
    error_message text,
    sent_at       timestamptz,
    delivered_at  timestamptz,
    read_at       timestamptz,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);
comment on table public.whatsapp_sending_log is
    'One campaign message to one contact: pending until the scheduler sends it, then sent/delivered/read or failed. '
    'Also the source of the campaign stats and the WhatsApp logs page.';
create index whatsapp_sending_log_campaign_status_idx on public.whatsapp_sending_log (campaign_id, status);
create index whatsapp_sending_log_contact_idx on public.whatsapp_sending_log (contact_id);
create index whatsapp_sending_log_pending_idx on public.whatsapp_sending_log (campaign_id, created_at) where status = 'pending';
create index whatsapp_sending_log_sent_idx on public.whatsapp_sending_log (updated_at desc) where status = 'sent';
create index whatsapp_sending_log_created_idx on public.whatsapp_sending_log (created_at desc);

create table public.whatsapp_group_sending_log (
    id          bigint generated by default as identity primary key,
    campaign_id uuid not null references public.whatsapp_campaigns (id) on delete cascade,
    group_id    bigint not null references public.whatsapp_groups (id) on delete cascade,
    status      text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'delivered')),
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);
comment on table public.whatsapp_group_sending_log is
    'One group campaign message to one WhatsApp group: pending until the scheduler posts it, then sent or failed. '
    'Rows are created automatically when a campaign is created for a group audience.';
create index whatsapp_group_sending_log_campaign_idx on public.whatsapp_group_sending_log (campaign_id, status);
create index whatsapp_group_sending_log_group_idx on public.whatsapp_group_sending_log (group_id);
create index whatsapp_group_sending_log_pending_idx on public.whatsapp_group_sending_log (campaign_id, created_at) where status = 'pending';

-- A campaign for a group audience gets one pending row per group, the way contact campaigns get theirs from the app.
create function public.seed_group_sending_log() returns trigger
    language plpgsql
    set search_path = ''
as $$
begin
    if new.audience_id is not null
       and exists (select 1 from public.whatsapp_audiences a where a.id = new.audience_id and a.is_group) then
        insert into public.whatsapp_group_sending_log (campaign_id, group_id)
        select new.id, g.id from public.whatsapp_groups g where g.audience_id = new.audience_id;
    end if;
    return new;
end;
$$;

create trigger whatsapp_campaigns_seed_group_log
    after insert on public.whatsapp_campaigns
    for each row execute function public.seed_group_sending_log();

-- ---------------------------------------------------------------------------------------------------------------------
-- Outbox / message history, live inbox, summaries
-- ---------------------------------------------------------------------------------------------------------------------

create table public.whatsapp_inbox_messages (
    id              uuid primary key default gen_random_uuid(),
    to_number       text not null,
    message_body    text,
    media_url       text,
    "timestamp"     timestamptz not null default now(),
    -- pending (queued API/automation send) | sent | failed | received (inbound)
    status          text,
    raw_data        jsonb,
    execution_time  timestamptz,
    auto_replied_at timestamptz,
    is_opted_out    boolean default false,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);
comment on table public.whatsapp_inbox_messages is
    'Message history used by the API and automations: queued outgoing API sends (pending, released at execution_time '
    'with the configured cooldown) and every inbound/outbound message the automations reason over.';
create index whatsapp_inbox_messages_timestamp_idx on public.whatsapp_inbox_messages ("timestamp" desc);
create index whatsapp_inbox_messages_to_number_idx on public.whatsapp_inbox_messages (to_number, "timestamp" desc);
create index whatsapp_inbox_messages_created_idx on public.whatsapp_inbox_messages (created_at desc);
create index whatsapp_inbox_messages_pending_idx on public.whatsapp_inbox_messages (execution_time) where status = 'pending';
create index whatsapp_inbox_messages_exec_idx on public.whatsapp_inbox_messages (execution_time desc) where execution_time is not null;
create index whatsapp_inbox_messages_sent_idx on public.whatsapp_inbox_messages (updated_at desc) where status = 'sent';
create index whatsapp_inbox_messages_wa_id_idx on public.whatsapp_inbox_messages ((raw_data ->> 'id'));

-- Spaces queued sends apart: each new row runs a random cooldown after the latest scheduled one.
create function public.set_execution_time_on_insert() returns trigger
    language plpgsql
    set search_path = ''
as $$
declare
    v_min int;
    v_max int;
    v_random_seconds int;
    v_last_execution_time timestamptz;
begin
    select coalesce(cooldown_min_seconds, 2), coalesce(cooldown_max_seconds, 5)
    into v_min, v_max
    from public.whatsapp_api_settings
    limit 1;

    v_min := coalesce(v_min, 2);
    v_max := greatest(coalesce(v_max, 5), v_min);
    v_random_seconds := floor(random() * (v_max - v_min + 1) + v_min);

    select execution_time
    into v_last_execution_time
    from public.whatsapp_inbox_messages
    where execution_time is not null
    order by execution_time desc
    limit 1;

    if v_last_execution_time is null or v_last_execution_time < now() then
        new.execution_time := now() + make_interval(secs => v_random_seconds);
    else
        new.execution_time := v_last_execution_time + make_interval(secs => v_random_seconds);
    end if;

    return new;
end;
$$;

create trigger trg_set_execution_time
    before insert on public.whatsapp_inbox_messages
    for each row execute function public.set_execution_time_on_insert();

-- Live inbox. `channel` is always 'web' (WhatsApp Web via QR); it stays as a column so the unique key and the
-- server's upserts keep their shape.
create table public.wa_conversations (
    id                     uuid primary key default gen_random_uuid(),
    channel                text not null default 'web' check (channel = 'web'),
    -- "<digits>@c.us", or "<id>@lid" (WhatsApp's private id for a contact, which is not a phone number)
    chat_id                text not null,
    -- the real phone number in digits; null for an @lid chat whose number WhatsApp has not shared
    phone                  text,
    -- the name saved in the phone's contacts, or a business's verified name (refreshed from WhatsApp)
    name                   text,
    -- the name the person set on their own WhatsApp profile ("~Aman" in WhatsApp)
    push_name              text,
    -- a name the owner typed in the dashboard; wins over the other two and is never overwritten
    custom_name            text,
    last_message_text      text,
    last_message_at        timestamptz,
    last_message_direction text check (last_message_direction in ('in', 'out')),
    unread_count           integer not null default 0,
    status                 text not null default 'open' check (status in ('open', 'closed')),
    labels                 text[] not null default '{}',
    blocked                boolean not null default false,
    -- the contact's WhatsApp profile photo, copied to Storage; avatar_source is WhatsApp's file path, so a new photo is
    -- spotted when it changes; null when they have none or hide it
    avatar_url             text,
    avatar_source          text,
    avatar_checked_at      timestamptz,
    -- the contact's "About" line and when they set it
    about                  text,
    about_set_at           timestamptz,
    -- WhatsApp Business account, with its public profile (description, category, email, websites, address, hours)
    is_business            boolean not null default false,
    business_profile       jsonb,
    -- the same chat flags as on the phone, kept in step both ways
    pinned                 boolean not null default false,
    archived               boolean not null default false,
    -- muted until this time; 'infinity' for "always"
    muted_until            timestamptz,
    -- a group chat (@g.us): name is the group's subject, participants_count and group_description from WhatsApp
    is_group               boolean not null default false,
    participants_count     integer,
    group_description      text,
    -- your own number ("Message yourself")
    is_self                boolean not null default false,
    -- in the Favorites filter
    favorite               boolean not null default false,
    -- tick state of the last message when it is ours, and who sent the last message in a group
    last_message_status    text,
    last_message_sender    text,
    created_at             timestamptz not null default now(),
    updated_at             timestamptz not null default now(),
    constraint wa_conversations_channel_chat_id_key unique (channel, chat_id)
);
comment on table public.wa_conversations is
    'Live inbox: one row per WhatsApp chat, carrying what the chat list needs (last message, unread count, labels, '
    'blocked) so the list never scans messages.';
create index wa_conversations_last_idx on public.wa_conversations (last_message_at desc nulls last);
-- profile photo refresh picks the chats checked longest ago
create index wa_conversations_group_idx on public.wa_conversations (last_message_at desc) where is_group;
create index wa_conversations_avatar_checked_idx on public.wa_conversations (avatar_checked_at nulls first);

create table public.wa_messages (
    id              uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references public.wa_conversations (id) on delete cascade,
    channel         text not null default 'web' check (channel = 'web'),
    chat_id         text not null,
    direction       text not null check (direction in ('in', 'out')),
    -- text | image | video | audio | document | sticker | location | other
    type            text not null default 'text',
    body            text,
    media_url       text,
    media_mime      text,
    -- in: received | out: pending -> sent -> delivered -> read, or failed
    status          text not null default 'sent',
    wa_message_id   text,
    -- set by the dashboard on send so the optimistic bubble can be matched to the row
    client_ref      text,
    sender_name     text,
    -- in a group: who sent it (their WhatsApp id)
    sender_id       text,
    error           text,
    -- file name and size of an attachment (documents show them)
    media_name      text,
    media_size      bigint,
    -- true for a recorded voice note (as opposed to an audio file)
    is_voice        boolean not null default false,
    -- the message this one replies to: its WhatsApp id plus a copy of what it said, so the quote shows even when
    -- the original is not loaded
    quoted_wa_id    text,
    quoted_body     text,
    quoted_type     text,
    quoted_from_me  boolean,
    -- emoji reactions: { "<sender id or 'me'>": "👍" }
    reactions       jsonb not null default '{}'::jsonb,
    edited_at       timestamptz,
    -- starred on the phone or in the dashboard
    starred         boolean not null default false,
    -- deleted for everyone; body and file are cleared
    deleted_at      timestamptz,
    created_at      timestamptz not null default now(),
    -- plain UNIQUE (NULLs never conflict) so ON CONFLICT (wa_message_id) works for PostgREST upserts
    constraint wa_messages_wa_message_id_key unique (wa_message_id)
);
comment on table public.wa_messages is
    'Live inbox: one row per chat message (in or out). Media lives in the whatsapp-media storage bucket; the row keeps '
    'only its URL.';
create index wa_messages_conv_created_idx on public.wa_messages (conversation_id, created_at desc);
create index wa_messages_client_ref_idx on public.wa_messages (client_ref) where client_ref is not null;
-- starred messages of a chat (Contact info) and media/links/docs galleries
create index wa_messages_starred_idx on public.wa_messages (conversation_id, created_at desc) where starred;
create index wa_messages_media_idx on public.wa_messages (conversation_id, type, created_at desc) where media_url is not null;

-- Keep the conversation summary in step with its messages, so the chat list is one indexed read.
create function public.wa_messages_after_insert() returns trigger
    language plpgsql
    set search_path = ''
as $$
begin
    update public.wa_conversations
    set last_message_text = case when new.deleted_at is not null then 'This message was deleted' else coalesce(nullif(new.body, ''), case new.type
            when 'image' then '📷 Photo'
            when 'video' then '🎥 Video'
            when 'audio' then '🎤 Voice message'
            when 'document' then '📄 Document'
            when 'sticker' then 'Sticker'
            when 'location' then '📍 Location'
            when 'text' then ''
            else 'Message'
        end) end,
        last_message_at = new.created_at,
        last_message_direction = new.direction,
        last_message_status = new.status,
        last_message_sender = case when new.direction = 'in' then new.sender_name end,
        unread_count = case when new.direction = 'in' then unread_count + 1 else unread_count end,
        status = 'open',
        updated_at = now()
    where id = new.conversation_id
      and (last_message_at is null or new.created_at >= last_message_at);
    return new;
end;
$$;

create trigger trg_wa_messages_after_insert
    after insert on public.wa_messages
    for each row execute function public.wa_messages_after_insert();

-- Ticks in the chat list follow the delivery status of the chat's latest message.
create function public.wa_messages_after_status() returns trigger
    language plpgsql
    set search_path = ''
as $$
begin
    update public.wa_conversations
    set last_message_status = new.status
    where id = new.conversation_id and last_message_at = new.created_at;
    return new;
end;
$$;

create trigger trg_wa_messages_after_status
    after update of status on public.wa_messages
    for each row when (old.status is distinct from new.status)
    execute function public.wa_messages_after_status();

create table public.whatsapp_conversation_summaries (
    id                 uuid primary key default gen_random_uuid(),
    contact_number     text not null unique,
    summary            text not null default '',
    message_count      integer not null default 0,
    last_summarized_at timestamptz not null default now(),
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now()
);
comment on table public.whatsapp_conversation_summaries is
    'A rolling AI summary of one contact''s conversation, fed to the AI reply prompt instead of the full history.';

-- ---------------------------------------------------------------------------------------------------------------------
-- Automations
-- ---------------------------------------------------------------------------------------------------------------------

create table public.automations (
    key        text primary key,
    platform   public.automation_platform not null default 'whatsapp',
    enabled    boolean not null default false,
    -- always 'web' (WhatsApp Web); kept as a column so existing reads keep working
    channel    text not null default 'web' check (channel = 'web'),
    config     jsonb not null default '{}'::jsonb,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);
comment on table public.automations is
    'One row per automation card (faq, drip, giveaway, moderation...): whether it is switched on and its settings.';

create table public.automation_state (
    automation_key text not null references public.automations (key) on delete cascade,
    state_key      text not null,
    data           jsonb not null default '{}'::jsonb,
    updated_at     timestamptz default now(),
    primary key (automation_key, state_key)
);
comment on table public.automation_state is
    'Working memory an automation keeps between messages (counters, last-run markers, per-chat state), by key.';

create table public.automation_submissions (
    id             uuid primary key default gen_random_uuid(),
    automation_key text not null references public.automations (key) on delete cascade,
    ref            text not null,
    source         text not null,
    chat_id        text not null,
    contact_id     text not null,
    contact_name   text,
    data           jsonb not null default '{}'::jsonb,
    created_at     timestamptz default now(),
    constraint automation_submissions_key_ref_key unique (automation_key, ref)
);
comment on table public.automation_submissions is
    'Something a contact handed in through an automation (giveaway entry, form answers...), shown on its card.';
create index automation_submissions_key_created_idx on public.automation_submissions (automation_key, created_at desc);

create table public.automation_settings (
    id                     uuid primary key default gen_random_uuid(),
    platform               public.automation_platform not null default 'whatsapp' unique,
    ai_enabled             boolean not null default false,
    conditional_enabled    boolean not null default false,
    ai_reply_delay_seconds integer not null default 30,
    created_at             timestamptz default now(),
    updated_at             timestamptz default now()
);
comment on table public.automation_settings is
    'Master switches for automatic replies: AI replies on/off, conditional flows on/off and the AI reply delay.';

create table public.ai_prompt_config (
    id                uuid primary key default gen_random_uuid(),
    platform          public.automation_platform not null default 'whatsapp' unique,
    general_prompt    text not null default '',
    allowed_topics    jsonb not null default '[]'::jsonb,
    restricted_topics jsonb not null default '[]'::jsonb,
    fallback_message  text not null default 'Sorry, I can only help with our services.',
    fallback_mode     public.fallback_mode not null default 'reply',
    tone              public.response_tone not null default 'friendly',
    response_length   public.response_length_type not null default 'medium',
    formatting_rules  jsonb not null default '{}'::jsonb,
    created_at        timestamptz default now(),
    updated_at        timestamptz default now()
);
comment on table public.ai_prompt_config is
    'How the prompt-based AI replies: business prompt, allowed and restricted topics, tone, length and fallback.';

create table public.conditional_flows (
    id               uuid primary key default gen_random_uuid(),
    platform         public.automation_platform not null default 'whatsapp',
    name             text not null,
    description      text,
    is_active        boolean not null default true,
    trigger_keywords jsonb not null default '[]'::jsonb,
    steps            jsonb not null default '[]'::jsonb,
    created_at       timestamptz default now(),
    updated_at       timestamptz default now()
);
comment on table public.conditional_flows is
    'A keyword-triggered conversation flow: trigger words and the question/answer steps that follow.';

create table public.conditional_flow_sessions (
    id              uuid primary key default gen_random_uuid(),
    platform        public.automation_platform not null default 'whatsapp',
    contact_number  text not null,
    flow_id         uuid references public.conditional_flows (id) on delete cascade,
    current_step_id text not null,
    is_active       boolean not null default true,
    started_at      timestamptz default now(),
    last_activity   timestamptz default now(),
    constraint conditional_flow_sessions_platform_contact_key unique (platform, contact_number)
);
comment on table public.conditional_flow_sessions is
    'Where one contact currently is inside a conditional flow (one active session per contact).';
create index conditional_flow_sessions_flow_idx on public.conditional_flow_sessions (flow_id);

create table public.auto_reply_log (
    id                 uuid primary key default gen_random_uuid(),
    platform           public.automation_platform not null,
    contact_identifier text not null,
    reply_type         text not null,
    trigger_text       text,
    reply_text         text,
    flow_id            uuid references public.conditional_flows (id) on delete set null,
    flow_step_id       text,
    sent_at            timestamptz default now(),
    created_at         timestamptz default now()
);
comment on table public.auto_reply_log is
    'Every automatic reply sent (AI, FAQ, command, flow step...): what triggered it and what was answered.';
create index auto_reply_log_contact_idx on public.auto_reply_log (contact_identifier, sent_at desc);
create index auto_reply_log_flow_idx on public.auto_reply_log (flow_id);
create index auto_reply_log_created_idx on public.auto_reply_log (created_at desc);

create table public.opted_out_contacts (
    id                 uuid primary key default gen_random_uuid(),
    platform           public.automation_platform not null,
    contact_identifier text not null,
    opted_out_at       timestamptz default now(),
    created_at         timestamptz default now(),
    constraint opted_out_contacts_platform_contact_key unique (platform, contact_identifier)
);
comment on table public.opted_out_contacts is
    'Contacts who asked not to be messaged (STOP); automations and campaigns skip them.';

create table public.webhook_contact (
    id             bigint generated by default as identity primary key,
    username       text not null,
    contact_number text not null unique,
    is_active      boolean not null default true,
    created_at     timestamptz default now()
);
comment on table public.webhook_contact is
    'A number whose incoming WhatsApp messages are forwarded to the external webhook (webhook automation).';

create table public.wa_leads (
    id               uuid primary key default gen_random_uuid(),
    chat_id          text not null unique,
    contact_name     text,
    name             text,
    email            text,
    company          text,
    need             text,
    status           text not null default 'new' check (status in ('new', 'qualified', 'contacted', 'won', 'lost')),
    last_excerpt     text,
    followup_sent_at timestamptz,
    created_at       timestamptz default now(),
    updated_at       timestamptz default now()
);
comment on table public.wa_leads is 'A lead found by the lead-capture automation in a WhatsApp chat, one per chat.';
create index wa_leads_created_idx on public.wa_leads (created_at desc);
create index wa_leads_status_idx on public.wa_leads (status);

create table public.wa_conversation_tags (
    id            uuid primary key default gen_random_uuid(),
    chat_id       text not null unique,
    contact_name  text,
    sentiment     text check (sentiment in ('positive', 'neutral', 'negative')),
    intent        text check (intent in ('sales', 'support', 'complaint', 'other')),
    last_message  text,
    message_count integer not null default 0,
    created_at    timestamptz default now(),
    updated_at    timestamptz default now()
);
comment on table public.wa_conversation_tags is
    'Sentiment and intent the conversation-tags automation gave a chat, one row per chat.';
create index wa_conversation_tags_updated_idx on public.wa_conversation_tags (updated_at desc);

create table public.wa_booking_requests (
    id             uuid primary key default gen_random_uuid(),
    chat_id        text not null,
    contact_name   text,
    name           text,
    preferred_date text,
    preferred_time text,
    reason         text,
    status         text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled')),
    created_at     timestamptz default now(),
    updated_at     timestamptz default now()
);
comment on table public.wa_booking_requests is
    'An appointment request the booking-requests automation picked out of a chat, waiting to be confirmed.';
create index wa_booking_requests_created_idx on public.wa_booking_requests (created_at desc);
create index wa_booking_requests_chat_idx on public.wa_booking_requests (chat_id);
create index wa_booking_requests_pending_idx on public.wa_booking_requests (created_at) where status = 'pending';

create table public.wa_support_tickets (
    id              uuid primary key default gen_random_uuid(),
    ref             text not null unique,
    chat_id         text not null,
    contact_name    text,
    issue_summary   text,
    order_reference text,
    status          text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
    created_at      timestamptz default now(),
    updated_at      timestamptz default now()
);
comment on table public.wa_support_tickets is
    'A support ticket the support-tickets automation opened from a WhatsApp chat.';
create index wa_support_tickets_created_idx on public.wa_support_tickets (created_at desc);
create index wa_support_tickets_chat_idx on public.wa_support_tickets (chat_id);
create index wa_support_tickets_status_idx on public.wa_support_tickets (status, updated_at);

create table public.wa_feedback_requests (
    id           uuid primary key default gen_random_uuid(),
    chat_id      text not null,
    contact_name text,
    source_type  text not null default 'ticket' check (source_type = 'ticket'),
    source_id    uuid not null,
    rating       smallint check (rating between 1 and 5),
    comment      text,
    status       text not null default 'pending' check (status in ('pending', 'responded', 'skipped')),
    created_at   timestamptz default now(),
    responded_at timestamptz,
    constraint wa_feedback_requests_source_key unique (source_type, source_id)
);
comment on table public.wa_feedback_requests is
    'A rating request the feedback automation sent after a ticket closed, and the contact''s answer.';
create index wa_feedback_requests_created_idx on public.wa_feedback_requests (created_at desc);
create index wa_feedback_requests_pending_idx on public.wa_feedback_requests (chat_id, created_at desc) where status = 'pending';

create table public.wa_drip_enrollments (
    id           uuid primary key default gen_random_uuid(),
    chat_id      text not null unique,
    contact_name text,
    current_step integer not null default 0,
    next_send_at timestamptz not null,
    status       text not null default 'active' check (status in ('active', 'completed', 'stopped')),
    enrolled_at  timestamptz default now(),
    updated_at   timestamptz default now()
);
comment on table public.wa_drip_enrollments is
    'A contact going through the drip sequence: which step is next and when it is due.';
create index wa_drip_enrollments_due_idx on public.wa_drip_enrollments (next_send_at) where status = 'active';

-- ---------------------------------------------------------------------------------------------------------------------
-- Audit logs
-- ---------------------------------------------------------------------------------------------------------------------

create table public.ai_interaction_log (
    id                 uuid primary key default gen_random_uuid(),
    platform           public.automation_platform not null default 'whatsapp',
    feature            text,
    contact_identifier text not null,
    model              text not null,
    status             text not null check (status in ('success', 'error')),
    system_prompt      text,
    user_input         text,
    final_prompt       text,
    request_messages   jsonb not null default '[]'::jsonb,
    response_text      text,
    raw_response       jsonb,
    error_message      text,
    latency_ms         integer,
    input_tokens       integer,
    output_tokens      integer,
    cost_usd           numeric(12, 6),
    created_at         timestamptz not null default now()
);
comment on table public.ai_interaction_log is
    'Every Claude request the app made: prompt, answer, tokens, cost and latency, by feature. Feeds the AI logs page.';
create index ai_interaction_log_created_idx on public.ai_interaction_log (created_at desc);
create index ai_interaction_log_contact_idx on public.ai_interaction_log (contact_identifier, created_at desc);
create index ai_interaction_log_feature_idx on public.ai_interaction_log (feature, created_at desc);

create table public.mcp_tool_log (
    id            uuid primary key default gen_random_uuid(),
    server        text not null,
    tool          text not null,
    status        text not null check (status in ('success', 'error')),
    arg_keys      text[],
    args_preview  text,
    error_message text,
    latency_ms    integer,
    created_at    timestamptz not null default now()
);
comment on table public.mcp_tool_log is
    'Audit trail of every MCP tool call (whatsapp, crm, analytics, automation servers): tool, outcome, timing.';
create index mcp_tool_log_created_idx on public.mcp_tool_log (created_at desc);
create index mcp_tool_log_server_idx on public.mcp_tool_log (server, created_at desc);
create index mcp_tool_log_tool_idx on public.mcp_tool_log (tool, created_at desc);

-- ---------------------------------------------------------------------------------------------------------------------
-- updated_at triggers: every table with an updated_at column
-- ---------------------------------------------------------------------------------------------------------------------

do $$
declare t text;
begin
    for t in
        select c.table_name
        from information_schema.columns c
        join pg_tables p on p.schemaname = c.table_schema and p.tablename = c.table_name
        where c.table_schema = 'public' and c.column_name = 'updated_at'
        order by c.table_name
    loop
        execute format(
            'create trigger %I before update on public.%I for each row execute function public.update_updated_at_column()',
            t || '_updated_at', t
        );
    end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Views and read functions (security invoker: they see what the caller's RLS allows)
-- ---------------------------------------------------------------------------------------------------------------------

create view public.updates_stats with (security_invoker = true) as
    select count(wsl.*) as updates_count,
           ws.message_count,
           ws.time_frame_minutes,
           (count(wsl.*) > ws.message_count) as is_limit_exceeded
    from public.whatsapp_settings ws
    left join public.whatsapp_sending_log wsl
        on wsl.status = 'sent'
       and wsl.updated_at >= now() - make_interval(mins => ws.time_frame_minutes)
    group by ws.id, ws.message_count, ws.time_frame_minutes;
comment on view public.updates_stats is 'Campaign messages sent in the current rate-limit window and whether the limit is hit.';

create view public.inbox_updates_stats with (security_invoker = true) as
    select count(wim.*) as updates_count,
           ws.message_count,
           ws.time_frame_minutes,
           (count(wim.*) > ws.message_count) as is_limit_exceeded
    from public.whatsapp_api_settings ws
    left join public.whatsapp_inbox_messages wim
        on wim.status = 'sent'
       and wim.updated_at >= now() - make_interval(mins => ws.time_frame_minutes)
    group by ws.id, ws.message_count, ws.time_frame_minutes;
comment on view public.inbox_updates_stats is 'API/automation messages sent in the current rate-limit window and whether the limit is hit.';

create view public.wa_contact_last_inbound with (security_invoker = true) as
    select to_number as chat_id, max("timestamp") as last_inbound_at
    from public.whatsapp_inbox_messages
    where status = 'received'
    group by to_number;
comment on view public.wa_contact_last_inbound is 'When each contact last wrote to us (used by re-engagement and engagement automations).';

create function public.get_whatsapp_campaigns()
    returns table (id uuid, name text, status text, sent_at timestamptz, created_at timestamptz,
                   delay_min_minutes integer, delay_max_minutes integer, audience_id uuid, template_id uuid)
    language sql stable
    set search_path = ''
as $$
    select c.id, c.name, c.status::text, c.sent_at, c.created_at, c.delay_min_minutes, c.delay_max_minutes,
           c.audience_id, c.template_id
    from public.whatsapp_campaigns c
    order by c.created_at desc;
$$;

create function public.get_whatsapp_templates()
    returns table (id uuid, name text, description text, message_body text, status text, media_url text,
                   created_at timestamptz, updated_at timestamptz)
    language sql stable
    set search_path = ''
as $$
    select t.id, t.name, t.description, t.message_body, t.status, t.media_url, t.created_at, t.updated_at
    from public.whatsapp_templates t
    order by t.created_at desc;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Realtime: the inbox subscribes to both tables. FULL identity so UPDATE events carry every column.
-- ---------------------------------------------------------------------------------------------------------------------

alter table public.wa_conversations replica identity full;
alter table public.wa_messages replica identity full;
do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
        begin
            alter publication supabase_realtime add table public.wa_conversations;
        exception when duplicate_object then null;
        end;
        begin
            alter publication supabase_realtime add table public.wa_messages;
        exception when duplicate_object then null;
        end;
    end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------------------------------------------------

-- Every table: RLS on. service_role bypasses it (the server). authenticated gets in only as the owner.
do $$
declare t text;
begin
    for t in select tablename from pg_tables where schemaname = 'public' order by tablename loop
        execute format('alter table public.%I enable row level security', t);
    end loop;
end $$;

-- Owner reads and writes these straight from the browser or through user-scoped server actions.
do $$
declare t text;
begin
    foreach t in array array[
        'users_profile', 'system_settings', 'settings', 'whatsapp_settings', 'whatsapp_api_settings',
        'whatsapp_audiences', 'whatsapp_audience_contacts', 'whatsapp_contacts', 'whatsapp_groups',
        'whatsapp_templates', 'whatsapp_campaigns', 'whatsapp_sending_log', 'whatsapp_group_sending_log',
        'whatsapp_inbox_messages', 'whatsapp_conversation_summaries',
        'automations', 'automation_state', 'automation_submissions', 'automation_settings', 'ai_prompt_config',
        'conditional_flows', 'conditional_flow_sessions', 'auto_reply_log', 'opted_out_contacts', 'webhook_contact',
        'wa_leads', 'wa_conversation_tags', 'wa_booking_requests', 'wa_support_tickets', 'wa_feedback_requests',
        'wa_drip_enrollments'
    ] loop
        execute format(
            'create policy "owner: full access" on public.%I for all to authenticated '
            'using ((select public.is_owner())) with check ((select public.is_owner()))', t
        );
    end loop;
end $$;

-- Read-only for the owner: written by the server only (session state, inbox, audit trails, owner list).
do $$
declare t text;
begin
    foreach t in array array[
        'app_config', 'whatsapp_connections', 'wa_conversations', 'wa_messages', 'ai_interaction_log', 'mcp_tool_log'
    ] loop
        execute format(
            'create policy "owner: read" on public.%I for select to authenticated using ((select public.is_owner()))', t
        );
    end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Grants: least privilege
-- ---------------------------------------------------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- authenticated: data access is still decided row by row by the policies above
grant select, insert, update, delete on
    public.users_profile, public.system_settings, public.settings, public.whatsapp_settings,
    public.whatsapp_api_settings, public.whatsapp_audiences, public.whatsapp_audience_contacts,
    public.whatsapp_contacts, public.whatsapp_groups, public.whatsapp_templates, public.whatsapp_campaigns,
    public.whatsapp_sending_log, public.whatsapp_group_sending_log, public.whatsapp_inbox_messages,
    public.whatsapp_conversation_summaries, public.automations, public.automation_state,
    public.automation_submissions, public.automation_settings, public.ai_prompt_config, public.conditional_flows,
    public.conditional_flow_sessions, public.auto_reply_log, public.opted_out_contacts, public.webhook_contact,
    public.wa_leads, public.wa_conversation_tags, public.wa_booking_requests, public.wa_support_tickets,
    public.wa_feedback_requests, public.wa_drip_enrollments
to authenticated;
grant select on
    public.app_config, public.whatsapp_connections, public.wa_conversations, public.wa_messages,
    public.ai_interaction_log, public.mcp_tool_log,
    public.updates_stats, public.inbox_updates_stats, public.wa_contact_last_inbound
to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.is_owner() to authenticated;
grant execute on function public.get_whatsapp_campaigns() to authenticated;
grant execute on function public.get_whatsapp_templates() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Storage: chat/campaign media and branding files. Public to read (by URL), only the owner or the server writes.
-- ---------------------------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('whatsapp-media', 'whatsapp-media', true),
       ('branding', 'branding', true)
on conflict (id) do update set public = excluded.public;

create policy "owner: read media and branding" on storage.objects
    for select to authenticated
    using (bucket_id in ('whatsapp-media', 'branding') and (select public.is_owner()));
create policy "owner: upload media and branding" on storage.objects
    for insert to authenticated
    with check (bucket_id in ('whatsapp-media', 'branding') and (select public.is_owner()));
create policy "owner: update media and branding" on storage.objects
    for update to authenticated
    using (bucket_id in ('whatsapp-media', 'branding') and (select public.is_owner()))
    with check (bucket_id in ('whatsapp-media', 'branding') and (select public.is_owner()));
create policy "owner: delete media and branding" on storage.objects
    for delete to authenticated
    using (bucket_id in ('whatsapp-media', 'branding') and (select public.is_owner()));
