create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $$;

-- Support system rules: customers see their own workspace's tickets and never internal notes; staff actions are atomic and audited.
do $$
declare
  a constant uuid := '10000000-0000-0000-0000-00000000000a';
  b constant uuid := '10000000-0000-0000-0000-00000000000b';
  ta uuid; tb uuid; r text;
begin
  insert into public.support_tickets (workspace_id, created_by, created_by_email, subject, description, category)
  values (a, '00000000-0000-0000-0000-0000000000a2', 'member-a@test', 'Cannot connect', 'QR never appears', 'whatsapp') returning id into ta;
  insert into public.support_tickets (workspace_id, subject, description) values (b, 'Other workspace', 'private') returning id into tb;

  if (select ref from public.support_tickets where id = ta) !~ '^TK-[0-9]+$' then raise exception 'FAIL ticket has no spoken reference'; end if;
  if (select count(*) from public.support_ticket_status_history where ticket_id = ta and to_status = 'open' and from_status is null) <> 1 then
    raise exception 'FAIL creating a ticket left no status history'; end if;

  -- claim: atomic, one handler
  select public.claim_support_ticket(ta, 7, 'staff7@primex') into r;
  if r <> 'ok' then raise exception 'FAIL first claim returned %', r; end if;
  select public.claim_support_ticket(ta, 8, 'staff8@primex') into r;
  if r <> 'taken' then raise exception 'FAIL a second claim got %, expected taken', r; end if;
  if (select status from public.support_tickets where id = ta) <> 'in_progress' then raise exception 'FAIL claiming did not move open to in_progress'; end if;
  if public.claim_support_ticket(gen_random_uuid(), 7, 'x') <> 'not_found' then raise exception 'FAIL claim of a missing ticket'; end if;

  -- release: only the holder, unless forced (take over)
  if public.release_support_ticket(ta, 8, 'staff8@primex', false) <> 'not_yours' then raise exception 'FAIL a non-holder released the ticket'; end if;
  if public.release_support_ticket(ta, 9, 'super@primex', true) <> 'ok' then raise exception 'FAIL take-over failed'; end if;
  if (select action from public.support_ticket_assignments where ticket_id = ta order by id desc limit 1) <> 'taken_over' then raise exception 'FAIL take-over was not logged as such'; end if;
  if (select claimed_by from public.support_tickets where id = ta) is not null then raise exception 'FAIL ticket still held after take-over'; end if;
  perform public.claim_support_ticket(ta, 8, 'staff8@primex');
  if public.release_support_ticket(ta, 8, 'staff8@primex', false) <> 'ok' then raise exception 'FAIL the holder could not release'; end if;
  if (select action from public.support_ticket_assignments where ticket_id = ta order by id desc limit 1) <> 'released' then raise exception 'FAIL a normal release was logged wrongly'; end if;

  -- status: credit goes to whoever finished it; reopening clears it
  perform public.claim_support_ticket(ta, 8, 'staff8@primex');
  if public.set_support_ticket_status(ta, 'resolved', 8, 'staff8@primex') <> 'ok' then raise exception 'FAIL could not resolve'; end if;
  if (select resolved_by from public.support_tickets where id = ta) <> 8 then raise exception 'FAIL resolver not recorded'; end if;
  if (select actor_id from public.support_ticket_status_history where ticket_id = ta order by id desc limit 1) <> 8 then raise exception 'FAIL history does not say who resolved it'; end if;
  perform public.set_support_ticket_status(ta, 'open', 8, 'staff8@primex');
  if (select resolved_by from public.support_tickets where id = ta) is not null then raise exception 'FAIL reopening kept the old resolver'; end if;
  if public.set_support_ticket_status(ta, 'bogus', 8, 'x') <> 'invalid' then raise exception 'FAIL an invalid status was accepted'; end if;
  perform public.set_support_ticket_status(ta, 'closed', 9, 'super@primex');
  if (select count(*) from public.support_staff_stats(now() - interval '1 day', now() + interval '1 day') where staff_id = 9 and handled = 1 and closed = 1) <> 1 then
    raise exception 'FAIL stats do not credit the closer'; end if;

  -- conversation + attachments
  insert into public.support_ticket_messages (ticket_id, workspace_id, author_kind, author_user, author_label, body)
  values (ta, a, 'customer', '00000000-0000-0000-0000-0000000000a2', 'member-a', 'hello');
  insert into public.support_ticket_messages (ticket_id, workspace_id, author_kind, author_staff, author_label, body, is_internal)
  values (ta, a, 'staff', 8, 'staff8@primex', 'looks like their phone is offline', true),
         (ta, a, 'staff', 8, 'staff8@primex', 'please restart WhatsApp', false);
  insert into public.support_ticket_messages (ticket_id, workspace_id, author_kind, author_label, body) values (tb, b, 'customer', 'b', 'secret of B');
  insert into public.support_ticket_attachments (ticket_id, workspace_id, storage_path, file_name) values (ta, a, ta::text || '/shot.png', 'shot.png');
  raise notice 'PASS support: claim is atomic, take-over and release are audited, credit goes to the finisher';
