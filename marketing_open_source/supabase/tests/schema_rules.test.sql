-- House rules every table in the public schema must follow. Run after all migrations:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/schema_rules.test.sql
-- Fails (RAISE EXCEPTION) with the full list of offenders when:
--   1. a table has row-level security switched off,
--   2. a table has RLS on but no policy at all (deny-all is only allowed on purpose: none here),
--   3. a foreign key has no index whose leading columns are exactly the key's columns,
--   4. a table has no COMMENT ON TABLE.

do $$
declare
    problems text[] := '{}';
    r record;
begin
    -- 1. RLS enabled
    for r in
        select c.oid::regclass::text as tbl
        from pg_class c
        where c.relnamespace = 'public'::regnamespace
          and c.relkind in ('r', 'p')
          and not c.relrowsecurity
        order by 1
    loop
        problems := problems || format('no RLS: %s', r.tbl);
    end loop;

    -- 2. at least one policy
    for r in
        select c.oid::regclass::text as tbl
        from pg_class c
        where c.relnamespace = 'public'::regnamespace
          and c.relkind in ('r', 'p')
          and c.relrowsecurity
          and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
        order by 1
    loop
        problems := problems || format('RLS on but no policy: %s', r.tbl);
    end loop;

    -- 3. every foreign key covered by an index on its leading column(s)
    for r in
        select con.conrelid::regclass::text as tbl,
               con.conname,
               (select string_agg(a.attname, ', ' order by k.ord)
                  from unnest(con.conkey) with ordinality as k(attnum, ord)
                  join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as cols
        from pg_constraint con
        where con.contype = 'f'
          and con.connamespace = 'public'::regnamespace
          and not exists (
              select 1
              from pg_index i
              where i.indrelid = con.conrelid
                and i.indpred is null
                and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(con.conkey)] @> con.conkey
                and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(con.conkey)] <@ con.conkey
          )
        order by 1, 2
    loop
        problems := problems || format('unindexed foreign key: %s.%s (%s)', r.tbl, r.conname, r.cols);
    end loop;

    -- 4. table comment
    for r in
        select c.oid::regclass::text as tbl
        from pg_class c
        where c.relnamespace = 'public'::regnamespace
          and c.relkind in ('r', 'p')
          and coalesce(btrim(obj_description(c.oid, 'pg_class')), '') = ''
        order by 1
    loop
        problems := problems || format('no table comment: %s', r.tbl);
    end loop;

    if cardinality(problems) > 0 then
        raise exception E'FAIL schema rules (% problem(s)):\n  %', cardinality(problems), array_to_string(problems, E'\n  ');
    end if;

    raise notice 'PASS schema rules: every public table has RLS, a policy, indexed foreign keys and a comment';
end $$;
