#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/common.sh"
skip_smoke=false
reset=false
for arg in "$@"; do case "$arg" in --no-smoke) skip_smoke=true;; --reset-admin-password) reset=true;; *) fail "Unknown flag $arg";; esac; done
step="Check the Ubuntu host and rerun bootstrap."
trap 'printf "\033[31mBootstrap stopped. %s\033[0m\n" "$step" >&2' ERR
[[ $EUID == 0 ]] || fail "Run sudo ./deploy/bootstrap.sh."
source /etc/os-release
[[ $ID == ubuntu && ( $VERSION_ID == 26.04 || $VERSION_ID == 24.04 || $VERSION_ID == 22.04 ) ]] || fail "Use Ubuntu Server 26.04, 24.04 or 22.04."
mem=$(awk '/MemTotal/ {print $2}' /proc/meminfo)
[[ $mem -ge 786432 ]] || fail "Use a t3.micro or larger instance."
available=$(df -Pk /opt | awk 'NR==2 {print $4}')
[[ $available -ge 12582912 ]] || fail "Free at least 12 GB on the /opt volume before deployment."
curl -fsS --max-time 12 https://download.docker.com/linux/ubuntu/gpg -o /dev/null || fail "Allow outbound HTTPS and check DNS resolution."

step="Check available disk space and the host swap configuration."
swap=/swapfile-printhub
swap_kib=$(awk '/SwapTotal/ {print $2}' /proc/meminfo)
if (( mem < 1700000 && swap_kib < 4190000 )); then
  size=4G
  swap=/swapfile-printhub-micro
elif (( swap_kib == 0 )); then
  size=2G
  if (( mem < 2000000 )); then size=4G; fi
else
  size=""
fi
if [[ -n $size ]]; then
  if [[ ! -f $swap ]]; then
    root_free=$(df -Pk / | awk 'NR==2 {print $4}')
    required=$(( ${size%G} * 1048576 ))
    if [[ $(stat -c %d /) == "$(stat -c %d /opt)" ]]; then required=$((required + 12582912)); fi
    (( root_free >= required )) || fail "Free space for ${size} swap on / and 12 GiB for deployment on /opt."
    (umask 077; fallocate -l "$size" "$swap")
  fi
  if ! swapon --noheadings --show=NAME | grep -Fx "$swap" >/dev/null; then
    chmod 600 "$swap"
    mkswap "$swap" >/dev/null
    swapon "$swap"
  fi
  grep -qF "$swap" /etc/fstab || printf '%s none swap sw 0 0\n' "$swap" >>/etc/fstab
fi
swappiness=10
if (( mem < 1700000 )); then swappiness=60; fi
printf 'vm.swappiness=%s\n' "$swappiness" >/etc/sysctl.d/70-printhub.conf
sysctl -p /etc/sysctl.d/70-printhub.conf >/dev/null

step="Fix apt or allow outbound HTTPS to Dockerâ€™s repository."
info "Installing host packages and Docker Engine"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git ufw fail2ban unattended-upgrades jq dnsutils chrony openssl logrotate
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' "$(dpkg --print-architecture)" "$VERSION_CODENAME" >/etc/apt/sources.list.d/docker.list
apt-get update -qq
apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker

timedatectl set-timezone Asia/Kolkata
systemctl enable --now chrony
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' >/etc/apt/apt.conf.d/20auto-upgrades
systemctl enable --now apt-daily.timer apt-daily-upgrade.timer

step="Review UFW rules and the SSH configuration."
ufw default deny incoming
ufw default allow outgoing
for port in 22/tcp 80/tcp 443/tcp 443/udp; do ufw allow "$port"; done
ufw --force enable
install -d /etc/fail2ban/jail.d
printf '[sshd]\nenabled = true\nbackend = systemd\n' >/etc/fail2ban/jail.d/printhub.local
systemctl enable --now fail2ban
systemctl restart fail2ban
ssh_user="${SUDO_USER:-ubuntu}"
user_home=$(getent passwd "$ssh_user" | cut -d: -f6)
if [[ -n $user_home && -s "$user_home/.ssh/authorized_keys" ]] && grep -Eq '(^|[[:space:]])(ssh-(rsa|ed25519)|ecdsa-sha2-)[^ ]*[[:space:]]+[A-Za-z0-9+/=]{24,}' "$user_home/.ssh/authorized_keys"; then
  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' >/etc/ssh/sshd_config.d/01-printhub-key-only.conf
  if sshd -t; then systemctl reload ssh; else rm -f /etc/ssh/sshd_config.d/01-printhub-key-only.conf; fail "Repair SSH configuration and rerun."; fi
