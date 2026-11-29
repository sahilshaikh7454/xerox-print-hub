#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/common.sh"
lock_operations
name=$(ops backup daily | tail -n1)
[[ $name =~ ^printhub-[-a-zA-Z0-9.]+\.dump$ && -s "$(data_root)/backups/$name" ]] || fail "Backup could not be verified."
printf '%s\n' "$(data_root)/backups/$name"
