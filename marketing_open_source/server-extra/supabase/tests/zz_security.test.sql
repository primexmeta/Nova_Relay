-- Security checks that must hold on every deployment (found by attacking the live API; see migration 00031).
-- Needs the data of workspace_isolation.test.sql (users a1, a2, b1; workspaces A, B), so it sorts after it.

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $$;

-- 1. least privilege -------------------------------------------------------
do $$
declare n int;
begin
  select count(*) into n from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon';
  if n <> 0 then raise exception 'FAIL anon still holds % table privileges', n; end if;
  select count(*) into n from information_schema.role_table_grants
   where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES');
  if n <> 0 then raise exception 'FAIL authenticated holds % TRUNCATE/TRIGGER/REFERENCES grants', n; end if;
  select count(*) into n from information_schema.role_usage_grants where false;
  raise notice 'PASS least privilege: anon has no table rights; authenticated has no TRUNCATE/TRIGGER/REFERENCES';
end $$;

-- a table created tomorrow gets the same
do $$
begin
  create table public.zz_future_table (id int);
  if has_table_privilege('anon', 'public.zz_future_table', 'select') then raise exception 'FAIL a new table is readable by anon'; end if;
  if has_table_privilege('authenticated', 'public.zz_future_table', 'truncate') then raise exception 'FAIL a new table can be truncated by authenticated'; end if;
  drop table public.zz_future_table;
  raise notice 'PASS new tables start with the same least privilege';
end $$;

-- 2. secrets behind column privileges -----------------------------------------
do $$
begin
  if has_column_privilege('authenticated', 'public.system_settings', 'webhook_password', 'select') then raise exception 'FAIL webhook_password is selectable by customers'; end if;
  if has_column_privilege('authenticated', 'public.system_settings', 'webhook_url', 'select') then raise exception 'FAIL webhook_url is selectable by customers'; end if;
  if not has_column_privilege('authenticated', 'public.system_settings', 'company_name', 'select') then raise exception 'FAIL branding is no longer readable'; end if;
  if has_column_privilege('authenticated', 'public.whatsapp_api_settings', 'phone_secret', 'select') then raise exception 'FAIL phone_secret is selectable by customers'; end if;
  if not has_column_privilege('authenticated', 'public.whatsapp_api_settings', 'phone_number', 'select') then raise exception 'FAIL api settings are no longer readable'; end if;
  if has_table_privilege('authenticated', 'public.workspace_invites', 'select') then raise exception 'FAIL invites are readable from a browser'; end if;
  raise notice 'PASS secrets: webhook password/url, API secret and invite hashes cannot be selected by customers';
end $$;

begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
  do $$ begin
    begin perform webhook_password from public.system_settings; raise exception 'FAIL a member read webhook_password';
    exception when insufficient_privilege then null; end;
    begin perform * from public.system_settings; raise exception 'FAIL select * on system_settings succeeded (it would include the secret)';
    exception when insufficient_privilege then null; end;
    if (select count(*) from (select company_name from public.system_settings) s) <> 1 then raise exception 'FAIL a member cannot read their own branding'; end if;
    raise notice 'PASS a member reads branding but not the webhook secret, even with select *';
  end $$;
rollback;

-- 3. users_profile ---------------------------------------------------------
begin;
  set local role authenticated;
  select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');   -- member of A
  do $$ declare n int; begin
    select count(*) into n from public.users_profile where id = '00000000-0000-0000-0000-0000000000b1';
    if n <> 0 then raise exception 'FAIL a member of A reads the profile of a user in B'; end if;
    select count(*) into n from public.users_profile where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
    if n <> 2 then raise exception 'FAIL a member does not see themselves and their teammate (% of 2)', n; end if;
    select count(*) into n from public.users_profile;
    if n <> 2 then raise exception 'FAIL a member sees % profiles, expected only their team of 2', n; end if;
    begin update public.users_profile set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a2'; raise exception 'FAIL a customer changed their own role';
    exception when insufficient_privilege then null; end;
    begin update public.users_profile set company_id = null where id = '00000000-0000-0000-0000-0000000000a2'; raise exception 'FAIL a customer changed their own company';
    exception when insufficient_privilege then null; end;
    update public.users_profile set full_name = 'Renamed' where id = '00000000-0000-0000-0000-0000000000a2';
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'FAIL a person cannot rename themselves'; end if;
    update public.users_profile set full_name = 'Hijack' where id = '00000000-0000-0000-0000-0000000000a1';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL a member renamed somebody else'; end if;
    begin insert into public.users_profile (id, full_name, role) values (gen_random_uuid(), 'fake', 'staff'); raise exception 'FAIL a client created a profile';
    exception when insufficient_privilege then null; end;
    raise notice 'PASS users_profile: you and your teammates only; only your own full_name is editable; no client inserts';
  end $$;
rollback;

-- 4. functions -------------------------------------------------------------
do $$
declare f record; bad text := '';
begin
  for f in select p.oid, p.proname from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and (p.prorettype = 'trigger'::regtype or p.prosecdef) loop
    if has_function_privilege('anon', f.oid, 'execute') then bad := bad || f.proname || ' (anon) '; end if;
    -- the helpers customers legitimately call are the only definer functions open to authenticated
    if has_function_privilege('authenticated', f.oid, 'execute') and f.proname not in ('is_workspace_member') then bad := bad || f.proname || ' (authenticated) '; end if;
  end loop;
  if bad <> '' then raise exception 'FAIL these functions are executable by customers: %', bad; end if;
  if to_regprocedure('public.get_whatsapp_contacts(uuid)') is not null or to_regprocedure('public.get_whatsapp_audiences()') is not null then
    raise exception 'FAIL the unused RPCs still exist'; end if;
  raise notice 'PASS functions: trigger and security-definer functions are not callable by anon or customers; unused RPCs are gone';
end $$;

-- 5. storage ---------------------------------------------------------------
do $$
declare n int;
begin
  select count(*) into n from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
     and (coalesce(qual, '') || coalesce(with_check, '')) like '%branding%';
  if n <> 0 then raise exception 'FAIL % policies let a client write to the branding bucket', n; end if;
  raise notice 'PASS storage: no client can write, replace or delete branding files';
end $$;
