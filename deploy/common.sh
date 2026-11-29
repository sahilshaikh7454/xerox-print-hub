#!/usr/bin/env bash
set -Eeuo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT"
COMPOSE=(docker compose --project-directory "$ROOT" --env-file "$ROOT/.env" -f "$ROOT/docker-compose.prod.yml")
compose() { "${COMPOSE[@]}" "$@"; }
fail() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
info() { printf '\033[36m%s\033[0m\n' "$*"; }
env_value() {
  local value
  value=$(awk -v key="$1" 'index($0,key "=")==1{print substr($0,length(key)+2)}' .env | tail -n1)
  if [[ $value == \'*\' ]]; then value=${value:1:${#value}-2}; value=${value//\\\'/\'}; fi
  printf '%s' "$value"
}
ops() { compose exec -T app node --import tsx deploy/ops.ts "$@"; }
app_base() { printf 'https://%s' "$(env_value DOMAIN)"; }
data_root() { local value; value=$(env_value DATA_ROOT); printf '%s' "${value:-/opt/printhub/data}"; }
lock_operations() {
  exec 9>"$(data_root)/.operations.lock"
  flock -n 9 || fail "Another deployment, backup or restore operation is running."
}
wait_stack() { compose up -d --no-build --wait --wait-timeout 150 "$@"; }
wait_https() {
  local base="${1:-$(app_base)}"
  for _ in {1..35}; do
    if curl --silent --fail --max-time 5 "$base/api/health" | jq -e '.ok == true' >/dev/null; then return 0; fi
    sleep 3
  done
  return 1
}
