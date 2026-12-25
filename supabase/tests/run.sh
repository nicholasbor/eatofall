#!/usr/bin/env bash
# Builds a new, empty database from the migrations and seed data, runs every SQL
# test in this folder on it, then removes it. GitHub runs it on each pull
# request (.github/workflows/tests.yml). To run it yourself you need Postgres on
# your own computer:
#
#   PGHOST=localhost PGUSER=postgres bash supabase/tests/run.sh
#
# It never touches the live Supabase project: it refuses any other computer.
set -euo pipefail

case "${PGHOST:-}" in
  "" | localhost | 127.0.0.1 | /*) ;;
  *) echo "Refusing to run on $PGHOST: this script is only for a local Postgres." >&2; exit 1 ;;
esac
# These could also point psql at another computer
unset PGSERVICE PGHOSTADDR DATABASE_URL

cd "$(dirname "$0")/.."
db="eatofall_test_$$"
run() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }

createdb "$db"
trap 'dropdb "$db"' EXIT

run -f tests/local_supabase.sql
for file in migrations/*.sql; do
  echo "migration: $file"
  run -o /dev/null -f "$file"
done
# The order in supabase/README.md. The packaged products aren't loaded: their
# tests make up their own.
for name in food_group_rules fsanz_foods extra_foods food_aliases_and_units common_ingredients; do
  echo "seed: $name"
  run -o /dev/null -f "seed/$name.sql"
done

failed=0
for file in tests/*_tests.sql tests/*_checks.sql; do
  echo "test: $file"
  if ! run -At -f "$file"; then
    echo "FAILED: $file" >&2
    failed=1
  fi
done
exit "$failed"
