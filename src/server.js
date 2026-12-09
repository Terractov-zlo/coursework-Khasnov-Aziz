import { app } from './app.js';
import { prisma } from './config/db.js';
import { env } from './config/env.js';
try {
  await prisma.$connect();
  await prisma.$queryRawUnsafe('SELECT 1');
  const server = app.listen(env.PORT, env.HOST, () =>
    console.log(
      `Internet Shop: http://${env.HOST === '0.0.0.0' ? '127.0.0.1' : env.HOST}:${env.PORT}`,
    ),
  );
  server.on('error', async (err) => {
    console.error('HTTP startup failed:', err.code || err.name);
    await prisma.$disconnect();
    process.exitCode = 1;
  });
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      const timer = setTimeout(() => server.closeAllConnections(), 10000);
      timer.unref();
      server.close(async () => {
        clearTimeout(timer);
        await prisma.$disconnect();
      });
    });
} catch (err) {
  console.error('Database startup failed:', err.code || err.name);
  await prisma.$disconnect();
  process.exitCode = 1;
}
