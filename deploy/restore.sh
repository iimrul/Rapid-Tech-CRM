#!/usr/bin/env bash
# Puts a backup back: the database and the attached files as they were when
# it was made. Everything the CRM holds now is replaced, so it asks first.
#   sudo bash /srv/rapid-tech-crm/app/deploy/restore.sh 2026-12-22_0230
# (The backups are listed with: ls /srv/rapid-tech-crm/backups)
set -euo pipefail

BACKUPS=${CRM_BACKUPS:-/srv/rapid-tech-crm/backups}
STAMP=${1:?Give the date and time of the backup, like 2026-12-22_0230.}
dump="$BACKUPS/crm-$STAMP.dump"
files="$BACKUPS/files-$STAMP.tar.gz"
if [ ! -f "$dump" ] || [ ! -f "$files" ]; then
  echo "There is no backup $STAMP in $BACKUPS." >&2
  exit 1
fi
if [ "${2:-}" != "--yes" ]; then
  read -r -p "Replace everything in the CRM with the backup of $STAMP? Type yes: " answer
  if [ "$answer" != yes ]; then
    echo "Nothing was changed."
    exit 1
  fi
fi
cd "$(dirname "$0")"

echo "== Stopping the app"
docker compose stop app
echo "== Putting the database back"
docker compose exec -T db dropdb -U crm --if-exists --force crm
docker compose exec -T db createdb -U crm crm
docker compose exec -T db pg_restore -U crm -d crm --no-owner --exit-on-error < "$dump"
echo "== Putting the files back"
docker compose run --rm --no-deps -T app \
  sh -c 'find /data/files -mindepth 1 -delete && tar -xzf - -C /data' < "$files"
echo "== Starting the app"
docker compose up -d app
echo "The CRM is as it was at $STAMP."
