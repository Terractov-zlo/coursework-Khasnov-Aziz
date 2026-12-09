import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { config } from 'dotenv';
import pg from 'pg';
import { startDatabase } from './db-helper.js';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
if (!existsSync('.env')) {
  const setup = spawnSync(process.execPath, ['scripts/setup-local.js'], { stdio: 'inherit' });
  if (setup.status !== 0) process.exit(setup.status || 1);
}
config({ quiet: true });
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/internet_shop')
  throw new Error('Local launcher is limited to local internet_shop database');
const port = Number(process.env.PORT || 3100),
  base = `http://127.0.0.1:${port}`;
let database;
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 2000,
});
let connected = false;
try {
  await client.connect();
  await client.query('SELECT 1');
  connected = true;
} catch {
} finally {
  await client.end();
}
if (!connected)
  database = await startDatabase({
    directory: '.local/postgres',
    port: 55433,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: 'internet_shop',
  });
try {
  const existing = await fetch(base + '/api/health', { signal: AbortSignal.timeout(1500) });
  if (existing.ok && (await existing.json()).service === 'internet-shop-api') {
    console.log('Магазин уже работает: ' + base);
    if (database) console.log('Локальная база оставлена работающей.');
    process.exit(0);
  }
} catch {}
const server = spawn(process.execPath, ['src/server.js'], { stdio: 'inherit', env: process.env });
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  server.kill('SIGTERM');
  if (database) await database.stop();
  process.exitCode = code;
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop());
server.on('error', async (err) => {
  console.error('Запуск не выполнен:', err.code || err.name);
  await stop(1);
});
server.on('exit', async (code) => {
  await stop(code || 0);
});
for (let attempt = 0; attempt < 20; attempt++) {
  try {
    const r = await fetch(base + '/api/health', { signal: AbortSignal.timeout(1500) });
    if (r.ok) {
      console.log(
        `\nОткройте магазин: ${base}\nДанные входа: .local/access.txt\nОстановка: Ctrl+C`,
      );
      break;
    }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 500));
}
