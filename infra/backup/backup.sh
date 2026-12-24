#!/usr/bin/env bash
# A copy of the database outside the database service, on top of its own point-in-time recovery: it
# survives a deleted instance and a lost account. Run daily by the scheduler, from inside the network.
#
#   DATABASE_URL=...  BACKUP_BUCKET=s3://gatherly-backups  ./backup.sh
#
# Needs pg_dump of the server's major version (17) and the AWS CLI. The bucket is private, encrypted,
# versioned, in another region, and deletes copies after 35 days; this job may write there, not delete.
set -euo pipefail
: "${DATABASE_URL:?}" "${BACKUP_BUCKET:?}"

stamp=$(date -u +%Y-%m-%dT%H-%M-%SZ)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
file="$work/gatherly-$stamp.dump"

pg_dump --dbname="$DATABASE_URL" --format=custom --compress=6 --no-owner --no-privileges --file="$file"

# A file that cannot be read back is not a backup.
pg_restore --list "$file" | grep -q 'TABLE DATA public users' || {
  echo "The dump has no members in it. Nothing was uploaded." >&2
  exit 1
}
(cd "$work" && sha256sum "$(basename "$file")" > "$file.sha256")

aws s3 cp "$file" "$BACKUP_BUCKET/daily/" --sse aws:kms --only-show-errors
aws s3 cp "$file.sha256" "$BACKUP_BUCKET/daily/" --sse aws:kms --only-show-errors
echo "Backed up $(basename "$file"), $(du -h "$file" | cut -f1)."
