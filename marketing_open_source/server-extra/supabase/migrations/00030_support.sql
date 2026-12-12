-- Support: one thread a customer (a workspace member) and PrimeX staff both work in. Ported from Ochra Flow's support
-- system (supabase/migrations/20261002220000_support_tickets.sql and the migrations after it), adapted to this app:
--
--  * tickets belong to a WORKSPACE; every member of it sees its tickets, never another workspace's;
--  * staff are not auth users here. They sign in to the admin panel, which has its own database, so a staff member is
--    an integer (admin_users.id there) plus a label (their email) copied onto each row, never a foreign key;
--  * everything that changes a ticket is also an event in its own right (who claimed it, who let go, who moved it
--    from open to resolved), because the questions worth asking later are about history, not current state;
--  * customers read through RLS; every write goes through the server (service role), which applies the rules.

create sequence if not exists public.support_ticket_ref_seq start 1024;

-- ---------------------------------------------------------------------------
-- The ticket
-- ---------------------------------------------------------------------------
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  -- a reference somebody can say out loud; the uuid is the key
  ref text not null unique default 'TK-' || nextval('public.support_ticket_ref_seq'),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  -- copied at creation so a ticket can still be answered after an account is gone
  created_by_email text,

  subject text not null check (length(trim(subject)) > 0),
  description text not null check (length(trim(description)) > 0),
  category text,
  category_source text check (category_source in ('model', 'staff')),

  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),

  -- the one active handler; null means claimable
  claimed_by integer,
  claimed_by_label text,
  claimed_at timestamptz,

  -- who actually finished it. This, not the claim, is what counts as having handled a ticket: claiming and
  -- letting go again is not work done
  resolved_by integer,
  resolved_by_label text,
  resolved_at timestamptz,
  closed_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);

create index if not exists support_tickets_queue_idx on public.support_tickets (status, last_activity_at desc);
create index if not exists support_tickets_workspace_idx on public.support_tickets (workspace_id, created_at desc);
create index if not exists support_tickets_claimed_idx on public.support_tickets (claimed_by) where claimed_by is not null;
create index if not exists support_tickets_unclaimed_idx on public.support_tickets (created_at)
  where claimed_by is null and status in ('open', 'in_progress');
create index if not exists support_tickets_category_idx on public.support_tickets (category);

drop trigger if exists support_tickets_updated_at on public.support_tickets;
create trigger support_tickets_updated_at before update on public.support_tickets
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- The conversation
-- ---------------------------------------------------------------------------
create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- which side said it, stored: staff leave, and a staff reply must never become a customer's words later
  author_kind text not null check (author_kind in ('customer', 'staff')),
  author_user uuid references auth.users (id) on delete set null,
  author_staff integer,
  author_label text,
  body text not null check (length(trim(body)) > 0),
  -- a note the customer never sees. Same thread on purpose: a second table for private notes is how the order of a
  -- conversation gets lost
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_messages_thread_idx on public.support_ticket_messages (ticket_id, created_at);
create index if not exists support_ticket_messages_workspace_idx on public.support_ticket_messages (workspace_id);

