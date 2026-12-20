#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Pulling latest code..."
git pull --ff-only origin main

echo "==> Ensuring uploads directory permissions for non-root backend user..."
mkdir -p backend/uploads
chmod 777 backend/uploads

echo "==> Building & starting Docker containers..."
docker compose up -d --build --remove-orphans

echo "==> Running database migrations..."
docker compose exec -T backend alembic upgrade head

echo "==> Cleaning unused Docker images..."
docker image prune -f

echo "==> Deployment complete!"
docker compose ps
