#!/usr/bin/env bash
# Throwaway-Postgres harness (docker container "pgt", postgres:17-alpine on 54399):
#   docker run -d --name pgt -e POSTGRES_PASSWORD=pw -p 54399:5432 postgres:17-alpine
# Builds database "t" from the Supabase stub + the schema as it is LIVE (tests/fixtures/live-schema-*.sql,
# a pg_dump of production's public schema), then applies every migration numbered >= FROM (default 00026),
# then runs tests/*.test.sql. The repo's older migrations do not reproduce live, so live is the baseline.
set -euo pipefail
cd "$(dirname "$0")/.."
FROM="${FROM:-00026}"
psql_() { docker exec -i pgt psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
docker exec pgt psql -U postgres -q -c "drop database if exists t with (force)" -c "create database t" >/dev/null
psql_ -d t < tests/00_supabase_stub.sql
FIX=$(ls tests/fixtures/live-schema-*.sql | tail -1)
sed -E -e '/^.(un)?restrict /d' -e '/^CREATE SCHEMA public;/d' "$FIX" | psql_ -d t >/dev/null
[ -f tests/seed-before.sql ] && psql_ -d t < tests/seed-before.sql >/dev/null
for f in migrations/*.sql; do
  n=$(basename "$f" | cut -c1-5); [[ "$n" < "$FROM" ]] && continue
  echo "-- $f"; psql_ -d t < "$f" >/dev/null || { echo "FAILED: $f"; exit 1; }
done
for f in tests/*.test.sql; do [ -e "$f" ] || continue; echo "== $f"; psql_ -d t < "$f"; done
