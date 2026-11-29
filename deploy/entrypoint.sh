#!/bin/sh
set -eu
case "${1:-server}" in
 server)
  node --import tsx /app/deploy/ops.ts wait-db
  /app/node_modules/.bin/prisma migrate deploy
  node --import tsx /app/prisma/seed.ts
  exec node /app/server.js
  ;;
 worker) exec node --import tsx /app/worker/entry.ts ;;
 scheduler) exec node --import tsx /app/worker/schedule.ts ;;
 *) exec "$@" ;;
esac