end $$;

begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
  do $$ declare n int; begin
    select count(*) into n from public.support_tickets;
    if n <> 1 then raise exception 'FAIL member sees % tickets, expected 1', n; end if;
    select count(*) into n from public.support_ticket_messages where is_internal;
    if n <> 0 then raise exception 'FAIL a customer can read internal notes'; end if;
    select count(*) into n from public.support_ticket_messages;
    if n <> 2 then raise exception 'FAIL customer sees % messages in their ticket, expected 2', n; end if;
    select count(*) into n from public.support_ticket_assignments;
    if n <> 0 then raise exception 'FAIL a customer can read the assignment history'; end if;
    select count(*) into n from public.support_ticket_status_history;
    if n <> 0 then raise exception 'FAIL a customer can read the status history'; end if;
    select count(*) into n from public.support_staff;
    if n <> 0 then raise exception 'FAIL a customer can read the staff rota'; end if;
    select count(*) into n from public.support_ticket_attachments;
    if n <> 1 then raise exception 'FAIL member sees % attachments, expected 1', n; end if;
    begin
      insert into public.support_tickets (workspace_id, subject, description) values ('10000000-0000-0000-0000-00000000000a', 'x', 'y');
      raise exception 'FAIL a customer inserted a ticket from the client';
    exception when insufficient_privilege then null; end;
    begin
      perform public.claim_support_ticket((select id from public.support_tickets limit 1), 1, 'x');
      raise exception 'FAIL a customer could call claim_support_ticket';
    exception when insufficient_privilege then null; end;
    raise notice 'PASS support RLS: a customer sees only their workspace tickets and replies, no internal notes or staff data, and cannot write';
  end $$;
rollback;

begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  do $$ declare n int; begin
    select count(*) into n from public.support_tickets where subject = 'Cannot connect';
    if n <> 0 then raise exception 'FAIL workspace B can read the ticket of A'; end if;
    select count(*) into n from public.support_ticket_attachments;
    if n <> 0 then raise exception 'FAIL workspace B can read the attachments of A'; end if;
    raise notice 'PASS support RLS: another workspace sees nothing of it';
  end $$;
rollback;

-- the attachment bucket: members read only their own ticket's files
do $$
declare ta uuid := (select id from public.support_tickets where subject = 'Cannot connect');
begin
  insert into storage.objects (bucket_id, name) values ('support-attachments', ta::text || '/shot.png'), ('support-attachments', gen_random_uuid()::text || '/other.png');
end $$;
begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
  do $$ declare n int; begin
    select count(*) into n from storage.objects where bucket_id = 'support-attachments';
    if n <> 1 then raise exception 'FAIL member reads % support files, expected only the 1 of their ticket', n; end if;
    raise notice 'PASS support files: readable only by members of the ticket workspace';
  end $$;
rollback;

-- retention: resolved or closed tickets older than the window go, with their files reported; a dry run deletes nothing
do $$
declare ta uuid := (select id from public.support_tickets where subject = 'Cannot connect'); r record;
begin
  update public.support_tickets set resolved_at = now() - interval '8 months' where id = ta;
  select * into r from public.prune_support_tickets(6, true);
  if r.deleted_tickets <> 1 or array_length(r.storage_paths, 1) <> 1 then raise exception 'FAIL dry-run did not report the old ticket and its file'; end if;
  if not exists (select 1 from public.support_tickets where id = ta) then raise exception 'FAIL a dry run deleted the ticket'; end if;
  select * into r from public.prune_support_tickets(6, false);
  if exists (select 1 from public.support_tickets where id = ta) then raise exception 'FAIL prune left the old ticket'; end if;
  if exists (select 1 from public.support_ticket_messages where ticket_id = ta) then raise exception 'FAIL prune left its messages'; end if;
  raise notice 'PASS support retention: old closed tickets and their threads are pruned, files reported, dry run is safe';
end $$;
