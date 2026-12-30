# AuditIQ â€” Production deployment (CA firm VPS)

## 8 GB VPS (Hostinger KVM 2) â€” use this now

The 8 GB stack runs Tika, PaddleOCR and a private 2 GB Typesense keyword index with MySQL fallback. Embeddings are disabled. Set `TYPESENSE_API_KEY` in `.env.kvm2` using a new value from `openssl rand -hex 32`.

```bash
cp .env.kvm2.example .env.kvm2
# edit secrets, CLIENT_URL, DOMAIN
# For an empty database, run the fresh database baseline first (see Prisma on VPS below).
docker compose -f docker-compose.kvm2.yml --env-file .env.kvm2 up -d --build
```

**Claims** need `prisma migrate deploy`. OCR (Paddle) + Tika start with the stack above.

Or from repo root: `npm run docker:up:kvm2`

GitHub **Deploy** workflow is **manual only** (Actions â†’ Deploy â†’ Run workflow). Pushing to `main` does **not** update the VPS until you run that workflow.

When you have **16 GB+**, you can switch to full `docker-compose.yml` (Typesense + Tika).

## Vercel frontend + VPS API only

App on Vercel (`auditiq.mkdandeker.com`), API on VPS (`api.mkdandeker.com`).

See [docs/VERCEL_SPLIT.md](docs/VERCEL_SPLIT.md). On the VPS:

```bash
bash scripts/vps-api-only.sh
```

## Required environment variables

### kvm2 (8 GB) â€” copy `.env.kvm2.example` â†’ `.env.kvm2`

| Variable | Notes |
|----------|--------|
| `MYSQL_ROOT_PASSWORD` | Strong password |
| `JWT_SECRET` | Min 32 characters |
| `CLIENT_URL` | `http://YOUR_VPS_IP` or `https://your-domain.com` |
| `VAULT_ENCRYPTION_KEY` | 32+ byte secret (Drive tokens, password vault) |
| `ALLOW_STAFF_REGISTRATION` | `false`. Optional signup is available after administrator provisioning. |
| `EXPENSE_SELF_APPROVER_ID` | Optional user UUID for the one Manager allowed to approve a claim solely for themself. |
| `SKIP_EMAIL_VERIFICATION` | `false` after SMTP is configured |
| `SMTP_HOST` | `smtp-relay.gmail.com` |
| `SMTP_PORT` | `587` with mandatory STARTTLS |
| `SMTP_USER` and `SMTP_PASSWORD` | Retain for inbound IMAP if used |
| `SMTP_FROM` | `MKD Updates <updates@mkdandeker.com>` (fixed in code) |
| `API_PUBLIC_URL` | Public API origin for leave Approve/Reject email buttons, e.g. `https://api.mkdandeker.com` (compose defaults this if unset) |

### Full stack (16 GB+) â€” copy `.env.example` â†’ `.env`

Also set `TYPESENSE_API_KEY` (not the dev default), `COPILOT_ENABLED=false` unless accepted.

## Deploy (full stack, 16 GB+ only)

```bash
docker compose up -d db
# wait for healthy (~30s)
# For an empty database, run the fresh database baseline first (see Prisma on VPS below).
docker compose up -d
```

The **server** container runs `prisma migrate deploy` on start automatically.

Provision the initial administrator from the API container using `node scripts/bootstrap-admin.mjs`. Supply a unique `BOOTSTRAP_ADMIN_PASSWORD` through the deploymentâ€™s secret environment and set `BOOTSTRAP_ADMIN_EMAIL` to the administratorâ€™s address. After setup, create users in **Settings â†’ Admin**.

## Prisma on VPS

