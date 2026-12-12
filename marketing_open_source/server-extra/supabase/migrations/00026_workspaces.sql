-- Workspaces: the unit of ownership for the hosted (B2C) cloud. Modelled on Ochra Flow's workspaces /
-- workspace_members / is_workspace_member(). One workspace = one WhatsApp number (enforced later, in the
-- whatsapp_connections migration).
--
-- What this migration does
--   1. workspaces, workspace_members, workspace_role, is_workspace_member().
--   2. Backfills the one existing company as workspace #1 (reusing company_settings.id, so
--      users_profile.company_id already points at it) and turns every users_profile row into a member.
--   3. Adds workspace_id (not null, FK, indexed) to every business table.
--   4. Widens global UNIQUE keys to be per workspace, and makes the "single row" settings tables
--      one-row-per-workspace (the old triggers DELETED every other row, which would wipe other workspaces).
--   5. Replaces all row-level-security policies. The old ones were `USING (true)` for any signed-in user and,
--      on many tables, for the public `anon` key. Now: members of a workspace see and change only that
--      workspace's rows; anon sees nothing.
--   6. Views and RPCs stop bypassing RLS.
--
-- TRANSITIONAL: workspace_id defaults to default_workspace_id() so the current single-install code, which does
-- not pass a workspace yet, keeps working. The worker/web migration (step 3 of the plan) removes these defaults;
-- tests/workspace_isolation.test.sql then asserts none are left.
--
-- Anything that used the anon key for writes (public unsubscribe links, webhook ingest) must go through the
-- service role or a SECURITY DEFINER RPC before this is applied to the live database. See docs/design.

-- ---------------------------------------------------------------------------
-- Core
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.workspace_role as enum ('owner', 'admin', 'member');
exception when duplicate_object then null; end $$;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.workspace_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists workspace_members_user_id_idx on public.workspace_members (user_id);

-- security definer so policies can call it without recursing into workspace_members' own policies
create or replace function public.is_workspace_member(ws uuid, min_role public.workspace_role default 'member')
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
      and case min_role
            when 'owner' then m.role = 'owner'
            when 'admin' then m.role in ('owner', 'admin')
            else true
          end
  );
$$;

revoke all on function public.is_workspace_member(uuid, public.workspace_role) from public, anon;
grant execute on function public.is_workspace_member(uuid, public.workspace_role) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Backfill: the existing company becomes workspace #1
-- ---------------------------------------------------------------------------
insert into public.workspaces (id, name)
select id, coalesce(nullif(trim(name), ''), 'Default workspace') from public.company_settings
on conflict (id) do nothing;

insert into public.workspaces (name)
select 'Default workspace' where not exists (select 1 from public.workspaces);

-- TRANSITIONAL (see header): the oldest workspace.
create or replace function public.default_workspace_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select id from public.workspaces order by created_at, id limit 1 $$;

revoke all on function public.default_workspace_id() from public, anon;
grant execute on function public.default_workspace_id() to authenticated, service_role;

insert into public.workspace_members (workspace_id, user_id, role)
select coalesce(up.company_id, public.default_workspace_id()), up.id,
       case up.role when 'super_admin' then 'owner'::public.workspace_role
                    when 'admin' then 'admin'::public.workspace_role
                    else 'member'::public.workspace_role end
