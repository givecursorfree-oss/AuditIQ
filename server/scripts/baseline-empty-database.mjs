import { spawnSync } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const serverDir = fileURLToPath(new URL('../', import.meta.url));
const baselineDir = new URL('../prisma/baseline/', import.meta.url);

function prismaCommand(...args) {
  const result = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', ...args], {
    cwd: serverDir,
    stdio: 'inherit',
  });
  if (result.status !== 0) throw new Error(`Prisma ${args.slice(0, 2).join(' ')} failed.`);
}

async function baseline() {
  if (process.argv.length !== 3 || process.argv[2] !== '--empty-database') {
    throw new Error('Pass --empty-database to initialize a new, empty AuditIQ database.');
  }

  const schemaFile = fileURLToPath(new URL('schema.sql', baselineDir));
  const migrations = (await readFile(new URL('migrations.txt', baselineDir), 'utf8')).trim().split(/\r?\n/);
  await access(schemaFile);
  for (const migration of migrations) {
    if (!/^\d{14}_[a-z0-9_]+$/.test(migration)) throw new Error('Invalid baseline migration name.');
    await access(new URL(`../prisma/migrations/${migration}/migration.sql`, import.meta.url));
  }

  const prisma = new PrismaClient();
  try {
    const tables = await prisma.$queryRaw`
      SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() LIMIT 1
    `;
    if (tables.length !== 0) {
      throw new Error('Baseline refused: the target database already contains tables or views.');
    }
  } finally {
    await prisma.$disconnect();
  }

  prismaCommand('db', 'execute', '--schema', 'prisma/schema.prisma', '--file', schemaFile);
  for (const migration of migrations) {
    prismaCommand('migrate', 'resolve', '--applied', migration);
  }
  prismaCommand('migrate', 'deploy');
}

baseline().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
