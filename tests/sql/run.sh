#!/usr/bin/env bash
# Teste les migrations sur un Postgres local : PGHOST/PGPORT/PGUSER selon votre installation.
set -euo pipefail
cd "$(dirname "$0")"
db=tournee_test_$$
createdb "$db"
trap 'dropdb "$db"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$db" -f stub_supabase.sql
for m in ../../supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$db" -f "$m"; done
psql -q -v ON_ERROR_STOP=1 -d "$db" -f test_saas.sql