- **Production:** `npx prisma migrate deploy` (automatic on server start)
- **Fresh database:** Follow the [Prisma baseline instructions](server/prisma/migrations/README.md#fresh-database) with your deployment's Compose file and environment file.
- **Development:** `npm run db:migrate` (creates new migrations)
- See `server/prisma/migrations/README.md`

## HTTPS (app + api.mkdandeker.com)

Keep the app on **`auditiq.mkdandeker.com`**. API host is **`api.mkdandeker.com`** (not `app.auditiqâ€¦`, not `api.auditiqâ€¦`).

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
- API: `https://api.mkdandeker.com` â†’ check `https://api.mkdandeker.com/api/health`

Script writes to `.env.kvm2`: `DOMAIN`, `API_DOMAIN=api.mkdandeker.com`, `CLIENT_URL=https://auditiq.mkdandeker.com`.

```bash
docker compose -f docker-compose.kvm2.yml --env-file .env.kvm2 up -d client server
```

## Encrypted backups and recovery

Before switching cron, install age and rclone on the VPS. Generate a dedicated
age key pair on a trusted recovery machine with `age-keygen -o recovery.key`.
Escrow the private key in a separate protected vault with two named custodians.
Keep only the public age1 recipient on the VPS. Escrow the application vault
key separately too. Configure a restricted rclone remote in another failure
domain with versioning, immutable retention and expiry managed off-site.

Set BACKUP_RECIPIENT and BACKUP_REMOTE (e.g. archive:auditiq), database
credentials and COMPOSE_PROJECT_NAME in a root-only job environment. Run
from the matching Compose project with COMPOSE_FILE set for that deployment.
Verify the actual database service and uploads volume names before cutover.
The job requires both settings even with --local. It retains encrypted local
copies for 30 days by default. Inventory and secure existing plaintext archives
separately. Do not discard them until recovery is verified.

Schedule daily at 02:00 in the configured job environment and alert on nonzero
exit or missing daily archives. Run manually first and verify remote copies.

```cron
0 2 * * * cd /opt/auditiq && bash scripts/backup.sh >> /var/log/auditiq-backup.log 2>&1
```

### KVM 2 systemd installation

Use the timer instead of cron under /opt/auditiq. Create /etc/auditiq with
mode 0700. Store root-only rclone.conf and backup.env there with mode 0600.
Set BACKUP_RECIPIENT, BACKUP_REMOTE, MYSQL_ROOT_PASSWORD and COMPOSE_PROJECT_NAME
in backup.env to match the deployment. Keep the private age key off the VPS.

```bash
sudo install -m 644 ops/auditiq-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start auditiq-backup.service
sudo systemctl status auditiq-backup.service
# Verify off-site recovery before replacing the old job
sudo systemctl enable --now auditiq-backup.timer
sudo systemctl list-timers auditiq-backup.timer
```

### Monthly restore drill

On the first business day each month the operations lead retrieves one
timestamped set from off-site storage into a disposable encrypted environment
without production connections. Verify the database and uploads are present.
Decrypt each file there using the escrowed key, for example
`age -d -i recovery.key -o sample.sql.gz auditiq_TIMESTAMP.sql.gz.age`.
Run `gzip -t sample.sql.gz` and `bash scripts/restore.sh sample.sql.gz`
against an empty isolated Compose stack only. Restore uploads into its empty
volume, rebuild search, compare record counts and open sample documents.
Record results below in the restricted operations register, destroy the test
environment and escalate failures immediately. Repeat after fixes.

| Date | Operator | Archive timestamp | Counts and document checks | Recovery time | Pass/fail | Ticket and retest |
| --- | --- | --- | --- | --- | --- | --- |

### Privileged access

On the first business day of January, April, July and October a partner
reviews all privileged roles, direct grants, service accounts and shared
access against current responsibilities. Require independent sign-off for
the reviewer's own access. Remove unjustified grants immediately. Record date,
reviewer, account, reason, decision, completed changes and evidence privately.

At departure time disable the account and identity provider access immediately,
revoke sessions, tokens and shares, transfer ownership and rotate shared
credentials. Verify existing sessions and new logins are denied. Escalate
any remaining access immediately and record completion with a second reviewer.

Admins and partners enroll during sign-in. Verify
a fresh login while a second enrolled administrator remains available.
Deploy the MfaRecovery migration before starting the updated API. While the
authenticator is available, open Settings → Security, enter a current code
and generate a recovery code. Store it offline separately from the device.
Generating another code cancels the previous one.

After device loss, sign in normally, choose **Use a recovery code**, enter
the saved code and pair a new authenticator. Confirm the new six-digit code
before the five-minute sign-in window expires. The saved code is consumed
on successful pairing. Generate a fresh recovery code immediately afterward.
Existing access tokens can remain valid until expiry. Report lost devices
to the administrator for session review.

Without a saved code, escalate to the application owner for independent
identity verification, two approvals and session revocation. There is no
self-service override. Never share authenticator seeds or one-time codes.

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
- [ ] Google relay configured and MKD Updates delivery confirmed
- [ ] SPF, DKIM, and DMARC configured for the sender domain
- [ ] Daily encrypted backup and off-site verification
- [ ] Monthly restore drill recorded
- [ ] Quarterly access review and immediate departure revocation recorded
- [ ] Privileged MFA enrollment verified

## Document search

- **kvm2 (8 GB):** Search for an indexed filename and check that the API reports Typesense as healthy.
- **Full stack:** Upload a PDF in **Document Library** â†’ search a word inside the file. Needs Typesense + Tika.

## Health

`GET /api/health` â€” check that database, Typesense, Tika and PaddleOCR report `ok`.

## Google Workspace sign-in and Gmail

Register the public web origin in the Google OAuth web client. Allow an External audience for personal Google accounts. Signed-in users can open Account settings and confirm their AuditIQ password to link one verified Google identity. Google login uses the linked subject only. It never creates users or changes the AuditIQ email.

All outgoing messages use MKD Updates. Before switching the server, verify that updates@mkdandeker.com is a licensed Gmail user. Configure Google Workspace Gmail routing to accept registered domain users from the dedicated outbound server IP only. Require TLS and leave SMTP authentication off. The application enforces the single sender. The IP rule alone permits other registered domain senders.

Set the host and port above in smtp.env and recreate the server. Test delivery to an internal account and confirm the From address. Check that replies reach the mailbox monitored by IMAP. The outgoing relay never uses mailbox passwords or OAuth tokens and has no fallback.
