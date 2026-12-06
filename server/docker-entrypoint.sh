#!/bin/sh
set -e

echo "Applying database migrations..."
if ! npx prisma migrate deploy; then
  echo "Database migrations failed. See prisma/migrations/README.md for fresh database setup." >&2
  exit 1
fi

# Claims nav needs expenses:view on roles (additive; safe if already present)
echo "Ensuring expenses permissions for Claims..."
node scripts/ensure-expenses-permissions.mjs || echo "ensure-expenses skipped (non-fatal)"

echo "Starting AuditIQ server..."
exec node dist/index.js
