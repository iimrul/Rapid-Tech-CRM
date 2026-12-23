#!/usr/bin/env bash
# Puts a backup back: the database and the attached files as they were when
# it was made. Everything the CRM holds now is replaced, so it asks first, and
# keeps a backup of the CRM as it is now before it starts: putting that one
# back (its name is printed after "Backed up:") undoes the restore.
#   sudo bash /srv/rapid-tech-crm/app/deploy/restore.sh 2026-12-22_0230
# (The backups are listed with: ls /srv/rapid-tech-crm/backups)
# If it stops halfway, the app stays stopped: run the same command again.
set -euo pipefail

BACKUPS=${CRM_BACKUPS:-/srv/rapid-tech-crm/backups}
STAMP=${1:?Give the date and time of the backup, like 2026-12-22_0230.}
dump="$BACKUPS/crm-$STAMP.dump"
files="$BACKUPS/files-$STAMP.tar.gz"
if [ ! -f "$dump" ] || [ ! -f "$files" ]; then
  echo "There is no backup $STAMP in $BACKUPS." >&2
  exit 1
fi
cd "$(dirname "$0")"

# Both halves of the backup are read through before anything is replaced.
echo "== Checking the backup of $STAMP"
docker compose up -d --wait db < /dev/null
if ! docker compose exec -T db pg_restore --file=/dev/null < "$dump" || ! gzip --test "$files"
then
  echo "The backup of $STAMP is damaged. Nothing was changed." >&2
  exit 1
fi

if [ "${2:-}" != "--yes" ]; then
  # No answer at all (nobody at the keyboard) counts as no.
  read -r -p "Replace everything in the CRM with the backup of $STAMP? Type yes: " answer ||
    answer=
  if [ "$answer" != yes ]; then
    echo "Nothing was changed."
    exit 1
  fi
fi

# So that a restore can be undone, the CRM as it is now becomes one more
# backup first. Not when it would take the name of the backup being put back,
# and not when a restore stopped halfway within the last day: the CRM then
# holds half of that restore, and the backup kept before it is the one to keep.
started="$BACKUPS/.restore-started"
if [ -n "$(find "$started" -mmin -1440 2> /dev/null)" ]; then
  echo "== Going on with the restore that stopped before it was finished"
elif [ "$(date +%Y-%m-%d_%H%M)" != "$STAMP" ]; then
  echo "== Keeping a backup of the CRM as it is now"
  if ! CRM_KEEP_OLD_BACKUPS=yes bash ./backup.sh < /dev/null; then
    find "$BACKUPS" -maxdepth 1 -name '*.part' -delete
    echo "The CRM as it is now could not be backed up, so this restore could not be undone."
    if [ "${2:-}" != "--yes" ]; then
      read -r -p "Go on all the same? Type yes: " answer || answer=
      if [ "$answer" != yes ]; then
        echo "Nothing was changed."
        exit 1
      fi
    fi
  fi
fi
touch "$started"

trap 'echo "The restore stopped before it was finished. Run the same command again." >&2' ERR

echo "== Stopping the app"
docker compose stop app
echo "== Putting the database back"
docker compose exec -T db dropdb -U crm --if-exists --force crm < /dev/null
docker compose exec -T db createdb -U crm crm < /dev/null
docker compose exec -T db pg_restore -U crm -d crm --no-owner --exit-on-error < "$dump"
# A backup made before the last update lacks what that update added.
echo "== Bringing its tables up to date"
docker compose run --rm -T app node_modules/.bin/tsx scripts/migrate.ts < /dev/null
echo "== Putting the files back"
docker compose run --rm --no-deps -T app \
  sh -c 'find /data/files -mindepth 1 -delete && tar -xzf - -C /data' < "$files"
echo "== Starting the app"
docker compose up -d app
rm -f "$started"
echo "The CRM is as it was at $STAMP."
