#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/database.sh"
lock_operations
[[ -z $(git status --porcelain --untracked-files=no) ]] || fail "Commit local changes before rolling back."
[[ $# -le 1 && ( $# == 0 || $1 == --restore-db ) ]] || fail "Usage: deploy/rollback.sh [--restore-db]"
data=$(data_root)
[[ -s "$data/.previous-release" ]] || fail "No previous release is recorded."
mapfile -t state <"$data/.previous-release"
old_commit=${state[0]}; old_tag=${state[1]}; dump=${state[2]}
live_commit=$(git rev-parse HEAD); live_tag=$(env_value DEPLOY_TAG); safety=""
docker image inspect "printhub/app:$old_tag" >/dev/null || fail "The previous app image is missing."
restore=false
if [[ ${1:-} == --restore-db ]]; then
  restore=true
  [[ $dump =~ ^rollback-[-a-zA-Z0-9.]+\.dump$ && -s "$data/backups/$dump" ]] || fail "The previous database snapshot is missing."
  verify_dump "$data/backups/$dump"
fi
recover() {
  local code=$?; trap - ERR
  compose stop app worker scheduler
  git switch --detach "$live_commit"
  set_deploy_tag "$live_tag"
  if [[ -n $safety ]]; then replace_database "$data/backups/$safety"; fi
  wait_stack
  wait_https
  rm -f -- "$data/ops/offline"
  exit "$code"
}
trap recover ERR
touch "$data/ops/offline"
compose stop app worker scheduler
if $restore; then
  safety=$(offline_ops backup rollback | tail -n1)
  replace_database "$data/backups/$dump"
fi
git switch --detach "$old_commit"
set_deploy_tag "$old_tag"
compose up -d --no-build --force-recreate caddy
wait_stack
wait_https
rm -f -- "$data/ops/offline"
trap - ERR
info "Running previous image $old_tag."
