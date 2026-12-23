#!/usr/bin/env bash
# Puts one commit of the CRM live. scripts/deploy.ps1 on the PC builds the app
# from the commit and sends it here, as the image rapid-tech-crm:new. It also
# pushes the commit, writes this file from that same commit to
# /srv/rapid-tech-crm/deploy.sh and runs it there:
#   bash /srv/rapid-tech-crm/deploy.sh <commit>
# It checks the commit out, brings the database's tables up to date, starts the
# new version and checks that the site answers. When something in that fails, the
# version before it goes back online. It builds nothing: the server has too
# little memory for that.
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

# The image says which commit it was built from. Another one's, or no image at
# all, means that sending it did not finish: nothing is changed then.
built_from=$(docker image inspect rapid-tech-crm:new \
  --format '{{index .Config.Labels "rapid-tech-crm.commit"}}' 2> /dev/null || true)
if [ "$built_from" != "$COMMIT" ]; then
  echo "The app of this version is not on the server. Run scripts/deploy.ps1 on the PC again." >&2
  exit 1
fi

mkdir -p "$APP"
git --git-dir="$ROOT/repo.git" --work-tree="$APP" checkout --force --quiet "$COMMIT"
ln -sfn "$ROOT/.env" "$APP/deploy/.env"
cd "$APP/deploy"

echo "== Looking for a newer PostgreSQL 17 and Caddy 2"
# They carry security fixes, as does the newer Node.js 22 that the PC builds
# on. When they cannot be fetched, the ones already here are used.
docker compose pull --quiet db caddy ||
  echo "Could not look for a newer PostgreSQL and Caddy: the ones here are used."

# Until the new version answers, any failure puts the version before it back.
# (Not the database's tables: they stay as the new version made them, which the
# one before can work with as long as the new one only added to them.)
put_back() {
  echo "== The new version did not start. Putting the one before it back online" >&2
  docker tag rapid-tech-crm:previous rapid-tech-crm:latest
  docker compose up -d app >&2
}
if docker tag rapid-tech-crm:latest rapid-tech-crm:previous 2> /dev/null; then
  trap put_back EXIT
fi

echo "== Bringing the database up to date"
docker tag rapid-tech-crm:new rapid-tech-crm:latest
docker compose up -d --wait db
docker compose run --rm -T app node_modules/.bin/tsx scripts/migrate.ts

echo "== Starting the new version"
docker compose up -d --remove-orphans

site=$(sed -n 's/^SITE_ADDRESS=//p' "$ROOT/.env")
echo "== Checking https://$site"
# Asked here, at the server itself, with the real certificate: the first time,
# Caddy needs a minute to get it.
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null --max-time 10 --resolve "$site:443:127.0.0.1" "https://$site/sign-in"
  then
    trap - EXIT
    # Images that nothing uses any more.
    docker image prune -f > /dev/null
    echo "Live: https://$site"
    exit 0
  fi
  sleep 3
done
echo "The site did not answer within 3 minutes. The last lines of its logs:" >&2
docker compose logs --tail 40 app caddy >&2
exit 1