fi

ask() {
  local key=$1 label=$2 default=${3:-} value=${!1:-}
  if [[ -z $value && -t 0 ]]; then
    if [[ $key == *SECRET || $key == *PASS ]]; then read -rs -p "$label: " value; printf '\n' >&2
    else read -r -p "$label${default:+ [$default]}: " value; fi
  fi
  printf -v "$key" '%s' "${value:-$default}"
}
put() {
  local name=$1 value=$2
  [[ $value != *$'\n'* && $value != *$'\r'* ]] || fail "Remove line breaks from $name."
  value=${value//\'/\\\'}
  printf "%s='%s'\n" "$name" "$value"
}
step="Set DOMAIN and ADMIN_EMAIL, then point both DNS records to the EC2 Elastic IP."
fresh=false
if [[ ! -f .env ]]; then
  fresh=true
  ask DOMAIN "Apex domain"
  ask ADMIN_EMAIL "Administrator email"
  ask ADMIN_NAME "Administrator name" "Print Hub Admin"
  ask GOOGLE_CLIENT_ID "Google client ID (optional)"
  if [[ -n $GOOGLE_CLIENT_ID ]]; then ask GOOGLE_CLIENT_SECRET "Google client secret"; fi
  ask SMTP_HOST "SMTP host (optional)"
  if [[ -n $SMTP_HOST ]]; then
    ask SMTP_PORT "SMTP port" 587
    ask SMTP_USER "SMTP user"
    ask SMTP_PASS "SMTP password"
    ask SMTP_FROM "SMTP From address"
  fi
  ask S3_BACKUP_BUCKET "S3 backup bucket (optional)"
else
  DOMAIN=$(env_value DOMAIN); ADMIN_EMAIL=$(env_value ADMIN_EMAIL); WWW_DOMAIN=$(env_value WWW_DOMAIN)
fi
[[ $DOMAIN =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$ ]] || fail "Set a public DNS hostname such as printhub.example."
[[ $ADMIN_EMAIL =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || fail "Set a valid ADMIN_EMAIL."
if [[ -z ${PUBLIC_IP:-} ]]; then
  imds=$(curl -fsS --max-time 3 -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' http://169.254.169.254/latest/api/token || true)
  if [[ -n $imds ]]; then PUBLIC_IP=$(curl -fsS --max-time 3 -H "X-aws-ec2-metadata-token: $imds" http://169.254.169.254/latest/meta-data/public-ipv4 || true); fi
fi
[[ ${PUBLIC_IP:-} =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Attach an Elastic IP and enable IMDSv2, or export PUBLIC_IP."
WWW_DOMAIN=${WWW_DOMAIN:-www.$DOMAIN}
dns_ok() {
  local host
  for host in "$DOMAIN" "$WWW_DOMAIN"; do
    [[ $(dig +short +time=3 +tries=1 "$host" A | grep -E '^[0-9.]+$' | sort -u) == "$PUBLIC_IP" ]] || return 1
    [[ -z $(dig +short +time=3 +tries=1 "$host" AAAA | grep ':') ]] || return 1
  done
}
if ! dns_ok; then
  printf 'Create DNS A records: %s -> %s and %s -> %s. Remove AAAA records for these names.\n' "$DOMAIN" "$PUBLIC_IP" "$WWW_DOMAIN" "$PUBLIC_IP"
  if $fresh && [[ -t 0 ]]; then
    read -r -p "Use $PUBLIC_IP.sslip.io for testing? [y/N] " answer
    if [[ $answer =~ ^[yY]$ ]]; then DOMAIN=$PUBLIC_IP.sslip.io; WWW_DOMAIN=www.$DOMAIN; fi
  fi
  until dns_ok; do info "Waiting for DNS to resolve $DOMAIN and $WWW_DOMAIN"; sleep 15; done
fi

step="Check .env permissions, Docker build output and any disk or memory errors."
umask 077
if $fresh; then
  max=${MAX_FILE_MB:-25}
  [[ $max =~ ^[0-9]+$ && $max -ge 1 && $max -le 100 ]] || fail "MAX_FILE_MB must be between 1 and 100."
  dbpass=$(openssl rand -hex 28); first_password=$(openssl rand -hex 18)
  {
    put DOMAIN "$DOMAIN"; put WWW_DOMAIN "$WWW_DOMAIN"; put APP_URL "https://$DOMAIN"; put AUTH_URL "https://$DOMAIN"
    for key in AUTH_SECRET SIGNING_SECRET CRON_SECRET; do put "$key" "$(openssl rand -hex 32)"; done
    put POSTGRES_PASSWORD "$dbpass"; put DATABASE_URL "postgresql://printhub:$dbpass@db:5432/printhub?connection_limit=10"
    put ADMIN_EMAIL "$ADMIN_EMAIL"; put ADMIN_NAME "$ADMIN_NAME"; put ADMIN_PASSWORD "$first_password"
    for key in GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET SMTP_HOST SMTP_USER SMTP_PASS SMTP_FROM SMTP_PORT S3_BACKUP_BUCKET TURNSTILE_SITE_KEY TURNSTILE_SECRET S3_REGION S3_BUCKET S3_ENDPOINT S3_ACCESS_KEY S3_SECRET_KEY; do
      if [[ -n ${!key:-} ]]; then put "$key" "${!key}"; fi
    done
    put STORAGE_DRIVER "${STORAGE_DRIVER:-local}"; put MAX_FILE_MB "$max"; put MAX_REQUEST_BYTES "$((max*1048576+65536))"
    put MAX_FILES_PER_ORDER "${MAX_FILES_PER_ORDER:-10}"; put AUTO_APPROVE "${AUTO_APPROVE:-false}"; put SEED_DEMO false
    put DATA_ROOT "${DATA_ROOT:-/opt/printhub/data}"; put DEPLOY_TAG current; put TZ Asia/Kolkata
  } >.env.new
  mv .env.new .env
fi
chmod 600 .env
data=$(data_root)
install -d -m 0750 "$data" "$data/pgdata" "$data/caddy"
install -d -m 0700 -o 1000 -g 1000 "$data/uploads" "$data/backups"
install -d -m 0750 "$data/caddy/data" "$data/caddy/config" "$data/caddy/logs" "$data/ops"
lock_operations
if ! docker image inspect "printhub/app:$(env_value DEPLOY_TAG)" >/dev/null 2>&1; then compose build app; fi
compose up -d --wait --wait-timeout 90 db
admin_password=$(env_value ADMIN_PASSWORD)
if $reset; then
  admin_password=$(openssl rand -hex 18)
  printf '%s\n' "$admin_password" | compose run -T --rm --no-deps app node --import tsx deploy/ops.ts reset-admin-password "$ADMIN_EMAIL"
fi
if [[ -n $(env_value ADMIN_PASSWORD) ]]; then
  compose run -T --rm --no-deps app sh -c 'node --import tsx deploy/ops.ts wait-db && node_modules/.bin/prisma migrate deploy && node --import tsx prisma/seed.ts'
  if ! $skip_smoke; then info "Initial credentials will be shown when bootstrap finishes."; fi
fi
wait_stack
step="Check DNS, ports 80 and 443, and docker compose logs caddy."
wait_https || fail "HTTPS did not become ready. Inspect ./deploy/logs.sh caddy."

step="Check the systemd service and local log directory."
sed "s|@ROOT@|$ROOT|g" deploy/systemd/printhub.service >/etc/systemd/system/printhub.service
sed "s|@DATA@|$data|g" deploy/logrotate/printhub >/etc/logrotate.d/printhub
systemctl daemon-reload
systemctl enable printhub.service
systemctl enable --now logrotate.timer

step="Fix the failed smoke check and rerun bootstrap with the same .env."
if ! $skip_smoke; then bash deploy/smoke-test.sh "https://$DOMAIN"; fi
if [[ -n $(env_value ADMIN_PASSWORD) ]]; then
  sed "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=''/" .env >.env.new
  mv .env.new .env
  wait_stack app worker scheduler
fi
printf '\nXerox Print Hub\n  Site: https://%s\n  Admin: https://%s/login?role=admin\n  Email: %s\n' "$DOMAIN" "$DOMAIN" "$ADMIN_EMAIL"
if [[ -n $admin_password ]]; then printf '  Password (shown once): %s\n' "$admin_password"; fi
printf '  Shop link: https://%s/your-shop\n  Google redirect: https://%s/api/auth/callback/google\n  Backups: %s/backups\n  Operations: ./deploy/update.sh, ./deploy/logs.sh, ./deploy/status.sh\n' "$DOMAIN" "$DOMAIN" "$data"
