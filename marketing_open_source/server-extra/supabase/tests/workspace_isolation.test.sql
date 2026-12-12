-- Workspace isolation tests. Run by tests/run-local.sh against a live-shaped throwaway database.
-- Any failure raises and stops the run.

-- ===========================================================================
-- 1. Structural: holds for EVERY business table, including ones added later
-- ===========================================================================
do $$
declare
  excluded text[] := array['users_profile', 'project_logs', 'workspaces', 'workspace_members', 'platform_settings', 'support_staff', 'support_email_recipients'];
  r record;
  bad int;
begin
  -- workspace_id present, not null, FK'd, RLS on
  for r in select tablename from pg_tables where schemaname = 'public' and tablename <> all (excluded) loop
    if not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = r.tablename and column_name = 'workspace_id' and is_nullable = 'NO') then
      raise exception 'FAIL % has no NOT NULL workspace_id', r.tablename;
    end if;
    if not exists (select 1 from pg_constraint where conrelid = ('public.' || quote_ident(r.tablename))::regclass and contype = 'f'
                   and conkey = array[(select attnum from pg_attribute where attrelid = ('public.' || quote_ident(r.tablename))::regclass and attname = 'workspace_id')]) then
      raise exception 'FAIL % workspace_id has no foreign key', r.tablename;
    end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || quote_ident(r.tablename))::regclass) then
      raise exception 'FAIL % has RLS disabled', r.tablename;
    end if;
  end loop;
  raise notice 'PASS every business table: workspace_id not null + FK + RLS enabled';

  -- nothing the public key can touch
  select count(*) into bad from pg_policies
   where schemaname = 'public' and (roles::text like '%anon%' or roles::text like '%public%');
  if bad > 0 then raise exception 'FAIL % policies still grant anon/public access', bad; end if;
  raise notice 'PASS no policy grants anon or public';

  -- every client-facing policy is gated on workspace membership
  select count(*) into bad from pg_policies
   where schemaname = 'public' and tablename <> all (excluded)
     and roles::text like '%authenticated%'
     and coalesce(qual, '') not like '%is_workspace_member%'
     and coalesce(with_check, '') not like '%is_workspace_member%';
  if bad > 0 then raise exception 'FAIL % authenticated policies are not membership-gated', bad; end if;
  raise notice 'PASS every authenticated policy checks workspace membership';

  -- no global unique key left on a scoped table
  -- whatsapp_connections is the exception on purpose: a phone number may belong to only ONE workspace, across all of them
  select count(*) into bad from pg_constraint con
   where con.contype = 'u' and con.connamespace = 'public'::regnamespace
     and con.conrelid not in ('public.whatsapp_connections'::regclass, 'public.workspace_invites'::regclass, 'public.support_tickets'::regclass)  -- a token or ticket reference must be unique across workspaces too
     and exists (select 1 from pg_attribute w where w.attrelid = con.conrelid and w.attname = 'workspace_id')
     and not exists (select 1 from unnest(con.conkey) k(n) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n where a.attname = 'workspace_id');
  if bad > 0 then raise exception 'FAIL % unique constraints are still global', bad; end if;
  raise notice 'PASS every unique key is per workspace';

  -- views must respect the caller's RLS
  select count(*) into bad from pg_class c
   where c.relkind = 'v' and c.relnamespace = 'public'::regnamespace
     and coalesce((select option_value from pg_options_to_table(c.reloptions) where option_name = 'security_invoker'), 'false') <> 'true';
  if bad > 0 then raise exception 'FAIL % views bypass RLS', bad; end if;
  raise notice 'PASS every view is security_invoker';

  -- RPCs must not run as the owner for the public
  select count(*) into bad from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname like 'get_whatsapp%' and p.prosecdef;
  if bad > 0 then raise exception 'FAIL % get_whatsapp_* functions are SECURITY DEFINER', bad; end if;
  raise notice 'PASS get_whatsapp_* run as the caller';

  -- the single-row triggers that deleted other rows are gone
  select count(*) into bad from pg_trigger where tgname in ('enforce_single_system_settings', 'enforce_single_whatsapp_settings');
  if bad > 0 then raise exception 'FAIL single-row delete triggers still exist'; end if;
  raise notice 'PASS no trigger deletes another workspace''s settings';

  -- informational: defaults to remove in step 3 (worker/web scoping)
  select count(*) into bad from information_schema.columns
   where table_schema = 'public' and column_name = 'workspace_id' and column_default is not null;
  if bad > 0 then raise exception 'FAIL % tables still default workspace_id; an unscoped insert would land in the oldest workspace', bad; end if;
  raise notice 'PASS no table defaults workspace_id (an insert without a workspace fails)';
