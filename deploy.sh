#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Pulling latest code..."
git pull --ff-only origin main

echo "==> Building Docker images..."
docker compose build

echo "==> Ensuring uploads directory ownership for non-root backend user..."
mkdir -p backend/uploads
docker compose run --rm --no-deps --user root --entrypoint "" backend sh -c "mkdir -p /app/uploads && chown -R appuser:appuser /app/uploads" || true

echo "==> Starting Docker containers..."
docker compose up -d --remove-orphans

echo "==> Running database migrations..."
docker compose exec -T backend alembic upgrade head

echo "==> Cleaning unused Docker images..."
docker image prune -f

echo "==> Deployment complete!"
docker compose ps
