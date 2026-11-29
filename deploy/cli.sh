#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/common.sh"
command=${1:-}
case "$command" in
  create-admin|reset-admin-password)
    shift
    if [[ -t 0 ]]; then
      read -rs -p "New password: " password; printf '\n' >&2
      printf '%s\n' "$password" | ops "$command" "$@"
    else ops "$command" "$@"; fi
    ;;
  set-shop-status|purge-files|smoke-token|run-task) ops "$@" ;;
  *) fail "Usage: deploy/cli.sh {create-admin|reset-admin-password|set-shop-status|purge-files|smoke-token|run-task}" ;;
esac
