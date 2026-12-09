const base = (process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3100').replace(/\/$/, '');
for (const [path, expected] of [
  ['/', 200],
  ['/api/health', 200],
  ['/api/categories', 200],
  ['/api/products', 200],
  ['/api/orders', 401],
]) {
  const r = await fetch(base + path, { signal: AbortSignal.timeout(30000) });
  if (r.status !== expected) throw new Error(`${path}: expected ${expected}, received ${r.status}`);
  if (path === '/api/health' && (await r.json()).status !== 'ok')
    throw new Error('Database is not ready');
  console.log(`PASS ${expected} ${path}`);
}