end $$;

-- ===========================================================================
-- 2. Behaviour: two workspaces, three people
-- ===========================================================================
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test'),
  ('00000000-0000-0000-0000-0000000000a2', 'member-a@test'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test');
insert into public.workspaces (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'A'),
  ('10000000-0000-0000-0000-00000000000b', 'B');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', 'member'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'owner');

-- rows as the server (service role) would write them
insert into public.contacts (workspace_id, email) values
  ('10000000-0000-0000-0000-00000000000a', 'shared@x.test'),
  ('10000000-0000-0000-0000-00000000000b', 'shared@x.test');   -- same email in two workspaces must be allowed
insert into public.whatsapp_api_settings (workspace_id, phone_secret, phone_number) values
  ('10000000-0000-0000-0000-00000000000a', 'secret-a', '+1000'),
  ('10000000-0000-0000-0000-00000000000b', 'secret-b', '+2000');
insert into public.system_settings (workspace_id, company_name) values
  ('10000000-0000-0000-0000-00000000000a', 'Co A'),
  ('10000000-0000-0000-0000-00000000000b', 'Co B');
insert into public.audiences (workspace_id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'aud-a'),
  ('10000000-0000-0000-0000-00000000000b', 'aud-b');

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $$;

-- owner A
begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
  do $$ declare n int; begin
    select count(*) into n from public.contacts;
    if n <> 1 then raise exception 'FAIL owner A sees % contacts, expected 1', n; end if;
    select count(*) into n from public.contacts where workspace_id = '10000000-0000-0000-0000-00000000000b';
    if n <> 0 then raise exception 'FAIL owner A can read workspace B contacts'; end if;
    select count(*) into n from public.whatsapp_api_settings;
    if n <> 1 then raise exception 'FAIL owner A sees % api-settings rows, expected 1', n; end if;
    raise notice 'PASS owner A reads only workspace A';
  end $$;
  do $$ begin
    begin
      insert into public.contacts (workspace_id, email) values ('10000000-0000-0000-0000-00000000000b', 'intruder@x.test');
      raise exception 'FAIL owner A inserted into workspace B';
    exception when insufficient_privilege then null; when others then
      if sqlerrm like 'FAIL%' then raise; end if;
    end;
    raise notice 'PASS owner A cannot insert into workspace B';
  end $$;
  do $$ declare n int; begin
    update public.contacts set email = 'hijack@x.test' where workspace_id = '10000000-0000-0000-0000-00000000000b';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL owner A updated % rows in workspace B', n; end if;
    delete from public.audiences where workspace_id = '10000000-0000-0000-0000-00000000000b';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL owner A deleted % audiences in workspace B', n; end if;
    raise notice 'PASS owner A cannot update or delete workspace B rows';
  end $$;
rollback;

-- plain member A: reads settings, cannot read the secret table, cannot change settings
begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
  do $$ declare n int; begin
    select count(*) into n from public.audiences;
    if n <> 1 then raise exception 'FAIL member A sees % audiences, expected 1', n; end if;
    select count(*) into n from public.whatsapp_api_settings;
    if n <> 0 then raise exception 'FAIL a plain member can read whatsapp_api_settings (holds a secret)'; end if;
    select count(*) into n from public.system_settings;
    if n <> 1 then raise exception 'FAIL member cannot read own system_settings'; end if;
    update public.system_settings set company_name = 'renamed';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL a plain member changed system_settings'; end if;
    raise notice 'PASS member: reads workspace data, no secrets, no settings writes';
  end $$;
rollback;

-- owner B sees only B; can read own secret (admin)
begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  do $$ declare n int; s text; begin
    select count(*) into n from public.contacts;
    if n <> 1 then raise exception 'FAIL owner B sees % contacts', n; end if;
    select phone_number into s from public.whatsapp_api_settings;
    if s <> '+2000' then raise exception 'FAIL owner B read %, expected +2000', s; end if;
    -- the secret itself is never selectable from a browser, even by the owner: an admin reads it through the server
    begin perform phone_secret from public.whatsapp_api_settings; raise exception 'FAIL the API secret is selectable from a browser';
    exception when insufficient_privilege then null; end;
    raise notice 'PASS owner B isolated; an admin reads settings but the secret only through the server';
  end $$;
rollback;

-- a signed-in user with no workspace, and the public anon key
begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000ff');
  do $$ declare n int; begin
    select count(*) into n from public.contacts;
    if n <> 0 then raise exception 'FAIL workspace-less user sees % contacts', n; end if;
    raise notice 'PASS user with no workspace sees nothing';
  end $$;
rollback;

begin;
  set local role anon;
  do $$ declare n int; t text; begin
    for t in select tablename from pg_tables where schemaname = 'public' loop
      begin
        execute format('select count(*) from public.%I', t) into n;
        if n <> 0 then raise exception 'FAIL anon reads % rows from %', n, t; end if;
      exception when insufficient_privilege then null;
      end;
    end loop;
    raise notice 'PASS anon key reads nothing from any table';
  end $$;
rollback;

-- views follow the caller's RLS
begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
  do $$ declare n int; begin
    select count(*) into n from public.updates_stats where workspace_id <> '10000000-0000-0000-0000-00000000000a';
    if n <> 0 then raise exception 'FAIL updates_stats leaks other workspaces'; end if;
    raise notice 'PASS views scoped to the caller';
  end $$;
rollback;

-- two settings rows per workspace are refused; one per workspace is fine
do $$ begin
  begin
    insert into public.system_settings (workspace_id, company_name) values ('10000000-0000-0000-0000-00000000000a', 'dup');
    raise exception 'FAIL a second system_settings row was accepted for one workspace';
  exception when unique_violation then null; end;
  raise notice 'PASS one settings row per workspace; other workspaces untouched';
  if (select count(*) from public.system_settings where workspace_id in ('10000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-00000000000b')) <> 2 then raise exception 'FAIL settings rows were deleted'; end if;
end $$;

-- natural-key tables: the same card name / state key in two workspaces is two rows, and deleting one keeps the other
do $$
declare a constant uuid := '10000000-0000-0000-0000-00000000000a'; b constant uuid := '10000000-0000-0000-0000-00000000000b';
begin
  insert into public.automations (workspace_id, key) values (a, 'faq'), (b, 'faq');
  insert into public.automation_state (workspace_id, automation_key, state_key, data) values (a, 'faq', 's', '{}'), (b, 'faq', 's', '{}');
  delete from public.automations where workspace_id = a and key = 'faq';
  if (select count(*) from public.automations where workspace_id = b and key = 'faq') <> 1 then raise exception 'FAIL deleting a card in A removed B''s card'; end if;
  if (select count(*) from public.automation_state where workspace_id = b) <> 1 then raise exception 'FAIL state of B was cascaded away by A'; end if;
  if (select count(*) from public.automation_state where workspace_id = a) <> 0 then raise exception 'FAIL state of A survived deleting its card'; end if;
  raise notice 'PASS natural keys (automations, automation_state) are per workspace';
end $$;

-- one workspace = one WhatsApp number
do $$
declare a constant uuid := '10000000-0000-0000-0000-00000000000a'; b constant uuid := '10000000-0000-0000-0000-00000000000b';
begin
  insert into public.whatsapp_connections (workspace_id, auth_client_id, phone_number) values (a, 'ws-a', '+911111111111');
  begin
    insert into public.whatsapp_connections (workspace_id, auth_client_id) values (a, 'ws-a-second');
    raise exception 'FAIL a workspace got a second WhatsApp connection';
  exception when unique_violation then null; end;
  begin
    insert into public.whatsapp_connections (workspace_id, auth_client_id, phone_number) values (b, 'ws-b', '+911111111111');
    raise exception 'FAIL one phone number was connected to two workspaces';
  exception when unique_violation then null; end;
  insert into public.whatsapp_connections (workspace_id, auth_client_id, phone_number) values (b, 'ws-b', '+922222222222');
  raise notice 'PASS one workspace = one WhatsApp number, and one number = one workspace';
end $$;

begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  do $$ declare n int; begin
    select count(*) into n from public.whatsapp_connections;
    if n <> 1 then raise exception 'FAIL owner B sees % connections, expected 1', n; end if;
    update public.whatsapp_connections set phone_number = '+933333333333';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL a member changed a connection from the client'; end if;
    raise notice 'PASS members see only their own connection and cannot edit it';
  end $$;
rollback;

-- sign-up: off by default, on creates a workspace with the person as owner, an invited user gets none
do $$
declare uid constant uuid := '00000000-0000-0000-0000-0000000000c1'; n int; role_ text;
begin
  insert into auth.users (id, email) values (uid, 'off@signup.test');
  if exists (select 1 from public.workspace_members where user_id = uid) then raise exception 'FAIL sign-up created a workspace while it is switched off'; end if;
  if not exists (select 1 from public.users_profile where id = uid) then raise exception 'FAIL new user got no profile'; end if;

  update public.platform_settings set value = 'true'::jsonb where key = 'signup_creates_workspace';
  insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000c2', 'new@signup.test', '{"full_name":"Nina"}');
  select m.role::text into role_ from public.workspace_members m where m.user_id = '00000000-0000-0000-0000-0000000000c2';
  if role_ is distinct from 'owner' then raise exception 'FAIL a signed-up user is not the owner of their workspace (got %)', role_; end if;
  if (select w.name from public.workspaces w join public.workspace_members m on m.workspace_id = w.id where m.user_id = '00000000-0000-0000-0000-0000000000c2') <> 'Nina''s workspace' then
    raise exception 'FAIL workspace not named after the person'; end if;

  insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000c3', 'invitee@signup.test',
    '{"invited_workspace_id":"10000000-0000-0000-0000-00000000000a"}');
  if exists (select 1 from public.workspace_members where user_id = '00000000-0000-0000-0000-0000000000c3') then
    raise exception 'FAIL an invited user was given a workspace of their own'; end if;
  update public.platform_settings set value = 'false'::jsonb where key = 'signup_creates_workspace';
  raise notice 'PASS sign-up: off by default; on = own workspace as owner; invited users get none';
