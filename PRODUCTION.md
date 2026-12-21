# AuditIQ — Production deployment (CA firm VPS)

## 8 GB VPS (Hostinger KVM 2) — use this now

The 8 GB stack runs Tika, PaddleOCR and a private 2 GB Typesense keyword index with MySQL fallback. Embeddings are disabled. Set `TYPESENSE_API_KEY` in `.env.kvm2` using a new value from `openssl rand -hex 32`.

```bash
cp .env.kvm2.example .env.kvm2
# edit secrets, CLIENT_URL, DOMAIN
# For an empty database, run the fresh database baseline first (see Prisma on VPS below).
docker compose -f docker-compose.kvm2.yml --env-file .env.kvm2 up -d --build
```

**Claims** need `prisma migrate deploy`. OCR (Paddle) + Tika start with the stack above.

Or from repo root: `npm run docker:up:kvm2`

GitHub **Deploy** workflow is **manual only** (Actions → Deploy → Run workflow). Pushing to `main` does **not** update the VPS until you run that workflow.

When you have **16 GB+**, you can switch to full `docker-compose.yml` (Typesense + Tika).

## Vercel frontend + VPS API only

App on Vercel (`auditiq.mkdandeker.com`), API on VPS (`api.mkdandeker.com`).

See [docs/VERCEL_SPLIT.md](docs/VERCEL_SPLIT.md). On the VPS:

```bash
bash scripts/vps-api-only.sh
```

## Required environment variables

### kvm2 (8 GB) — copy `.env.kvm2.example` → `.env.kvm2`

| Variable | Notes |
|----------|--------|
| `MYSQL_ROOT_PASSWORD` | Strong password |
| `JWT_SECRET` | Min 32 characters |
| `CLIENT_URL` | `http://YOUR_VPS_IP` or `https://your-domain.com` |
| `VAULT_ENCRYPTION_KEY` | 32+ byte secret (Drive tokens, password vault) |
| `ALLOW_STAFF_REGISTRATION` | `false`. Optional signup is available after administrator provisioning. |
| `EXPENSE_SELF_APPROVER_ID` | Optional user UUID for the one Manager allowed to approve a claim solely for themself. |
| `SKIP_EMAIL_VERIFICATION` | `false` after SMTP is configured |
| `SMTP_HOST` | Authenticated SMTP relay hostname |
| `SMTP_PORT` | `587` for STARTTLS or `465` for implicit TLS |
| `SMTP_USER` | Dedicated notification mailbox or SMTP username |
| `SMTP_PASSWORD` | SMTP password or provider app password |
| `SMTP_FROM` | Verified sender address on the firm domain |
| `API_PUBLIC_URL` | Public API origin for leave Approve/Reject email buttons, e.g. `https://api.mkdandeker.com` (compose defaults this if unset) |

### Full stack (16 GB+) — copy `.env.example` → `.env`

Also set `TYPESENSE_API_KEY` (not the dev default), `COPILOT_ENABLED=false` unless accepted.

## Deploy (full stack, 16 GB+ only)

```bash
docker compose up -d db
# wait for healthy (~30s)
# For an empty database, run the fresh database baseline first (see Prisma on VPS below).
docker compose up -d
```

The **server** container runs `prisma migrate deploy` on start automatically.

Provision the initial administrator from the API container using `node scripts/bootstrap-admin.mjs`. Supply a unique `BOOTSTRAP_ADMIN_PASSWORD` through the deployment’s secret environment and set `BOOTSTRAP_ADMIN_EMAIL` to the administrator’s address. After setup, create users in **Settings → Admin**.

## Prisma on VPS

- **Production:** `npx prisma migrate deploy` (automatic on server start)
- **Fresh database:** Follow the [Prisma baseline instructions](server/prisma/migrations/README.md#fresh-database) with your deployment's Compose file and environment file.
- **Development:** `npm run db:migrate` (creates new migrations)
- See `server/prisma/migrations/README.md`

## HTTPS (app + api.mkdandeker.com)

Keep the app on **`auditiq.mkdandeker.com`**. API host is **`api.mkdandeker.com`** (not `app.auditiq…`, not `api.auditiq…`).

### DNS (Hostinger)

| Type | Host | Points to |
|------|------|-----------|
| A | `auditiq` | VPS IP (you already have this) |
| A | `api` | **same** VPS IP |

### Enable SSL for both

```bash
cd /opt/auditiq
git pull
chmod +x scripts/enable-https.sh
./scripts/enable-https.sh auditiq.mkdandeker.com YOUR_EMAIL@example.com kvm2 api.mkdandeker.com
```

Results:

- App: `https://auditiq.mkdandeker.com`
- API: `https://api.mkdandeker.com` → check `https://api.mkdandeker.com/api/health`

Script writes to `.env.kvm2`: `DOMAIN`, `API_DOMAIN=api.mkdandeker.com`, `CLIENT_URL=https://auditiq.mkdandeker.com`.

```bash
docker compose -f docker-compose.kvm2.yml --env-file .env.kvm2 up -d client server
```

## Backups

```bash
./scripts/backup.sh
```

Creates under `./backups/`:

- `auditiq_*.sql.gz` — MySQL
- `uploads_*.tar.gz` — document files volume
- `typesense_*.tar.gz` — search index when the volume exists

Cron example (daily 2am):

```cron
0 2 * * * cd /opt/auditiq && ./scripts/backup.sh >> /var/log/auditiq-backup.log 2>&1
```

## Tests

```bash
cd server && npm test
```

CI runs authz unit tests on every push.

## Security checklist

- [ ] On 8 GB: running `docker-compose.kvm2.yml` with keyword search
- [ ] Typesense **not** exposed on public ports (if using full compose)
- [ ] HTTPS via `./scripts/enable-https.sh`
- [ ] `ALLOW_STAFF_REGISTRATION=false`
- [ ] SMTP credentials configured with a verified sender domain
- [ ] SPF, DKIM, and DMARC configured for the sender domain
- [ ] Backup cron: `./scripts/backup.sh`

## Document search

- **kvm2 (8 GB):** Search for an indexed filename and check that the API reports Typesense as healthy.
- **Full stack:** Upload a PDF in **Document Library** → search a word inside the file. Needs Typesense + Tika.

## Health

`GET /api/health` — check that database, Typesense, Tika and PaddleOCR report `ok`.

## Google Workspace sign-in and Gmail

Register the public web origin in the Google OAuth web client. Set GOOGLE_WORKSPACE_DOMAIN to the organization's domain in .env.kvm2. Existing staff can link a matching verified Workspace email by confirming their AuditIQ password and any required second factor. Sign-in uses the linked Google subject. No new staff accounts are provisioned.

Gmail sending is a separate consent. For SMTP OAuth, authorize the sender for https://mail.google.com/ with offline access using the same Google OAuth client. Store the sender's refresh token as SMTP_OAUTH_REFRESH_TOKEN in the VPS smtp.env. Recreate the API, verify delivery, then remove SMTP_PASSWORD and revoke the old app password. IMAP polling requires separate configuration and does not use this SMTP refresh token.
