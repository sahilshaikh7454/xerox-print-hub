#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/database.sh"
base=${1:-$(app_base)}
[[ $base =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?/?$ ]] || fail "Use the public HTTPS origin configured in .env."
base=${base%/}
failed=0
check() {
  local description=$1; shift
  if "$@"; then printf 'PASS %s\n' "$description"; else printf 'FAIL %s\n' "$description" >&2; failed=1; fi
}
tls() {
  local status redirect
  curl --silent --fail --max-time 15 "$base/api/health" >/dev/null || return 1
  status=$(curl --silent --max-time 15 -o /dev/null -w '%{response_code}' "http://${base#https://}/") || return 1
  redirect=$(curl --silent --max-time 15 -o /dev/null -w '%{redirect_url}' "http://${base#https://}/") || return 1
  [[ $status == 308 || $status == 301 ]] && [[ $redirect == "$base/" ]]
}
check "Trusted HTTPS certificate and HTTP redirect" tls
if ! compose exec -T app node --import tsx deploy/smoke.ts "$base"; then failed=1; fi
scratch=""
remove_scratch(){ if [[ $scratch =~ ^scratch-[-a-zA-Z0-9.]+\.dump$ ]]; then rm -f -- "$(data_root)/backups/$scratch"; fi; }
trap remove_scratch EXIT
scratch_backup() {
  scratch=$(ops backup scratch | tail -n1) || return 1
  [[ $scratch =~ ^scratch-[-a-zA-Z0-9.]+\.dump$ && -s "$(data_root)/backups/$scratch" ]]
}
check "Verified non-empty PostgreSQL backup" scratch_backup
if [[ -n $scratch ]]; then check "Scratch PostgreSQL restore" verify_dump "$(data_root)/backups/$scratch"; else printf 'FAIL Scratch PostgreSQL restore (no backup)\n' >&2; failed=1; fi
check "Container, disk and RAM report" bash deploy/status.sh --local
exit "$failed"
