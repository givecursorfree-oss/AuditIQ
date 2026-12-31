#!/usr/bin/env bash
# Run from /opt/auditiq after updating main. No client is enrolled automatically.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
[[ $EUID == 0 ]] || { echo "Run as root on the VPS."; exit 1; }
read -rp 'AuditIQ Admin or Partner login email for this private desktop: ' email </dev/tty
[[ "$email" =~ ^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$ ]] || exit 1
dc() { docker compose -f docker-compose.kvm2.yml --env-file .env.kvm2 "$@"; }
mysqlroot() { dc exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -N -uroot auditiq'; }
test "$(mysqlroot <<<"SELECT COUNT(*) FROM User WHERE email='$email' AND role IN ('Admin','Partner') AND isActive=1 AND firmId IS NOT NULL")" = 1 || { echo 'No matching active operator'; exit 1; }
install -d -m 700 /etc/auditiq/gst /root/auditiq-backups
backup=$(mktemp -d /root/auditiq-backups/gst.XXXXXXXX)
cp -p smtp.env .env.kvm2 "$backup/"
dc exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --no-tablespaces auditiq' </dev/null > "$backup/db.sql"
test -s "$backup/db.sql"
echo "Backup in $backup"
dc build server
dc build client
export GST_BASE_IMAGE=auditiq-server:latest
export GST_OPERATOR_EMAIL="$email"
key=/etc/auditiq/gst/db-password
if [[ ! -s $key ]]; then openssl rand -hex 32 > "$key"; fi
export GST_DB_PASSWORD="$(cat "$key")"
[[ $GST_DB_PASSWORD =~ ^[0-9a-f]{64}$ ]]
worker() { docker compose -f docker-compose.kvm2.yml -f docker-compose.gst-watch.yml --env-file .env.kvm2 "$@"; }
worker build gst-watch
worker stop gst-watch
dc up -d --no-build --no-deps --wait --wait-timeout 300 server client
dc exec -T server ./node_modules/.bin/prisma migrate status </dev/null
mysqlroot <<SQL
CREATE USER IF NOT EXISTS 'audit_gst_worker'@'%' IDENTIFIED BY '$GST_DB_PASSWORD';
ALTER USER 'audit_gst_worker'@'%' IDENTIFIED BY '$GST_DB_PASSWORD';
GRANT SELECT (id, email, role, firmId, isActive) ON auditiq.User TO 'audit_gst_worker'@'%';
GRANT SELECT (id, gstin, archivedAt, isActive, status, firmId) ON auditiq.Client TO 'audit_gst_worker'@'%';
GRANT SELECT, UPDATE, DELETE ON auditiq.GstWatch TO 'audit_gst_worker'@'%';
GRANT SELECT, UPDATE, INSERT ON auditiq.ClientGstNotice TO 'audit_gst_worker'@'%';
GRANT INSERT ON auditiq.EmailOutbox TO 'audit_gst_worker'@'%';
SQL
vnc=/etc/auditiq/gst/vnc
openssl rand -hex 4 > "$vnc"
chown "$(docker run --rm --entrypoint id auditiq-gst-watch:local -u)" "$vnc"
chmod 400 "$vnc"
worker up -d --no-build --no-deps gst-watch
sleep 6
worker exec -T gst-watch node --input-type=module <<'JS'
import dbModule from './dist/lib/prisma.js';
const prisma = dbModule.default;
import { chromium } from 'playwright';
import { connect } from 'node:net';
await new Promise((ok,fail)=>{const s=connect(5900,'127.0.0.1',()=>{s.end();ok()});s.on('error',fail)});
const user=await prisma.user.findUnique({where:{email:process.env.GST_OPERATOR_EMAIL},select:{id:true}});
if (!user) throw Error('Unknown operator');
await prisma.gstWatch.count();
await prisma.$disconnect();
const b=await chromium.launch({headless:false,executablePath:process.env.PORTAL_CHROMIUM_PATH});
await b.close();
console.log('Database, desktop and Chromium available');
JS
worker ps gst-watch
echo 'Use the SSH tunnel and a VNC viewer. Keep this temporary desktop password private.'
cat "$vnc"
