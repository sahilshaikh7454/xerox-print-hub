#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/database.sh"
lock_operations
if [[ ${1:-} == --check ]]; then
  [[ $# == 2 && -s $2 ]] || fail "Usage: deploy/restore.sh --check <dump-file>"
  verify_dump "$2"
  printf 'PASS Scratch database restore\n'
  exit 0
fi
[[ $# == 1 && -s $1 ]] || fail "Usage: deploy/restore.sh <dump-file>"
file=$(realpath -- "$1")
[[ $(basename "$file") == printhub-*.dump ]] || fail "Use a scheduled/manual backup. Rollback snapshots are managed by rollback.sh."
verify_dump "$file"
data=$(data_root)
safety=""
recover() {
  local code=$?; trap - ERR
  compose stop app worker scheduler
  if [[ -n $safety ]]; then replace_database "$data/backups/$safety"; fi
  wait_stack
  wait_https
  rm -f -- "$data/ops/offline"
  exit "$code"
}
trap recover ERR
touch "$data/ops/offline"
compose stop app worker scheduler
safety=$(offline_ops backup rollback | tail -n1)
replace_database "$file"
migrate
offline_ops reconcile-restore
wait_stack
wait_https
rm -f -- "$data/ops/offline"
trap - ERR
bash deploy/smoke-test.sh "$(app_base)"
info "Restore complete."
