#!/usr/bin/env bash
# Puts one commit of the CRM live. scripts/deploy.ps1 on the PC pushes the
# commit to the server, writes this file from that same commit to
# /srv/rapid-tech-crm/deploy.sh and runs it there:
#   bash /srv/rapid-tech-crm/deploy.sh <commit>
# It checks the commit out, builds the app, brings the database's tables up to
# date, starts the new version and checks that the site answers.
set -euo pipefail

# It runs from a file only. Read through a pipe ("git show … | bash"), bash
# shares the rest of the script with every command it starts: the first docker
# command takes it as its own input, and bash stops there, quietly, with the
# new version never started.
if [ -z "${BASH_SOURCE[0]:-}" ]; then
  echo "Run this script from a file, not through a pipe." >&2
  exit 1
fi
# No command below waits for anything to be typed.
exec < /dev/null

# CRM_ROOT is another folder, for trying this script out away from the server.
ROOT=${CRM_ROOT:-/srv/rapid-tech-crm}
APP="$ROOT/app"
COMMIT=${1:?Say which commit to put live.}

mkdir -p "$APP"
git --git-dir="$ROOT/repo.git" --work-tree="$APP" checkout --force --quiet "$COMMIT"
ln -sfn "$ROOT/.env" "$APP/deploy/.env"
cd "$APP/deploy"

echo "== Building $(git --git-dir="$ROOT/repo.git" log -1 --format='%h %s' "$COMMIT")"
# Each deploy also fetches the newer builds of PostgreSQL 17, Caddy 2 and
# Node.js 22, which carry their security fixes. When they cannot be fetched,
# the ones already here are used.
docker compose pull --quiet db caddy ||
  echo "Could not look for a newer PostgreSQL and Caddy: the ones here are used."
if ! docker compose build --pull app; then
  echo "== That did not work. Building once more, without fetching a newer Node.js"
  docker compose build app
fi

echo "== Bringing the database up to date"
docker compose up -d --wait db
docker compose run --rm -T app pnpm exec tsx scripts/migrate.ts

echo "== Starting the new version"
docker compose up -d --remove-orphans
# Images that nothing uses any more.
docker image prune -f > /dev/null

site=$(sed -n 's/^SITE_ADDRESS=//p' "$ROOT/.env")
echo "== Checking https://$site"
# Asked here, at the server itself, with the real certificate: the first time,
# Caddy needs a minute to get it.
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null --max-time 10 --resolve "$site:443:127.0.0.1" "https://$site/sign-in"
  then
    echo "Live: https://$site"
    exit 0
  fi
  sleep 3
done
echo "The site did not answer within 3 minutes. The last lines of its logs:" >&2
docker compose logs --tail 40 app caddy >&2
exit 1
