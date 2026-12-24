#!/usr/bin/env bash
# Puts a backup into a NEW, EMPTY database and checks it. Never into one that is in use: the app is
# pointed at the new database afterwards (docs/RUNBOOK.md, "Restore the database").
#
#   TARGET_URL=...  ./restore.sh gatherly-2026-12-23T01-00-00Z.dump
set -euo pipefail
: "${TARGET_URL:?}"
file=${1:?Which file?}
here=$(cd "$(dirname "$0")" && pwd)

[ -f "$file.sha256" ] && (cd "$(dirname "$file")" && sha256sum --check "$(basename "$file").sha256")

tables=$(psql "$TARGET_URL" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
if [ "$tables" != "0" ]; then
  echo "The target already has $tables tables. Restore into an empty database." >&2
  exit 1
fi

started=$(date +%s)
pg_restore --dbname="$TARGET_URL" --no-owner --no-privileges --exit-on-error --jobs=4 "$file"
psql "$TARGET_URL" -v ON_ERROR_STOP=1 -c 'ANALYZE'

problems=$(psql "$TARGET_URL" -v ON_ERROR_STOP=1 -At -f "$here/check.sql")
if [ -n "$problems" ]; then
  printf 'Restored, but something is wrong:\n%s\n' "$problems" >&2
  exit 1
fi
echo "Restored and checked in $(($(date +%s) - started)) seconds."
