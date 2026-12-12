-- Self-service sign-up, invites and per-workspace page access.
--
--  * platform_settings: install-wide switches that belong to no workspace. `signup_creates_workspace` is false on an
--    existing or self-hosted install (nothing changes there) and switched on for the hosted cloud.
--  * handle_new_user(): every new auth user gets a users_profile row; when sign-up is on, they also get their own
--    workspace with them as owner. A user created to JOIN a workspace (an invite) is marked and gets no workspace.
--  * workspace_invites: email + role + a hashed token, 7 days. Only the hash is stored.
--  * workspace_route_access: the owner chooses the lowest role that may open each section of the product.

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings enable row level security;
-- no policies: only the service role reads or writes install-wide switches

insert into public.platform_settings (key, value) values ('signup_creates_workspace', 'false'::jsonb)
on conflict (key) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ws uuid;
  display text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1));
begin
  -- users_profile still carries a (legacy, unused) role; the real role lives in workspace_members
  insert into public.users_profile (id, full_name, role)
  values (new.id, display, 'staff')
  on conflict (id) do nothing;

  if coalesce((select value from public.platform_settings where key = 'signup_creates_workspace'), 'false'::jsonb) = 'true'::jsonb
     and new.raw_user_meta_data ->> 'invited_workspace_id' is null then
    insert into public.workspaces (name, created_by) values (display || '''s workspace', new.id) returning id into ws;
    insert into public.workspace_members (workspace_id, user_id, role) values (ws, new.id, 'owner');
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Invites
-- ---------------------------------------------------------------------------
create table if not exists public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  role public.workspace_role not null default 'member' check (role <> 'owner'),
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null
);
create index if not exists workspace_invites_pending_idx on public.workspace_invites (workspace_id) where accepted_at is null;
create index if not exists workspace_invites_workspace_idx on public.workspace_invites (workspace_id);
-- one open invite per person per workspace
create unique index if not exists workspace_invites_open_email_idx
  on public.workspace_invites (workspace_id, lower(email)) where accepted_at is null;

alter table public.workspace_invites enable row level security;
create policy "workspace_invites: admins read" on public.workspace_invites
  for select to authenticated using (public.is_workspace_member(workspace_id, 'admin'));

-- ---------------------------------------------------------------------------
-- Page access: lowest role that may open each section
-- ---------------------------------------------------------------------------
create table if not exists public.workspace_route_access (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  section text not null,
  min_role public.workspace_role not null,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, section)
);
create index if not exists workspace_route_access_workspace_idx on public.workspace_route_access (workspace_id);

alter table public.workspace_route_access enable row level security;
create policy "workspace_route_access: members read" on public.workspace_route_access
  for select to authenticated using (public.is_workspace_member(workspace_id));
-- writes go through the server, which only lets the owner change them
