import 'dotenv/config';
import { startDatabase } from './db-helper.js';
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/internet_shop')
  throw new Error('Local database expected');
const pg = await startDatabase({
  directory: '.local/postgres',
  port: 55433,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: 'internet_shop',
});
console.log('PostgreSQL ready: 127.0.0.1:55433');
let stopping = false;
for (const s of ['SIGINT', 'SIGTERM'])
  process.on(s, async () => {
    if (stopping) return;
    stopping = true;
    await pg.stop();
    process.exit(0);
  });
setInterval(() => {}, 60000);
