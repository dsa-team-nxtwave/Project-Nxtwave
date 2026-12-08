#!/usr/bin/env bash
#
# Author : Rajveer Sharma
# Date : 08 Dec 2026
# @ Nxtwave
#
# Applies the platform/db/core migrations a database doesn't have yet (the "-- migrate:up" part of each
# file, oldest first), recording each in public.schema_migrations, the same table dbmate and
# platform/db/local/setup.sh use. Used by .github/workflows/db-migrations.yml for the live database.
#
#   DATABASE_URL=postgresql://...  platform/db/migrate.sh            apply what's missing
#   DATABASE_URL=postgresql://...  platform/db/migrate.sh --check    only list what's missing (changes nothing)
#
# Each migration is one transaction: its version row is inserted FIRST, so two runs at the same time
# can never apply the same migration twice (the second one stops on the primary key and changes nothing).
# The first failure stops the run; that migration is rolled back and later ones are not tried.
# Needs a login that can create tables (Supabase: the postgres user on the SESSION pooler, port 5432).

set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to the database to migrate}"
mode="${1:-apply}"
dir="$(cd "$(dirname "$0")" && pwd)/core/migrations"

psql_() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q "$@"; }

if [ "$mode" != "--check" ]; then
  psql_ -c "CREATE TABLE IF NOT EXISTS public.schema_migrations (version varchar(128) PRIMARY KEY)"
fi
# (A connection failure stops here: set -e.)
applied=""
if [ "$(psql_ -tA -c "SELECT to_regclass('public.schema_migrations') IS NOT NULL")" = "t" ]; then
  applied="$(psql_ -tA -c "SELECT version FROM public.schema_migrations")"
fi

pending=()
for file in "$dir"/*.sql; do
  version="$(basename "$file" | cut -d_ -f1)"
  grep -qx "$version" <<<"$applied" || pending+=("$file")
done

if [ ${#pending[@]} -eq 0 ]; then
  echo "Database is up to date: no core migration is missing."
  exit 0
fi

echo "Missing core migrations (${#pending[@]}):"
for file in "${pending[@]}"; do echo "  - $(basename "$file" .sql)"; done
[ "$mode" = "--check" ] && exit 0

for file in "${pending[@]}"; do
  version="$(basename "$file" | cut -d_ -f1)"
  echo "Applying $(basename "$file" .sql) ..."
  {
    echo "INSERT INTO public.schema_migrations (version) VALUES ('$version');"
    sed -n '/^-- migrate:up/,/^-- migrate:down/p' "$file"
  } | psql_ --single-transaction
  echo "  applied."
done
echo "Done: ${#pending[@]} migration(s) applied."
