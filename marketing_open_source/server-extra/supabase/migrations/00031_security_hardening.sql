-- Security hardening found by a black-box attack on the live API (every item below was demonstrated before it was fixed).
--
--  1. users_profile was readable by EVERY signed-in account (names, legacy role, company id of all customers) and each person
--     could rewrite their own role/company. Now: your own profile and your teammates', and only full_name is writable.
--  2. system_settings.webhook_url / webhook_password were readable by a plain workspace member through RLS (which cannot hide
--     a column). Secrets are now protected by column privileges.
--  3. The shared `branding` storage bucket let ANY signed-in customer delete, overwrite or upload files, i.e. replace another
--     customer's logo. Uploads are done by the server (service role); clients get read-only public access.
--  4. Least privilege: `anon` had full rights on every table (RLS was the only barrier), and `authenticated` also held
--     TRUNCATE / TRIGGER / REFERENCES. Revoked, including for future objects.
--  5. SECURITY DEFINER / trigger functions were executable by anon and authenticated. Revoked.
--  6. Two unused RPCs (one of them broken) were dropped: unused API surface is attack surface.

-- ---------------------------------------------------------------------------
-- 4. least privilege
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, trigger, references on all tables in schema public from authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;
-- a new function is executable by PUBLIC unless said otherwise; our migrations grant explicitly where it is meant
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------------------------------------------------------------------------
-- 5 and 6. functions
-- ---------------------------------------------------------------------------
drop function if exists public.get_whatsapp_audiences();
drop function if exists public.get_whatsapp_contacts(uuid);

do $$
declare f record;
begin
  -- trigger functions are fired by the database; nobody needs to be able to execute them
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. secrets live behind column privileges
-- ---------------------------------------------------------------------------
do $$
declare cols text;
begin
  -- system_settings: branding is for every member; the outgoing-webhook URL and password are not
  revoke select on public.system_settings from authenticated;
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'system_settings' and column_name not in ('webhook_url', 'webhook_password');
  execute format('grant select (%s) on public.system_settings to authenticated', cols);

  -- whatsapp_api_settings: everything but the API secret (admins read it through the server)
  revoke select on public.whatsapp_api_settings from authenticated;
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'whatsapp_api_settings' and column_name <> 'phone_secret';
  execute format('grant select (%s) on public.whatsapp_api_settings to authenticated', cols);
end $$;

-- invite links are created and checked by the server; a browser has no business reading even their hashes
revoke all on public.workspace_invites from authenticated;

-- ---------------------------------------------------------------------------
-- 1. users_profile
-- ---------------------------------------------------------------------------
drop policy if exists users_profile_select_authenticated on public.users_profile;
drop policy if exists users_profile_insert_own on public.users_profile;
drop policy if exists users_profile_update_own on public.users_profile;

-- you, and the people you share a workspace with (the members query below is itself limited by RLS to your workspaces)
create policy "users_profile: me and my teammates" on public.users_profile
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (select 1 from public.workspace_members m where m.user_id = users_profile.id)
  );

-- a profile is created by the sign-up trigger, never by the client; the only thing a person edits is their own name
create policy "users_profile: edit my own name" on public.users_profile
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke insert, update, delete on public.users_profile from authenticated;
grant update (full_name) on public.users_profile to authenticated;

-- ---------------------------------------------------------------------------
-- 3. storage: the branding bucket is public to read and written only by the server
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated users can delete branding files" on storage.objects;
drop policy if exists "Authenticated users can update branding files" on storage.objects;
drop policy if exists "Authenticated users can upload branding files" on storage.objects;
