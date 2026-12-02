#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/database.sh"
target=""
force=false
for argument in "$@"; do
  case "$argument" in
    --force) force=true ;;
    --*) fail "Usage: deploy/update.sh [tag] [--force]" ;;
    *) [[ -z $target ]] || fail "Usage: deploy/update.sh [tag] [--force]"; target=$argument ;;
  esac
done
[[ -z $(git status --porcelain --untracked-files=no) ]] || fail "Commit local changes before updating."
lock_operations
old_commit=$(git rev-parse HEAD); old_ref=$(git symbolic-ref --quiet --short HEAD || git rev-parse HEAD)
old_tag=$(env_value DEPLOY_TAG); old_tag=${old_tag:-current}
docker image inspect "printhub/app:$old_tag" >/dev/null
data=$(data_root)
dump=""
writers_stopped=false
migration_started=false
recover() {
  local code=$?
  trap - ERR
  info "Update failed. Recovering the previous release."
  git switch --detach "$old_commit" || fail "Check out $old_commit and run deploy/rollback.sh."
  set_deploy_tag "$old_tag"
  if $writers_stopped; then
    compose stop app worker scheduler
    if $migration_started; then
      [[ -s "$data/backups/$dump" ]] || fail "Cannot find the pre-update backup: $dump"
      replace_database "$data/backups/$dump" || fail "Database rollback failed. Retry with the preserved dump $dump."
    fi
    wait_stack || fail "Previous release did not recover. Inspect deploy/logs.sh."
    wait_https || fail "Previous HTTPS endpoint did not recover."
    rm -f -- "$data/ops/offline"
  fi
  printf 'Recovered previous image %s (prior ref %s).\n' "$old_tag" "$old_ref" >&2
  exit "$code"
}
trap recover ERR
if [[ -n $target ]]; then
  git fetch --tags --prune
  revision=$(git rev-parse --verify "refs/tags/$target^{commit}")
  git switch --detach "$revision"
else
  if [[ -n $(git symbolic-ref --quiet HEAD || true) ]]; then git pull --ff-only
  else git fetch --prune origin; git switch --detach "$(git rev-parse origin/HEAD)"; fi
fi
new_commit=$(git rev-parse HEAD)
if [[ $new_commit == "$old_commit" ]] && ! $force; then info "Already at the requested revision. If Git was pulled separately, run deploy/update.sh --force to rebuild and deploy it."; exit 0; fi
new_tag="git-${new_commit:0:12}"
if $force; then new_tag="$new_tag-$(date -u +%Y%m%d%H%M%S)"; fi
info "Building $new_tag while the current release serves traffic."
DEPLOY_TAG="$new_tag" compose build app
info "Pausing writers and saving a rollback snapshot."
touch "$data/ops/offline"
writers_stopped=true
compose stop app worker scheduler
dump=$(DEPLOY_TAG="$old_tag" offline_ops backup rollback | tail -n1)
[[ $dump =~ ^rollback-[-a-zA-Z0-9.]+\.dump$ && -s "$data/backups/$dump" ]]
set_deploy_tag "$new_tag"
migration_started=true
migrate
compose up -d --no-build --force-recreate caddy
wait_stack
wait_https
secret=$(env_value CRON_SECRET)
curl -fsS --max-time 15 -H "X-Cron-Secret: $secret" "$(app_base)/api/health/deep" | jq -e '.ok == true' >/dev/null
umask 077
printf '%s\n%s\n%s\n' "$old_commit" "$old_tag" "$dump" >"$data/.previous-release.new"
mv "$data/.previous-release.new" "$data/.previous-release"
rm -f -- "$data/ops/offline"
trap - ERR
info "Update complete. Live image: $new_tag."
