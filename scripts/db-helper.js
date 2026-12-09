import { existsSync, mkdirSync, writeFileSync, unlinkSync, cpSync, readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import pgDriver from 'pg';

export async function startDatabase({ directory, port, user, password, database }) {
  if (process.platform !== 'win32') {
    const { default: EmbeddedPostgres } = await import('embedded-postgres');
    const pg = new EmbeddedPostgres({
      databaseDir: resolve(directory),
      user,
      password,
      port,
      persistent: true,
      authMethod: 'scram-sha-256',
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      postgresFlags: ['-h', '127.0.0.1'],
      onLog: () => {},
    });
    if (!existsSync(resolve(directory, 'PG_VERSION'))) await pg.initialise();
    await pg.start();
    try {
      await ensureDatabase(pg.getPgClient(), database);
      return pg;
    } catch (err) {
      await pg.stop();
      throw err;
    }
  }
  // Use ASCII paths: PostgreSQL Windows utilities fail on some Cyrillic paths.
  const binaries = await import('@embedded-postgres/windows-x64');
  const root = join(process.env.LOCALAPPDATA || tmpdir(), 'AttendanceCoursework');
  const native = join(root, 'postgres-17.6');
  if (!existsSync(join(native, 'bin', 'pg_ctl.exe'))) {
    mkdirSync(root, { recursive: true });
    cpSync(dirname(dirname(binaries.pg_ctl)), native, { recursive: true });
  }
  const databaseDir = join(
    root,
    'clusters',
    createHash('sha256').update(resolve(directory)).digest('hex').slice(0, 24),
  );
  mkdirSync(databaseDir, { recursive: true });
  function run(name, args) {
    const result = spawnSync(join(native, 'bin', name + '.exe'), args, {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 45000,
      env: { ...process.env, LC_MESSAGES: 'C' },
    });
    if (result.status !== 0)
      throw new Error(
        `PostgreSQL ${name}: ${result.error?.message || result.stderr || result.stdout || result.status}`,
      );
  }
  if (!existsSync(join(databaseDir, 'PG_VERSION'))) {
    const passfile = join(root, `init-${randomUUID()}.txt`);
    writeFileSync(passfile, password + '\n');
    try {
      run('initdb', [
        '-D',
        databaseDir,
        '-U',
        user,
        '--pwfile=' + passfile,
        '--auth=scram-sha-256',
        '--encoding=UTF8',
        '--locale=C',
      ]);
    } finally {
      unlinkSync(passfile);
    }
  }
  const logfile = join(databaseDir, 'server.log');
  try {
    run('pg_ctl', [
      '-D',
      databaseDir,
      '-l',
      logfile,
      '-w',
      '-t',
      '30',
      '-o',
      `-h 127.0.0.1 -p ${port}`,
      'start',
    ]);
  } catch (err) {
    throw new Error(
      `${err.message}\n${existsSync(logfile) ? readFileSync(logfile, 'utf8').slice(-2000) : ''}`,
    );
  }
  const stop = async () =>
    run('pg_ctl', ['-D', databaseDir, '-w', '-t', '30', '-m', 'fast', 'stop']);
  try {
    await ensureDatabase(
      new pgDriver.Client({ host: '127.0.0.1', port, user, password, database: 'postgres' }),
      database,
    );
    return { stop };
  } catch (err) {
    await stop();
    throw err;
  }
}

async function ensureDatabase(client, database) {
  if (!/^[a-z_]+$/.test(database)) throw new Error('Некорректное имя локальной базы');
  await client.connect();
  try {
    const { rows } = await client.query('SELECT 1 FROM pg_database WHERE datname=$1', [database]);
    if (!rows.length) await client.query(`CREATE DATABASE "${database}"`);
  } finally {
    await client.end();
  }
}