end $$;

-- invites: one open invite per person per workspace, never as owner, expire
do $$
declare a constant uuid := '10000000-0000-0000-0000-00000000000a';
begin
  insert into public.workspace_invites (workspace_id, email, role, token_hash) values (a, 'Pat@x.test', 'member', 'hash-1');
  begin
    insert into public.workspace_invites (workspace_id, email, role, token_hash) values (a, 'pat@x.test', 'admin', 'hash-2');
    raise exception 'FAIL two open invites for the same person';
  exception when unique_violation then null; end;
  begin
    insert into public.workspace_invites (workspace_id, email, role, token_hash) values (a, 'boss@x.test', 'owner', 'hash-3');
    raise exception 'FAIL an invite could grant owner';
  exception when check_violation then null; end;
  update public.workspace_invites set accepted_at = now() where token_hash = 'hash-1';
  insert into public.workspace_invites (workspace_id, email, role, token_hash) values (a, 'pat@x.test', 'member', 'hash-4');
  raise notice 'PASS invites: one open per person, never owner, re-invite after accepting';
end $$;

-- page access is per workspace and only readable by its members
begin;
  insert into public.workspace_route_access (workspace_id, section, min_role) values
    ('10000000-0000-0000-0000-00000000000a', 'sms', 'admin'), ('10000000-0000-0000-0000-00000000000b', 'sms', 'member');
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
  do $$ declare n int; begin
    select count(*) into n from public.workspace_route_access;
    if n <> 1 then raise exception 'FAIL member sees % page-access rows, expected 1', n; end if;
    insert into public.workspace_route_access (workspace_id, section, min_role) values ('10000000-0000-0000-0000-00000000000a', 'logs', 'member');
    raise exception 'FAIL a member wrote page access from the client';
  exception when insufficient_privilege then raise notice 'PASS page access: per workspace, readable by members, writable only by the server';
  end $$;
rollback;
