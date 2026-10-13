-- Migration: Instagram connect + comment/DM automation (ported from ochra-automation)
-- Purpose: connected Instagram professional accounts, their encrypted tokens, the people who
-- interact with them, automations, inbound webhook events (which double as the job queue),
-- and a log of every run and step.
--
-- Every table has RLS on and no policies: the app only touches them through the service role,
-- after checking the caller itself. The token table in particular must never be readable by a
-- browser.

-- ---------------------------------------------------------------------------
-- Connections
-- ---------------------------------------------------------------------------

create table if not exists public.instagram_connections (
  id uuid primary key default gen_random_uuid(),
  external_account_id text not null,
  username text,
  display_name text,
  avatar_url text,
  status text not null default 'active' check (status in ('active', 'expired', 'revoked', 'error')),
  scopes text[] not null default '{}',
  token_expires_at timestamptz,
  metadata jsonb not null default '{}',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- one Instagram account is one row, so inbound webhooks route unambiguously
  constraint instagram_connections_account_unique unique (external_account_id)
);

create table if not exists public.instagram_connection_credentials (
  connection_id uuid primary key references public.instagram_connections (id) on delete cascade,
  access_token_encrypted text not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Contacts: people who commented on / messaged a connected account
-- ---------------------------------------------------------------------------

create table if not exists public.instagram_contacts (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.instagram_connections (id) on delete cascade,
  external_user_id text not null,
  username text,
  display_name text,
  avatar_url text,
  email text,
  follows_account boolean,
  follows_checked_at timestamptz,
  last_interaction_at timestamptz,
  -- only a DM / story reply / button tap opens Instagram's 24h messaging window; a comment does not
  last_messaged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint instagram_contacts_unique unique (connection_id, external_user_id)
);

-- ---------------------------------------------------------------------------
-- Automations
-- ---------------------------------------------------------------------------

create table if not exists public.instagram_automations (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.instagram_connections (id) on delete cascade,
  name text not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'paused')),
  -- normalized event type: comment.created, message.received, story.reply, story.mention, live_comment.created
  trigger_type text not null,
  -- keywords / match mode / post ids, validated by the app per trigger type
  trigger_config jsonb not null default '{}',
  -- step graph: { start, steps: { [id]: step } }
  flow jsonb not null default '{"start": null, "steps": {}}',
  -- the form the flow was built from, so the editor can reopen it
  template text,
  template_values jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists instagram_automations_active_idx
  on public.instagram_automations (connection_id, trigger_type) where status = 'active';

-- ---------------------------------------------------------------------------
-- Inbound events, which are also the job queue
-- ---------------------------------------------------------------------------

create table if not exists public.instagram_events (
  id bigint generated always as identity primary key,
  connection_id uuid references public.instagram_connections (id) on delete cascade,
  event_type text not null,
  -- Meta retries deliveries for up to 36h, so this is the dedupe key
  external_event_id text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  -- the human-feeling pause before replying is served by this column, not by a sleeping worker
  process_after timestamptz not null default now(),
  attempts integer not null default 0,
  locked_until timestamptz,
  processed_at timestamptz,
  last_error text,
  constraint instagram_events_external_unique unique (external_event_id)
);

create index if not exists instagram_events_pending_idx
  on public.instagram_events (process_after) where processed_at is null;

-- ---------------------------------------------------------------------------
-- Runs and step logs
-- ---------------------------------------------------------------------------

create table if not exists public.instagram_automation_runs (
  id uuid primary key default gen_random_uuid(),
  automation_id uuid not null references public.instagram_automations (id) on delete cascade,
  contact_id uuid references public.instagram_contacts (id) on delete set null,
  event_id bigint references public.instagram_events (id) on delete set null,
  status text not null default 'running' check (status in ('running', 'waiting', 'completed', 'failed', 'skipped')),
  current_step_id text,
  -- when waiting for a button tap: which step it is parked on
  waiting_for jsonb,
  context jsonb not null default '{}',
  error text,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint instagram_automation_runs_unique unique (automation_id, event_id)
);

create index if not exists instagram_automation_runs_started_idx on public.instagram_automation_runs (started_at desc);
create index if not exists instagram_automation_runs_waiting_idx
  on public.instagram_automation_runs (contact_id) where status = 'waiting';

create table if not exists public.instagram_automation_run_steps (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.instagram_automation_runs (id) on delete cascade,
  step_id text not null,
  step_type text not null,
  status text not null,
  output jsonb,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists instagram_automation_run_steps_run_idx on public.instagram_automation_run_steps (run_id);

-- One DM per person per post per automation. Every comment is its own run, so without this
-- somebody commenting fifty times gets fifty DMs -- and spends fifty of the account's 750 an hour.
create table if not exists public.instagram_private_replies (
  automation_id uuid not null references public.instagram_automations (id) on delete cascade,
  contact_id uuid not null references public.instagram_contacts (id) on delete cascade,
  media_id text not null,
  sent_at timestamptz not null default now(),
  primary key (automation_id, contact_id, media_id)
);

-- Answer for Meta's data-deletion callback
create table if not exists public.instagram_data_deletion_requests (
  confirmation_code text primary key,
  external_user_id text not null,
  connections_revoked integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create or replace function public.instagram_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger instagram_connections_updated_at before update on public.instagram_connections
  for each row execute function public.instagram_set_updated_at();
create trigger instagram_connection_credentials_updated_at before update on public.instagram_connection_credentials
  for each row execute function public.instagram_set_updated_at();
create trigger instagram_contacts_updated_at before update on public.instagram_contacts
  for each row execute function public.instagram_set_updated_at();
create trigger instagram_automations_updated_at before update on public.instagram_automations
  for each row execute function public.instagram_set_updated_at();
create trigger instagram_automation_runs_updated_at before update on public.instagram_automation_runs
  for each row execute function public.instagram_set_updated_at();

-- ---------------------------------------------------------------------------
-- Queue: claim due events without two workers taking the same one
-- ---------------------------------------------------------------------------

create or replace function public.claim_instagram_events(p_batch integer, p_lock_seconds integer, p_max_attempts integer)
returns setof public.instagram_events
language sql
security definer
set search_path = ''
as $$
  update public.instagram_events e
     set locked_until = now() + make_interval(secs => p_lock_seconds),
         attempts = e.attempts + 1
   where e.id in (
     select id
       from public.instagram_events
      where processed_at is null
        and process_after <= now()
        and (locked_until is null or locked_until < now())
        and attempts < p_max_attempts
      order by process_after
      limit p_batch
      for update skip locked
   )
  returning e.*;
$$;

revoke execute on function public.claim_instagram_events(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_instagram_events(integer, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Row level security: service role only
-- ---------------------------------------------------------------------------

alter table public.instagram_connections enable row level security;
alter table public.instagram_connection_credentials enable row level security;
alter table public.instagram_contacts enable row level security;
alter table public.instagram_automations enable row level security;
alter table public.instagram_events enable row level security;
alter table public.instagram_automation_runs enable row level security;
alter table public.instagram_automation_run_steps enable row level security;
alter table public.instagram_private_replies enable row level security;
alter table public.instagram_data_deletion_requests enable row level security;

grant all on table public.instagram_connections to service_role;
grant all on table public.instagram_connection_credentials to service_role;
grant all on table public.instagram_contacts to service_role;
grant all on table public.instagram_automations to service_role;
grant all on table public.instagram_events to service_role;
grant all on table public.instagram_automation_runs to service_role;
grant all on table public.instagram_automation_run_steps to service_role;
grant all on table public.instagram_private_replies to service_role;
grant all on table public.instagram_data_deletion_requests to service_role;
