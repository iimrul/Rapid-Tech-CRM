#!/usr/bin/env bash
# Gets a new Ubuntu 24.04 server ready for the CRM. scripts/deploy.ps1 -Setup
# copies this file and the systemd folder to the server and runs it as root:
#   sudo bash setup-server.sh rapidtech.duckdns.org
# Running it again is safe: it adds only what is missing and keeps the
# secrets it made the first time.
set -euo pipefail

SITE=${1:?Give the address of the CRM, like rapidtech.duckdns.org}
ROOT=/srv/rapid-tech-crm
OWNER=${SUDO_USER:-ubuntu}
HERE=$(cd "$(dirname "$0")" && pwd)

if [ "$(id -u)" != 0 ]; then
  echo "Run it with sudo." >&2
  exit 1
fi
if ! [[ $SITE =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]]; then
  echo "An address holds only a-z, 0-9, dots and dashes, like rapidtech.duckdns.org." >&2
  exit 1
fi

echo "== Time zone: Asia/Dhaka"
timedatectl set-timezone Asia/Dhaka

echo "== Swap: 2 GB of the disk, for what does not fit in the memory"
# The free server has 1 GB of memory. First, because installing needs it too.
if ! grep -q '^/swapfile ' /proc/swaps; then
  if [ ! -f /swapfile ]; then
    # Made under another name first, so half a file is never taken for a whole one.
    install -m 600 /dev/null /swapfile.new
    fallocate -l 2G /swapfile.new
    mkswap --quiet /swapfile.new
    mv /swapfile.new /swapfile
  fi
  swapon /swapfile
fi
# Turned on at every start too.
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab

echo "== Packages: Docker, Git and automatic security updates"
export DEBIAN_FRONTEND=noninteractive
# A server just created is busy with its own first updates, which hold the
# package system for some minutes: wait for them instead of stopping.
tries=0
until apt-get update -q; do
  tries=$((tries + 1))
  if [ "$tries" -ge 20 ]; then
    echo "The list of packages could not be fetched. Run this again in a few minutes." >&2
    exit 1
  fi
  sleep 30
done
install_packages() { apt-get install -y -q -o DPkg::Lock::Timeout=900 "$@"; }
# The firewall's saved rules first, before Docker adds rules of its own.
if ! dpkg -s iptables-persistent > /dev/null 2>&1; then
  install_packages iptables-persistent
fi
install_packages docker.io docker-compose-v2 git curl openssl unattended-upgrades
systemctl enable --now --quiet docker
usermod -aG docker "$OWNER"

echo "== Ports 80 and 443 open in the server's own firewall"
# Oracle's Ubuntu images let in only SSH (port 22) and refuse the rest.
for port in 80 443; do
  rule=(-p tcp -m state --state NEW -m tcp --dport "$port" -j ACCEPT)
  if ! iptables -C INPUT "${rule[@]}" 2> /dev/null; then
    refuse=$(iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" { print $1; exit }')
    iptables -I INPUT "${refuse:-1}" "${rule[@]}"
  fi
  # Kept for the next start too, above the rule that refuses everything else.
  saved=/etc/iptables/rules.v4
  line="-A INPUT ${rule[*]}"
  if [ -f "$saved" ] && grep -q '^-A INPUT -j REJECT' "$saved" && ! grep -qxF -- "$line" "$saved"
  then
    awk -v add="$line" '!done && /^-A INPUT -j REJECT/ { print add; done = 1 } { print }' \
      "$saved" > "$saved.new"
    mv "$saved.new" "$saved"
  fi
done

echo "== Automatic security updates, restarting at 04:00 when one needs it"
cat > /etc/apt/apt.conf.d/20auto-upgrades << 'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
cat > /etc/apt/apt.conf.d/52rapid-tech-crm << 'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF

echo "== The CRM's folders, in $ROOT"
install -d -o "$OWNER" -g "$OWNER" "$ROOT" "$ROOT/app" "$ROOT/backups"
if [ ! -d "$ROOT/repo.git" ]; then
  sudo -u "$OWNER" git -c init.defaultBranch=live init --bare --quiet "$ROOT/repo.git"
fi

echo "== Settings and secrets, in $ROOT/.env"
if [ -f "$ROOT/.env" ]; then
  sed -i -e "s|^SITE_ADDRESS=.*|SITE_ADDRESS=$SITE|" \
    -e "s|^BETTER_AUTH_URL=.*|BETTER_AUTH_URL=https://$SITE|" "$ROOT/.env"
  echo "Kept the secrets. The address is $SITE."
else
  (
    umask 077
    {
      echo "SITE_ADDRESS=$SITE"
      echo "BETTER_AUTH_URL=https://$SITE"
      echo "BUSINESS_TIME_ZONE=Asia/Dhaka"
      echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)"
      echo "BETTER_AUTH_SECRET=$(openssl rand -hex 32)"
    } > "$ROOT/.env"
  )
  chown "$OWNER:$OWNER" "$ROOT/.env"
  echo "Written, with new secrets. They are not shown, and nobody needs to type them."
fi

echo "== The daily job at 08:00 and the backup at 02:30"
install -m 644 "$HERE"/systemd/rapid-tech-crm-* /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now --quiet rapid-tech-crm-daily.timer rapid-tech-crm-backup.timer

echo "The server is ready. Next, on the PC: pwsh scripts/deploy.ps1"