from public.users_profile up
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- workspace_id on every business table
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public'
      and tablename <> all (array['users_profile', 'project_logs', 'workspaces', 'workspace_members'])
    order by tablename
  loop
    -- Added with its default in one statement, not added then UPDATEd: an UPDATE would fire each table's
    -- updated_at trigger, and audiences' trigger writes NEW.updated_at on a table that has no such column.
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'workspace_id') then
      execute format('alter table public.%I add column workspace_id uuid not null default public.default_workspace_id()', t);
    end if;
    if not exists (select 1 from pg_constraint where conname = t || '_workspace_fk') then
      execute format('alter table public.%I add constraint %I foreign key (workspace_id) references public.workspaces (id) on delete cascade', t, t || '_workspace_fk');
    end if;
    execute format('create index if not exists %I on public.%I (workspace_id)', t || '_workspace_idx', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Uniqueness becomes per workspace
-- ---------------------------------------------------------------------------
do $$
declare
  c record;
begin
  for c in
    select cl.relname as tbl, con.conname,
           (select string_agg(quote_ident(a.attname), ', ' order by k.ord)
              from unnest(con.conkey) with ordinality as k(attnum, ord)
              join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as cols
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    where con.contype = 'u' and con.connamespace = 'public'::regnamespace
      and exists (select 1 from pg_attribute w where w.attrelid = con.conrelid and w.attname = 'workspace_id')
      and not exists (select 1 from unnest(con.conkey) k(n) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n where a.attname = 'workspace_id')
  loop
    execute format('alter table public.%I drop constraint %I', c.tbl, c.conname);
    execute format('alter table public.%I add constraint %I unique (workspace_id, %s)', c.tbl, c.conname, c.cols);
  end loop;
end $$;

-- Natural-key primary keys. `automations` is keyed by its card name and `automation_state` by (card, state key),
-- so two workspaces would collide on the very same key; both become per-workspace, and the foreign keys that
-- pointed at automations(key) follow.
alter table public.automation_state drop constraint automation_state_automation_key_fkey;
alter table public.automation_submissions drop constraint automation_submissions_automation_key_fkey;
alter table public.automations drop constraint automations_pkey;
alter table public.automations add constraint automations_pkey primary key (workspace_id, key);
alter table public.automation_state drop constraint automation_state_pkey;
alter table public.automation_state add constraint automation_state_pkey primary key (workspace_id, automation_key, state_key);
alter table public.automation_state add constraint automation_state_automation_fkey
  foreign key (workspace_id, automation_key) references public.automations (workspace_id, key) on delete cascade;
alter table public.automation_submissions add constraint automation_submissions_automation_fkey
  foreign key (workspace_id, automation_key) references public.automations (workspace_id, key) on delete cascade;

drop index if exists public.idx_automation_submissions_ref;
create unique index idx_automation_submissions_ref on public.automation_submissions (workspace_id, automation_key, ref);
drop index if exists public.idx_wa_feedback_requests_source;
create unique index idx_wa_feedback_requests_source on public.wa_feedback_requests (workspace_id, source_type, source_id);

-- One settings row per workspace. The old single-row triggers deleted every other row on insert, which
-- would erase another workspace's settings the moment a second workspace saved its own.
drop trigger if exists enforce_single_system_settings on public.system_settings;
drop trigger if exists enforce_single_whatsapp_settings on public.whatsapp_settings;
drop function if exists public.ensure_single_system_settings();
drop function if exists public.ensure_single_whatsapp_settings();

do $$
declare t text;
begin
  foreach t in array array['company_settings', 'system_settings', 'whatsapp_settings', 'whatsapp_api_settings', 'sms_settings'] loop
    if not exists (select 1 from pg_constraint where conname = t || '_one_per_workspace') then
      execute format('alter table public.%I add constraint %I unique (workspace_id)', t, t || '_one_per_workspace');
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Views: group per workspace, and respect the caller's RLS
-- ---------------------------------------------------------------------------
drop view if exists public.updates_stats;
create view public.updates_stats with (security_invoker = true) as
  select count(wsl.*) as updates_count, ws.message_count, ws.time_frame_minutes,
         (count(wsl.*) > ws.message_count) as is_limit_exceeded, ws.workspace_id
  from public.whatsapp_settings ws
  left join public.whatsapp_sending_log wsl
    on wsl.workspace_id = ws.workspace_id and wsl.status = 'sent'
   and wsl.updated_at >= now() - ((ws.time_frame_minutes || ' minutes')::interval)
  group by ws.id, ws.message_count, ws.time_frame_minutes, ws.workspace_id;

drop view if exists public.inbox_updates_stats;
create view public.inbox_updates_stats with (security_invoker = true) as
  select count(wsl.*) as updates_count, ws.message_count, ws.time_frame_minutes,
         (count(wsl.*) > ws.message_count) as is_limit_exceeded, ws.workspace_id
  from public.whatsapp_api_settings ws
  left join public.whatsapp_inbox_messages wsl
    on wsl.workspace_id = ws.workspace_id and wsl.status = 'sent'
   and wsl.updated_at >= now() - ((ws.time_frame_minutes || ' minutes')::interval)
  group by ws.id, ws.message_count, ws.time_frame_minutes, ws.workspace_id;

drop view if exists public.sms_stats;
create view public.sms_stats with (security_invoker = true) as
  select count(*) filter (where sl.sent_at > now() - (s.time_frame_minutes::double precision * interval '00:01:00')) as updates_count,
         s.message_count, s.time_frame_minutes,
         (count(*) filter (where sl.sent_at > now() - (s.time_frame_minutes::double precision * interval '00:01:00')) >= s.message_count) as is_limit_exceeded,
         s.workspace_id
  from public.sms_settings s
  left join public.sms_sending_log sl on sl.workspace_id = s.workspace_id and sl.status = 'sent'
  group by s.message_count, s.time_frame_minutes, s.workspace_id;

drop view if exists public.wa_contact_last_inbound;
create view public.wa_contact_last_inbound with (security_invoker = true) as
  select to_number as chat_id, max("timestamp") as last_inbound_at, workspace_id
  from public.whatsapp_inbox_messages
  where status = 'received'
  group by to_number, workspace_id;

-- ---------------------------------------------------------------------------
-- RPCs that returned every row regardless of RLS
-- ---------------------------------------------------------------------------
alter function public.get_whatsapp_audiences() security invoker;
alter function public.get_whatsapp_campaigns() security invoker;
alter function public.get_whatsapp_contacts(uuid) security invoker;
alter function public.get_whatsapp_templates() security invoker;
revoke execute on function public.get_whatsapp_audiences() from public, anon;
revoke execute on function public.get_whatsapp_campaigns() from public, anon;
revoke execute on function public.get_whatsapp_contacts(uuid) from public, anon;
revoke execute on function public.get_whatsapp_templates() from public, anon;
grant execute on function public.get_whatsapp_audiences() to authenticated, service_role;
grant execute on function public.get_whatsapp_campaigns() to authenticated, service_role;
grant execute on function public.get_whatsapp_contacts(uuid) to authenticated, service_role;
grant execute on function public.get_whatsapp_templates() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

drop policy if exists "workspaces: members read" on public.workspaces;
create policy "workspaces: members read" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspaces: admins update" on public.workspaces;
create policy "workspaces: admins update" on public.workspaces
  for update to authenticated using (public.is_workspace_member(id, 'admin')) with check (public.is_workspace_member(id, 'admin'));

-- Teammates are visible to each other. Adding, re-roling and removing members goes through the server,
-- which applies the role rules in one place (lib/permissions.ts); there is no client write policy.
drop policy if exists "workspace_members: members read" on public.workspace_members;
create policy "workspace_members: members read" on public.workspace_members
  for select to authenticated using (public.is_workspace_member(workspace_id));

do $$
declare
  t text;
  p record;
  -- members read and write
  rw text[] := array[
    'audiences', 'campaigns', 'contacts', 'templates', 'inbox_emails', 'email_sending_log',
    'sms_audiences', 'sms_campaigns', 'sms_contacts', 'sms_sending_log', 'sms_templates',
    'whatsapp_audiences', 'whatsapp_audience_contacts', 'whatsapp_campaigns', 'whatsapp_contacts',
    'whatsapp_groups', 'whatsapp_inbox_messages', 'whatsapp_sending_log', 'whatsapp_templates'];
  -- members read, admins write
  admin_write text[] := array['company_settings', 'settings', 'system_settings', 'sms_settings', 'whatsapp_settings'];
  -- admins only (holds a secret)
  admin_only text[] := array['whatsapp_api_settings'];
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public'
      and tablename <> all (array['users_profile', 'project_logs', 'workspaces', 'workspace_members'])
  loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;

    if t = any (admin_only) then
      execute format($f$create policy "workspace admins" on public.%I for all to authenticated
                        using (public.is_workspace_member(workspace_id, 'admin'))
                        with check (public.is_workspace_member(workspace_id, 'admin'))$f$, t);
    elsif t = any (admin_write) then
      execute format($f$create policy "workspace members read" on public.%I for select to authenticated
                        using (public.is_workspace_member(workspace_id))$f$, t);
      execute format($f$create policy "workspace admins write" on public.%I for all to authenticated
                        using (public.is_workspace_member(workspace_id, 'admin'))
                        with check (public.is_workspace_member(workspace_id, 'admin'))$f$, t);
    elsif t = any (rw) then
      execute format($f$create policy "workspace members" on public.%I for all to authenticated
                        using (public.is_workspace_member(workspace_id))
                        with check (public.is_workspace_member(workspace_id))$f$, t);
    else
      -- everything else is written by the worker (service role); members may read their own workspace's rows
      execute format($f$create policy "workspace members read" on public.%I for select to authenticated
                        using (public.is_workspace_member(workspace_id))$f$, t);
    end if;
  end loop;
end $$;

-- A leads-extractor task still belongs to the person who made it, inside their workspace.
drop policy if exists "workspace members read" on public.leads_extractor_tasks;
create policy "own tasks in workspace" on public.leads_extractor_tasks for all to authenticated
  using (user_id = (select auth.uid()) and public.is_workspace_member(workspace_id))
  with check (user_id = (select auth.uid()) and public.is_workspace_member(workspace_id));
