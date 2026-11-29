#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/common.sh"
compose ps
df -h "$(data_root)"
free -h
compose exec -T db psql -U printhub -d printhub -Atc "SELECT 'Database size: '||pg_size_pretty(pg_database_size(current_database()));" || true
find "$(data_root)/backups" -maxdepth 1 -type f -name 'printhub-*.dump' -printf '%TY-%Tm-%Td %TH:%TM %s bytes %f\n' | sort | tail -n1
if [[ ${1:-} != --local ]]; then
  domain=$(env_value DOMAIN)
  timeout 10 openssl s_client -connect "$domain:443" -servername "$domain" </dev/null 2>/dev/null | openssl x509 -noout -enddate || true
fi
