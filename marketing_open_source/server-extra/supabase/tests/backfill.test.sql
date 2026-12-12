-- The existing install becomes workspace #1 with nothing lost. Needs tests/seed-before.sql.
do $$
declare ws constant uuid := '2b2dddb5-2589-4288-ba76-dce32eda9cc9'; n int;
begin
  if (select name from public.workspaces where id = ws) is distinct from 'PrimeX' then
    raise exception 'FAIL company did not become workspace #1 (same id, same name)'; end if;
  if (select role from public.workspace_members where workspace_id = ws and user_id = '00000000-0000-0000-0000-000000000001') is distinct from 'owner' then
    raise exception 'FAIL super_admin did not become owner'; end if;
  if (select role from public.workspace_members where workspace_id = ws and user_id = '00000000-0000-0000-0000-000000000002') is distinct from 'member' then
    raise exception 'FAIL staff did not become member'; end if;
  select count(*) into n from public.contacts where workspace_id = ws;
  if n <> 2 then raise exception 'FAIL % of 2 existing contacts landed in workspace #1', n; end if;
  if (select count(*) from public.audiences where workspace_id = ws) <> 1 then raise exception 'FAIL audience not backfilled'; end if;
  if (select count(*) from public.system_settings where workspace_id = ws) <> 1 then raise exception 'FAIL system_settings not backfilled'; end if;
  raise notice 'PASS backfill: company is workspace #1, super_admin owner, staff member, rows kept';
end $$;
