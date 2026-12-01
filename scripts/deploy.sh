#!/usr/bin/env bash
set -Eeuo pipefail

cd "$(dirname "$0")/.."
PROJECT=asset

echo "===== BUILD ====="
docker compose -p "$PROJECT" build

echo "===== MIGRATE ====="
docker compose -p "$PROJECT" run --rm --no-deps asset-api npm run migrate:prod

echo "===== DEPLOY ====="
docker compose -p "$PROJECT" up -d

echo "===== HEALTH CHECK ====="
healthy=false
for i in $(seq 1 30); do
  if docker compose -p "$PROJECT" exec -T asset-api \
    node -e "fetch('http://127.0.0.1:3000/health/db').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    healthy=true
    break
  fi
  sleep 2
done

if [[ "$healthy" != true ]]; then
  echo "Health check gagal, log API:"
  docker compose -p "$PROJECT" logs --tail=50 asset-api
  exit 1
fi

echo "===== DEPLOY SUCCESS ====="
docker compose -p "$PROJECT" ps