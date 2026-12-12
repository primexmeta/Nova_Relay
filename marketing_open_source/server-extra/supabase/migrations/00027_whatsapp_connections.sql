-- One workspace = one WhatsApp number.
--
-- workspace_id is the primary key, so a workspace can have at most one connection. phone_number is unique, so a
-- number can belong to at most one workspace: connecting the same number from a second workspace is refused by the
-- database, not by hope. The worker keeps one live WhatsApp Web session per row (see config/src/whatsapp.ts).
--
-- auth_client_id names the saved login on the worker's disk (.wwebjs_auth/session-<id>). The existing install's login
-- is called 'wa-automation-bot', so workspace #1 keeps it and nobody has to scan the QR code again.

create table if not exists public.whatsapp_connections (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  auth_client_id text not null unique,
  -- the number that is logged in (E.164 with a leading +), null until the first successful login
  phone_number text unique,
  status text not null default 'off'
    check (status in ('off', 'initializing', 'qr', 'authenticated', 'ready', 'error', 'capacity')),
  status_detail text,
  -- true = start this session when the worker boots
  desired boolean not null default true,
  last_ready_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists whatsapp_connections_updated_at on public.whatsapp_connections;
create trigger whatsapp_connections_updated_at before update on public.whatsapp_connections
  for each row execute function public.update_updated_at_column();

alter table public.whatsapp_connections enable row level security;
-- Members can see whether their number is connected; only the worker (service role) changes it.
create policy "workspace members read" on public.whatsapp_connections
  for select to authenticated using (public.is_workspace_member(workspace_id));

-- The install that exists today: its login keeps the old name; the connection starts on boot.
insert into public.whatsapp_connections (workspace_id, auth_client_id)
select w.id, 'wa-automation-bot'
from public.workspaces w
order by w.created_at, w.id
limit 1
on conflict do nothing;
