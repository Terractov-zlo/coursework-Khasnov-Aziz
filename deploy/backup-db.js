import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const url = new URL(process.env.DATABASE_URL);
const output = resolve(process.argv[2] || '');
if (!output.startsWith('/srv/internet-shop/backups/'))
  throw new Error('Backup path must be inside service backup directory');
const result = spawnSync(
  'pg_dump',
  [
    '--format=custom',
    '--file',
    output,
    '--host',
    url.hostname,
    '--port',
    url.port || '5432',
    '--username',
    decodeURIComponent(url.username),
    url.pathname.slice(1),
  ],
  { env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) }, stdio: 'inherit' },
);
process.exitCode = result.status === 0 ? 0 : 1;
