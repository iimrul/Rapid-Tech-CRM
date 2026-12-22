#!/usr/bin/env bash
# Puts one commit of the CRM live. scripts/deploy.ps1 on the PC pushes the
# commit to the server and runs this file from that same commit:
#   git --git-dir=/srv/rapid-tech-crm/repo.git show <commit>:deploy/deploy.sh | bash -s <commit>
# It checks the commit out, builds the app, brings the database's tables up to
# date, starts the new version and checks that the site answers.
set -euo pipefail

ROOT=/srv/rapid-tech-crm
APP="$ROOT/app"
COMMIT=${1:?Say which commit to put live.}

mkdir -p "$APP"
git --git-dir="$ROOT/repo.git" --work-tree="$APP" checkout --force --quiet "$COMMIT"
ln -sfn "$ROOT/.env" "$APP/deploy/.env"
cd "$APP/deploy"

echo "== Building $(git --git-dir="$ROOT/repo.git" log -1 --format='%h %s' "$COMMIT")"
docker compose build app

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
