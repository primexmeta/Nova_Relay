-- Minimal stand-in for what Supabase provides, so migrations and RLS can be tested on plain Postgres.
create schema if not exists auth;
create schema if not exists extensions;
create schema if not exists storage;
do $$ begin
  create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin
  create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin
  create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb default '{}'::jsonb,
  raw_app_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.role() returns text language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
create publication supabase_realtime;
grant usage on schema auth, extensions, public to anon, authenticated, service_role;
create table if not exists storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
-- Supabase grants table access to the API roles by default; RLS is what restricts it.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create or replace function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;

grant usage on schema storage to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;

-- the storage policies as they are on the live project (they let any signed-in user write to the shared branding bucket);
-- migration 00031 removes them, and tests/zz_security.test.sql checks they are gone
create policy "Authenticated users can delete branding files" on storage.objects for delete using (bucket_id = 'branding' and auth.role() = 'authenticated');
create policy "Authenticated users can update branding files" on storage.objects for update using (bucket_id = 'branding' and auth.role() = 'authenticated');
create policy "Authenticated users can upload branding files" on storage.objects for insert with check (bucket_id = 'branding' and auth.role() = 'authenticated');
