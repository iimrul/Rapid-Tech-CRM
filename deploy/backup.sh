#!/usr/bin/env bash
# Backs up the CRM: the database (a pg_dump) and the attached files (a tar),
# into /srv/rapid-tech-crm/backups, and deletes backups older than 14 days.
# A timer runs it at 02:30 every night; it can be run by hand at any time:
#   sudo bash /srv/rapid-tech-crm/app/deploy/backup.sh
set -euo pipefail

BACKUPS=${CRM_BACKUPS:-/srv/rapid-tech-crm/backups}
STAMP=$(date +%Y-%m-%d_%H%M)
cd "$(dirname "$0")"
mkdir -p "$BACKUPS"
# Backups hold everything: readable only by the backups folder's owner, the
# server's own account, which also copies them to the PC.
umask 077
# Leftovers of a backup that stopped halfway.
find "$BACKUPS" -maxdepth 1 -name '*.part' -delete

dump="$BACKUPS/crm-$STAMP.dump"
docker compose exec -T db pg_dump -U crm -d crm --format=custom > "$dump.part"
# A dump that pg_restore cannot read is no backup.
docker compose exec -T db pg_restore --list < "$dump.part" > /dev/null
mv "$dump.part" "$dump"

files="$BACKUPS/files-$STAMP.tar.gz"
docker compose run --rm --no-deps -T app tar -czf - -C /data files > "$files.part"
gzip --test "$files.part"
mv "$files.part" "$files"
chown --reference="$BACKUPS" "$dump" "$files"

# 14 nights are kept.
find "$BACKUPS" -maxdepth 1 \( -name 'crm-*.dump' -o -name 'files-*.tar.gz' \) -mtime +13 -delete
echo "Backed up: $(basename "$dump"), $(basename "$files")"