-- ---------------------------------------------------------------------------
-- Attachments: the file lives in Storage, this row is the record of it
-- ---------------------------------------------------------------------------
create table if not exists public.support_ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  message_id uuid references public.support_ticket_messages (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_attachments_ticket_idx on public.support_ticket_attachments (ticket_id, created_at);
create index if not exists support_ticket_attachments_workspace_idx on public.support_ticket_attachments (workspace_id);

-- ---------------------------------------------------------------------------
-- Who held it, and when; every status change. Kept, never overwritten.
-- ---------------------------------------------------------------------------
create table if not exists public.support_ticket_assignments (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  staff_id integer,
  staff_label text,
  action text not null check (action in ('claimed', 'released', 'reassigned', 'taken_over', 'recategorised')),
  -- who did it: the same as staff_id for a claim; a super admin's id when one takes a ticket off somebody
  actor_id integer,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_assignments_ticket_idx on public.support_ticket_assignments (ticket_id, created_at);
create index if not exists support_ticket_assignments_staff_idx on public.support_ticket_assignments (staff_id, created_at desc);
create index if not exists support_ticket_assignments_workspace_idx on public.support_ticket_assignments (workspace_id);

create table if not exists public.support_ticket_status_history (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_id integer,
  actor_label text,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_status_history_ticket_idx on public.support_ticket_status_history (ticket_id, created_at);
create index if not exists support_ticket_status_history_workspace_idx on public.support_ticket_status_history (workspace_id);

-- written by a trigger rather than by whoever updates the row, so a change made from anywhere leaves the same trail
create or replace function public.log_support_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.support_ticket_status_history (ticket_id, workspace_id, from_status, to_status)
    values (new.id, new.workspace_id, null, new.status);
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.support_ticket_status_history (ticket_id, workspace_id, from_status, to_status, actor_id, actor_label)
    values (new.id, new.workspace_id, old.status, new.status,
            coalesce(new.resolved_by, new.claimed_by),
            coalesce(new.resolved_by_label, new.claimed_by_label));
  end if;
  return new;
end;
$$;
drop trigger if exists support_tickets_log_status on public.support_tickets;
create trigger support_tickets_log_status after insert or update of status on public.support_tickets
  for each row execute function public.log_support_status_change();

-- ---------------------------------------------------------------------------
-- Staff side: the rota and who gets the email. Platform-level, not per workspace.
-- ---------------------------------------------------------------------------
-- A staff account is an admin_users row in the admin panel's own database; this keeps what the QUEUE needs to know
-- about it (which kind of problem it handles, and whether it is senior in it).
create table if not exists public.support_staff (
  staff_id integer primary key,
  email text not null,
  category text check (category in ('billing', 'whatsapp', 'email', 'automations', 'account', 'bug', 'other')),
  position text not null default 'staff' check (position in ('senior', 'staff')),
  updated_at timestamptz not null default now()
);
alter table public.support_staff enable row level security;

create table if not exists public.support_email_recipients (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  label text,
  notify_new_tickets boolean not null default true,
  notify_replies boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists support_email_recipients_email_idx on public.support_email_recipients (lower(email));
alter table public.support_email_recipients enable row level security;

-- ---------------------------------------------------------------------------
-- Row-level security: customers read their own workspace's tickets. Nothing else is open to a signed-in user.
-- ---------------------------------------------------------------------------
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
alter table public.support_ticket_attachments enable row level security;
alter table public.support_ticket_assignments enable row level security;
alter table public.support_ticket_status_history enable row level security;

create policy "workspace members read tickets" on public.support_tickets
  for select to authenticated using (public.is_workspace_member(workspace_id));
-- internal notes are filtered out here, not just in the app: a customer must not be able to read them
create policy "workspace members read replies" on public.support_ticket_messages
  for select to authenticated using (public.is_workspace_member(workspace_id) and not is_internal);
create policy "workspace members read attachments" on public.support_ticket_attachments
  for select to authenticated using (public.is_workspace_member(workspace_id));
-- assignments, status history, the rota and the recipients are staff-only: RLS on, no policy

-- ---------------------------------------------------------------------------
-- Rules enforced where they cannot be skipped (callable by the service role only)
-- ---------------------------------------------------------------------------
-- One handler, atomically: the update only matches while nobody holds it, so two simultaneous claims cannot both win.
create or replace function public.claim_support_ticket(p_ticket uuid, p_actor integer, p_label text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare ws uuid; n integer;
begin
  update public.support_tickets
     set claimed_by = p_actor, claimed_by_label = p_label, claimed_at = now(),
         status = case when status = 'open' then 'in_progress' else status end,
         last_activity_at = now()
   where id = p_ticket and claimed_by is null and status in ('open', 'in_progress')
  returning workspace_id into ws;
  get diagnostics n = row_count;
  if n = 0 then
    return case when exists (select 1 from public.support_tickets where id = p_ticket) then 'taken' else 'not_found' end;
  end if;
  insert into public.support_ticket_assignments (ticket_id, workspace_id, staff_id, staff_label, action, actor_id)
  values (p_ticket, ws, p_actor, p_label, 'claimed', p_actor);
  return 'ok';
end;
$$;

-- Only the holder lets go; a super admin may take it off them (force), which is logged as such.
create or replace function public.release_support_ticket(p_ticket uuid, p_actor integer, p_label text, p_force boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare t public.support_tickets%rowtype;
begin
  select * into t from public.support_tickets where id = p_ticket for update;
  if not found then return 'not_found'; end if;
  if t.claimed_by is null or (t.claimed_by is distinct from p_actor and not p_force) then return 'not_yours'; end if;

  update public.support_tickets
     set claimed_by = null, claimed_by_label = null, claimed_at = null, last_activity_at = now()
   where id = p_ticket;
  insert into public.support_ticket_assignments (ticket_id, workspace_id, staff_id, staff_label, action, actor_id, note)
  values (p_ticket, t.workspace_id, t.claimed_by, t.claimed_by_label,
          case when t.claimed_by is distinct from p_actor then 'taken_over' else 'released' end, p_actor,
          case when t.claimed_by is distinct from p_actor then 'Taken over by ' || coalesce(p_label, p_actor::text) end);
  return 'ok';
end;
$$;

-- Resolving or closing credits whoever did it; moving it back to open or in progress clears that, so the last person
-- to finish the ticket gets the credit.
create or replace function public.set_support_ticket_status(p_ticket uuid, p_status text, p_actor integer, p_label text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare done boolean := p_status in ('resolved', 'closed');
begin
  if p_status not in ('open', 'in_progress', 'resolved', 'closed') then return 'invalid'; end if;
  update public.support_tickets
     set status = p_status,
         resolved_by = case when done then coalesce(resolved_by, p_actor) else null end,
         resolved_by_label = case when done then coalesce(resolved_by_label, p_label) else null end,
         resolved_at = case when done then coalesce(resolved_at, now()) else null end,
         closed_at = case when p_status = 'closed' then coalesce(closed_at, now()) else null end,
         last_activity_at = now()
   where id = p_ticket;
  if not found then return 'not_found'; end if;
  -- the trigger wrote the history row without knowing who asked for the change
  update public.support_ticket_status_history set actor_id = p_actor, actor_label = p_label
   where id = (select max(id) from public.support_ticket_status_history where ticket_id = p_ticket);
  return 'ok';
end;
$$;

-- Per person: what they finished, not what they picked up.
create or replace function public.support_staff_stats(p_from timestamptz, p_to timestamptz)
returns table (staff_id integer, staff_label text, handled bigint, resolved bigint, closed bigint,
               currently_held bigint, claims bigint, releases bigint, avg_resolution_seconds double precision)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select claimed_by as id, max(claimed_by_label) as label from public.support_tickets where claimed_by is not null group by 1
    union select resolved_by, max(resolved_by_label) from public.support_tickets where resolved_by is not null group by 1
    union select staff_id, max(staff_label) from public.support_ticket_assignments where staff_id is not null group by 1
  ), p as (select id, max(label) as label from people group by id)
  select p.id, p.label,
    (select count(*) from public.support_tickets t where t.resolved_by = p.id and t.resolved_at between p_from and p_to),
    (select count(*) from public.support_tickets t where t.resolved_by = p.id and t.status = 'resolved' and t.resolved_at between p_from and p_to),
    (select count(*) from public.support_tickets t where t.resolved_by = p.id and t.status = 'closed' and t.resolved_at between p_from and p_to),
    (select count(*) from public.support_tickets t where t.claimed_by = p.id and t.status in ('open', 'in_progress')),
    (select count(*) from public.support_ticket_assignments a where a.staff_id = p.id and a.action = 'claimed' and a.created_at between p_from and p_to),
    (select count(*) from public.support_ticket_assignments a where a.staff_id = p.id and a.action in ('released', 'taken_over') and a.created_at between p_from and p_to),
    (select avg(extract(epoch from (t.resolved_at - t.created_at))) from public.support_tickets t where t.resolved_by = p.id and t.resolved_at between p_from and p_to)
  from p order by 3 desc nulls last;
$$;

-- Old resolved or closed tickets go; the caller deletes the returned files from the bucket.
create or replace function public.prune_support_tickets(p_months integer default 6, p_dry_run boolean default false)
returns table (deleted_tickets bigint, storage_paths text[])
language plpgsql
security definer
set search_path = ''
as $$
declare cutoff timestamptz := now() - make_interval(months => p_months); ids uuid[]; paths text[];
begin
  select array_agg(id) into ids from public.support_tickets where status in ('resolved', 'closed') and coalesce(resolved_at, updated_at) < cutoff;
  select coalesce(array_agg(storage_path), '{}') into paths from public.support_ticket_attachments where ticket_id = any (coalesce(ids, '{}'));
  if not p_dry_run and ids is not null then delete from public.support_tickets where id = any (ids); end if;
  return query select coalesce(array_length(ids, 1), 0)::bigint, paths;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'claim_support_ticket(uuid, integer, text)', 'release_support_ticket(uuid, integer, text, boolean)',
    'set_support_ticket_status(uuid, text, integer, text)', 'support_staff_stats(timestamptz, timestamptz)',
    'prune_support_tickets(integer, boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Attachment bucket: private, 10 MB; members read their own workspace's files through signed URLs
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-attachments', 'support-attachments', false, 10485760, array[
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/heic', 'application/pdf', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

-- path is <ticket id>/<file>; the first segment names the ticket, which names the workspace
drop policy if exists "support attachments: members read" on storage.objects;
create policy "support attachments: members read" on storage.objects
  for select to authenticated using (
    bucket_id = 'support-attachments'
    and exists (
      select 1 from public.support_tickets t
      where t.id::text = (storage.foldername(name))[1] and public.is_workspace_member(t.workspace_id)
    )
  );
