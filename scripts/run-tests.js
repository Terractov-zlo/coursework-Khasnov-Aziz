import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { startDatabase } from './db-helper.js';
mkdirSync('.local', { recursive: true });
mkdirSync('docs', { recursive: true });
const reports = ['docs/jest-unit.json', 'docs/jest-integration.json'];
const processEnv = {
  ...process.env,
  NODE_ENV: 'test',
  JWT_SECRET: randomBytes(48).toString('hex'),
  CORS_ORIGINS: 'http://127.0.0.1:3100',
  TRUST_PROXY: '0',
};
const external = process.argv.includes('--external-db');
let pg;
function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, args, { env: processEnv, stdio: 'inherit' });
    p.on('error', reject);
    p.on('close', resolve);
  });
}
writeFileSync('docs/test-summary.json', JSON.stringify({ stage: 'preparing', success: false }));
try {
  if (external) {
    if (!process.env.DATABASE_URL || !new URL(process.env.DATABASE_URL).pathname.endsWith('_test'))
      throw new Error('External tests require isolated database ending in _test');
  } else {
    const listener = net.createServer();
    await new Promise((r) => listener.listen(0, '127.0.0.1', r));
    const port = listener.address().port;
    await new Promise((r) => listener.close(r));
    const password = randomBytes(24).toString('hex');
    processEnv.DATABASE_URL = `postgresql://tester:${password}@127.0.0.1:${port}/shop_test?schema=public`;
    pg = await startDatabase({
      directory: '.local/tests/' + randomUUID(),
      port,
      user: 'tester',
      password,
      database: 'shop_test',
    });
  }
  for (const args of [
    ['node_modules/prisma/build/index.js', 'generate'],
    ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
  ])
    if ((await run(args)) !== 0) throw new Error('Test database setup failed');
  for (const [i, suite] of ['unit', 'integration'].entries())
    if (
      (await run([
        '--experimental-vm-modules',
        'node_modules/jest/bin/jest.js',
        '--runInBand',
        '--json',
        `--outputFile=${reports[i]}`,
        `tests/${suite}`,
      ])) !== 0
    )
      throw new Error(suite + ' tests failed');
  const [unit, integration] = reports.map((p) => JSON.parse(readFileSync(p, 'utf8')));
  if (
    !unit.success ||
    !integration.success ||
    unit.numPassedTests < 10 ||
    integration.numPassedTests < 10
  )
    throw new Error('Insufficient test coverage');
  writeFileSync(
    'docs/test-summary.json',
    JSON.stringify(
      {
        stage: 'complete',
        success: true,
        executedAt: new Date().toISOString(),
        node: process.version,
        unit: unit.numPassedTests,
        integration: integration.numPassedTests,
        total: unit.numPassedTests + integration.numPassedTests,
        failed: 0,
        database: 'PostgreSQL 17',
      },
      null,
      2,
    ),
  );
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  if (pg) await pg.stop();
}
