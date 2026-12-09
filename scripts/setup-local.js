import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { startDatabase } from './db-helper.js';
mkdirSync('.local', { recursive: true });
if (!existsSync('.env')) {
  const password = randomBytes(24).toString('hex'),
    admin = randomBytes(16).toString('hex'),
    customer = randomBytes(16).toString('hex');
  writeFileSync(
    '.env',
    `NODE_ENV=development\nHOST=127.0.0.1\nPORT=3100\nDATABASE_URL=postgresql://shop:${password}@127.0.0.1:55433/internet_shop?schema=public\nJWT_SECRET=${randomBytes(48).toString('hex')}\nCORS_ORIGINS=http://127.0.0.1:3100,http://localhost:3100\nTRUST_PROXY=0\nSEED_ADMIN_EMAIL=admin@example.test\nSEED_ADMIN_PASSWORD=${admin}\nSEED_USER_EMAIL=customer@example.test\nSEED_USER_PASSWORD=${customer}\n`,
  );
  writeFileSync(
    '.local/access.txt',
    `Локальные учебные аккаунты\nАдминистратор: admin@example.test\nПароль: ${admin}\n\nПокупатель: customer@example.test\nПароль: ${customer}\n`,
  );
}
const { config } = await import('dotenv');
config({ quiet: true });
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/internet_shop')
  throw new Error('Local setup expects internet_shop on port 55433');
const pg = await startDatabase({
  directory: '.local/postgres',
  port: 55433,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: 'internet_shop',
});
try {
  for (const args of [
    ['node_modules/prisma/build/index.js', 'generate'],
    ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
    ['prisma/seed.js'],
  ]) {
    const result = spawnSync(process.execPath, args, { stdio: 'inherit', env: process.env });
    if (result.status !== 0) throw new Error('Setup step failed');
  }
} finally {
  await pg.stop();
}
console.log('Готово. Вход: .local/access.txt. Запуск: npm run db:local и npm start.');
