#!/usr/bin/env bash
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
pg() { compose exec -T db "$@"; }
verify_dump() {
  local archive=$1 scratch="hub_check_$(openssl rand -hex 6)"
  (
    pg createdb -U printhub "$scratch"
    trap 'pg dropdb -U printhub --if-exists "$scratch" >/dev/null || true' EXIT
    pg pg_restore -U printhub -d "$scratch" --exit-on-error --single-transaction --no-owner --no-privileges <"$archive"
    pg psql -v ON_ERROR_STOP=1 -U printhub -d "$scratch" -Atc 'SELECT count(*) FROM "User"' >/dev/null
  )
}
replace_database() {
  local archive=$1
  pg psql -U printhub -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS printhub WITH (FORCE)' -c 'CREATE DATABASE printhub' >/dev/null
  pg pg_restore -U printhub -d printhub --exit-on-error --single-transaction --no-owner --no-privileges <"$archive"
}
set_deploy_tag() {
  local tag=$1
  [[ $tag =~ ^[a-zA-Z0-9._-]+$ ]] || fail "Invalid image tag."
  umask 077
  sed "s/^DEPLOY_TAG=.*/DEPLOY_TAG='$tag'/" .env >.env.new
  mv .env.new .env
}
offline_ops() { compose run --rm --no-deps -T app node --import tsx deploy/ops.ts "$@"; }
migrate() { compose run --rm --no-deps -T app node_modules/.bin/prisma migrate deploy; }
