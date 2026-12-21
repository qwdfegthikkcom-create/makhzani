#!/usr/bin/env bash
# يبني قاعدة اختبار من الصفر، يطبق كل الـmigrations، ويفحص قواعد الأمان.
# يحتاج PostgreSQL 16+ ومستخدم superuser (عبر متغيرات PGHOST / PGUSER / PGPASSWORD).
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=makhzani_test
export PGOPTIONS='-c client_min_messages=warning'
run() { psql -X -q -v ON_ERROR_STOP=1 -d "$DB" "$@"; }

psql -X -q -d postgres -c "drop database if exists $DB"
for r in app_owner makhzani_reader anon authenticated service_role; do psql -X -q -d postgres -c "drop role if exists $r"; done
psql -X -q -d postgres -c "create database $DB"
run -f tests/db/bootstrap.sql
for f in supabase/migrations/*.sql; do
  echo "→ $f"
  { echo 'set role app_owner;'; grep -vE '^create extension' "$f"; } | run -1 -f -
done
run -o /dev/null -c 'set role app_owner' -f tests/db/security_test.sql
echo "✓ كل الفحوصات نجحت"
