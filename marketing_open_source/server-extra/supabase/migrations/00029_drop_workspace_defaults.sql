-- The transitional DEFAULT default_workspace_id() on workspace_id (see 00026) existed so code that did not yet pass a
-- workspace kept working. The worker and the dashboard now pin every query to a workspace, so the default goes:
-- an insert that forgets its workspace fails (NOT NULL) instead of silently landing in the oldest one.
do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    join pg_tables p on p.schemaname = c.table_schema and p.tablename = c.table_name
    where c.table_schema = 'public' and c.column_name = 'workspace_id' and c.column_default is not null
  loop
    execute format('alter table public.%I alter column workspace_id drop default', t);
  end loop;
end $$;

-- nothing calls it any more
drop function if exists public.default_workspace_id();
