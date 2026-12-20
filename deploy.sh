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

echo "==> Starting Docker containers (migrations run automatically on backend startup)..."
docker compose up -d --remove-orphans

echo "==> Waiting for backend health..."
sleep 5
docker compose ps

echo "==> Cleaning unused Docker images..."
docker image prune -f

echo "==> Deployment complete!"
