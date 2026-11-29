#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/common.sh"
service=${1:-}
if [[ -n $service ]]; then
  [[ $service =~ ^(app|db|caddy|worker|scheduler)$ ]] || fail "Unknown service."
  compose logs --tail=100 -f "$service"
else compose logs --tail=100 -f; fi
