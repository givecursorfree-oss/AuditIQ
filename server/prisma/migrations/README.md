# Prisma migrations

## Existing environments

The Docker server runs `prisma migrate deploy` before starting the API. A failed migration stops startup. Investigate the failure and compare the live schema and data with the migration before making any changes to migration history.

## Fresh database

Provision an empty database and run the baseline once before starting the API. The baseline creates the schema from the checked-in SQL snapshot, records the 41 superseded migrations listed in the manifest, and runs any later migrations normally. The command refuses databases containing tables or views. Keep the SQL snapshot and manifest fixed when adding future migrations.

For the API-only Compose stack, after setting up `.env.api`:

```bash
docker compose -f docker-compose.api.yml --env-file .env.api up -d --wait db
docker compose -f docker-compose.api.yml --env-file .env.api build server
docker compose -f docker-compose.api.yml --env-file .env.api run --rm --no-deps \
  --entrypoint node server scripts/baseline-empty-database.mjs --empty-database
```

For a local empty database with dependencies already installed, run from `server/`:

```bash
node scripts/baseline-empty-database.mjs --empty-database
```

Run the bootstrap with the API stopped. If initialization is interrupted after schema creation, use another empty database for the next attempt.

## Create a new migration (development)

```bash
npx prisma migrate dev --name your_change_name
```

Do not use `db push` on production — use `migrate deploy` only.
