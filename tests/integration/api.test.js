import { beforeAll, afterAll, test, expect } from '@jest/globals';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { env } from '../../src/config/env.js';
import { hashPassword } from '../../src/services/auth.js';
const app = createApp({ authLimit: 200, apiLimit: 2000 }),
  api = request(app);
const password = 'TestOnlyPassword-123';
let user, admin, token, adminToken, category, product, order;
const bearer = (t) => ({ Authorization: `Bearer ${t}` });
const payload = (p) => ({
  name: 'Тестовый товар',
  description: 'Описание тестового товара',
  priceCents: 1299900,
  stock: 50,
  categoryId: category.id,
  ...p,
});
const checkout = (p = product, quantity = 1) => ({
  clientKey: randomUUID(),
  recipient: 'Учебный покупатель',
  phone: '+77000000000',
  address: 'Учебный адрес, дом 1',
  items: [{ productId: p.id, quantity }],
});
beforeAll(async () => {
  category = await prisma.category.create({ data: { name: 'Тестовая категория', slug: 'test' } });
  const res = await api
    .post('/api/auth/register')
    .send({ name: 'Покупатель', email: 'user@example.test', password });
  expect(res.status).toBe(201);
  user = res.body.data;
  admin = await prisma.user.create({
    data: {
      name: 'Администратор',
      email: 'admin@example.test',
      role: 'admin',
      passwordHash: await hashPassword(password),
    },
  });
  token = (await api.post('/api/auth/login').send({ email: user.email, password })).body
    .accessToken;
  adminToken = (await api.post('/api/auth/login').send({ email: admin.email, password })).body
    .accessToken;
  product = await prisma.product.create({ data: payload({ name: 'Основной тестовый товар' }) });
});
afterAll(async () => {
  await prisma.$disconnect();
});
test('Health checks a real PostgreSQL connection and headers', async () => {
  const r = await api.get('/api/health');
  expect(r.status).toBe(200);
  expect(r.body.status).toBe('ok');
  expect(r.headers['x-content-type-options']).toBe('nosniff');
  expect(r.headers['x-powered-by']).toBeUndefined();
});
test('Browser receives a real storefront', async () => {
  const r = await api.get('/');
  expect(r.status).toBe(200);
  expect(r.text).toContain('app.js');
});
test('Registration stores a hash and returns safe user fields', async () => {
  const row = await prisma.user.findUnique({ where: { id: user.id } });
  expect(row.passwordHash).toMatch(/^\$argon2id\$/);
  expect(user.passwordHash).toBeUndefined();
  expect(user.role).toBe('user');
});
test('Email normalization prevents duplicate accounts', async () => {
  const r = await api
    .post('/api/auth/register')
    .send({ name: 'Другой', email: 'USER@example.test', password });
  expect(r.status).toBe(409);
});
test('Public registration rejects admin injection', async () =>
  expect(
    (
      await api
        .post('/api/auth/register')
        .send({ name: 'Попытка', email: 'role@example.test', password, role: 'admin' })
    ).status,
  ).toBe(400));
test('Short passwords are rejected', async () =>
  expect(
    (
      await api
        .post('/api/auth/register')
        .send({ name: 'Имя', email: 'short@example.test', password: '123' })
    ).status,
  ).toBe(400));
test('Wrong credentials return 401', async () =>
  expect(
    (await api.post('/api/auth/login').send({ email: user.email, password: 'WrongPassword' }))
      .status,
  ).toBe(401));
test('Authenticated profile does not disclose hashes', async () => {
  const r = await api.get('/api/auth/me').set(bearer(token));
  expect(r.status).toBe(200);
  expect(r.body.data.id).toBe(user.id);
  expect(r.body.data.passwordHash).toBeUndefined();
});
test('Missing JWT returns 401', async () =>
  expect((await api.get('/api/orders')).status).toBe(401));
test('Invalid JWT returns 401', async () =>
  expect((await api.get('/api/orders').set(bearer('invalid'))).status).toBe(401));
test('Expired signed JWT returns 401', async () => {
  const t = jwt.sign({}, env.JWT_SECRET, {
    subject: user.id,
    jwtid: randomUUID(),
    expiresIn: -1,
    issuer: 'internet-shop-api',
    audience: 'shop-client',
  });
  expect((await api.get('/api/orders').set(bearer(t))).status).toBe(401);
});
test('User cannot create products', async () =>
  expect((await api.post('/api/admin/products').set(bearer(token)).send(payload())).status).toBe(
    403,
  ));
test('Admin can create a product with related category', async () => {
  const r = await api.post('/api/admin/products').set(bearer(adminToken)).send(payload());
  expect(r.status).toBe(201);
  expect(r.body.data.category.id).toBe(category.id);
  expect(r.body.data.imageUrl).toMatch(/^\/assets\//);
});
test('Public catalog supports search and category filter', async () => {
  const r = await api.get('/api/products?q=Основной&category=test');
  expect(r.status).toBe(200);
  expect(r.body.data).toHaveLength(1);
  expect(r.body.data[0].id).toBe(product.id);
});
test('Pagination count and items agree', async () => {
  const r = await api.get('/api/products?limit=1');
  expect(r.status).toBe(200);
  expect(r.body.data).toHaveLength(1);
  expect(r.body.pagination.total).toBeGreaterThan(1);
});
test('Price filters exclude higher prices', async () => {
  const r = await api.get('/api/products?max=1');
  expect(r.status).toBe(200);
  expect(r.body.data).toEqual([]);
  expect((await api.get('/api/products?max=-1')).status).toBe(400);
});
test('Price sorting is numeric', async () => {
  await prisma.product.create({ data: payload({ name: 'Дешёвый', priceCents: 199 }) });
  const r = await api.get('/api/products?sort=price_asc');
  expect(r.body.data[0].priceCents).toBe(199);
});
test('Unknown filters fail instead of silently widening results', async () =>
  expect((await api.get('/api/products?owner=anything')).status).toBe(400));
test('Invalid pagination returns 400', async () =>
  expect((await api.get('/api/products?limit=0')).status).toBe(400));
test('Public catalog cannot include inactive products', async () =>
  expect((await api.get('/api/products?all=1')).status).toBe(403));
test('Malformed product UUID returns 400', async () =>
  expect((await api.get('/api/products/bad')).status).toBe(400));
test('Missing product returns 404', async () =>
  expect((await api.get('/api/products/' + randomUUID())).status).toBe(404));
test('SQL-looking search remains data', async () => {
  const r = await api.get('/api/products').query({ q: "' OR 1=1 --" });
  expect(r.status).toBe(200);
  expect(r.body.data).toEqual([]);
});
test('PATCH persists changed product values', async () => {
  const r = await api
    .patch('/api/admin/products/' + product.id)
    .set(bearer(adminToken))
    .send({ stock: 51 });
  expect(r.status).toBe(200);
  expect((await prisma.product.findUnique({ where: { id: product.id } })).stock).toBe(51);
});
test('Empty PATCH returns 400', async () =>
  expect(
    (
      await api
        .patch('/api/admin/products/' + product.id)
        .set(bearer(adminToken))
        .send({})
    ).status,
  ).toBe(400));
test('Negative price cannot be saved', async () =>
  expect(
    (
      await api
        .post('/api/admin/products')
        .set(bearer(adminToken))
        .send(payload({ priceCents: -100 }))
    ).status,
  ).toBe(400));
test('Missing category returns 404', async () =>
  expect(
    (
      await api
        .post('/api/admin/products')
        .set(bearer(adminToken))
        .send(payload({ categoryId: randomUUID() }))
    ).status,
  ).toBe(404));
test('User cannot upload files', async () =>
  expect(
    (
      await api
        .post('/api/admin/images')
        .set(bearer(token))
        .attach('image', Buffer.from('test'), 'x.png')
    ).status,
  ).toBe(403));
test('Valid image is re-encoded, stored in PostgreSQL and served', async () => {
  const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#354ef4' } })
    .png()
    .toBuffer();
  const r = await api
    .post('/api/admin/images')
    .set(bearer(adminToken))
    .attach('image', png, { filename: '../../test.png', contentType: 'image/png' });
  expect(r.status).toBe(201);
  expect(r.body.data.filename).toMatch(/^[0-9a-f-]{36}\.webp$/);
  const img = await api.get(r.body.data.url);
  expect(img.status).toBe(200);
  expect(img.headers['content-type']).toContain('image/webp');
  expect(img.body.toString('ascii', 8, 12)).toBe('WEBP');
  expect(
    (
      await api
        .patch('/api/admin/products/' + product.id)
        .set(bearer(adminToken))
        .send({ imageId: r.body.data.id })
    ).status,
  ).toBe(200);
});
test('Spoofed image MIME is rejected', async () =>
  expect(
    (
      await api
        .post('/api/admin/images')
        .set(bearer(adminToken))
        .attach('image', Buffer.from('not PNG'), { filename: 'evil.png', contentType: 'image/png' })
    ).status,
  ).toBe(400));
test('SVG uploads are rejected', async () =>
  expect(
    (
      await api
        .post('/api/admin/images')
        .set(bearer(adminToken))
        .attach('image', Buffer.from('<svg/>'), { filename: 'x.svg', contentType: 'image/svg+xml' })
    ).status,
  ).toBe(400));
test('Oversized file returns 413', async () =>
  expect(
    (
      await api
        .post('/api/admin/images')
        .set(bearer(adminToken))
        .attach('image', Buffer.alloc(2 * 1024 * 1024 + 1), {
          filename: 'big.png',
          contentType: 'image/png',
        })
    ).status,
  ).toBe(413));
test('Missing upload returns 400', async () =>
  expect((await api.post('/api/admin/images').set(bearer(adminToken))).status).toBe(400));
test('Checkout uses server prices and decrements stock', async () => {
  const before = await prisma.product.findUnique({ where: { id: product.id } });
  const r = await api.post('/api/orders').set(bearer(token)).send(checkout(product, 2));
  expect(r.status).toBe(201);
  order = r.body.data;
  expect(order.totalCents).toBe(product.priceCents * 2);
  expect(order.items[0].name).toBe(product.name);
  expect((await prisma.product.findUnique({ where: { id: product.id } })).stock).toBe(
    before.stock - 2,
  );
});
test('Client cannot inject a checkout total', async () =>
  expect(
    (
      await api
        .post('/api/orders')
        .set(bearer(token))
        .send({ ...checkout(), totalCents: 1 })
    ).status,
  ).toBe(400));
test('Repeated checkout key does not duplicate order or decrement', async () => {
  const input = checkout();
  const first = await api.post('/api/orders').set(bearer(token)).send(input);
  const stock = (await prisma.product.findUnique({ where: { id: product.id } })).stock;
  const second = await api.post('/api/orders').set(bearer(token)).send(input);
  expect(first.status).toBe(201);
  expect(second.status).toBe(200);
  expect(second.body.data.id).toBe(first.body.data.id);
  expect((await prisma.product.findUnique({ where: { id: product.id } })).stock).toBe(stock);
});
test('Same key with a changed address is rejected', async () => {
  const input = checkout();
  await api.post('/api/orders').set(bearer(token)).send(input);
  expect(
    (
      await api
        .post('/api/orders')
        .set(bearer(token))
        .send({ ...input, address: 'Другой адрес' })
    ).status,
  ).toBe(409);
});
test('Insufficient stock does not create order', async () => {
  const r = await api.post('/api/orders').set(bearer(token)).send(checkout(product, 99));
  expect(r.status).toBe(409);
});
test('Only one simultaneous buyer obtains last item', async () => {
  const p = await prisma.product.create({ data: payload({ stock: 1 }) });
  const results = await Promise.all([
    api.post('/api/orders').set(bearer(token)).send(checkout(p)),
    api.post('/api/orders').set(bearer(token)).send(checkout(p)),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  expect((await prisma.product.findUnique({ where: { id: p.id } })).stock).toBe(0);
});
test('Failure on second cart line rolls back earlier decrement', async () => {
  const p = await prisma.product.create({ data: payload({ stock: 10 }) });
  const bad = await prisma.product.create({ data: payload({ stock: 0 }) });
  const input = checkout(p);
  input.items.push({ productId: bad.id, quantity: 1 });
  expect((await api.post('/api/orders').set(bearer(token)).send(input)).status).toBe(409);
  expect((await prisma.product.findUnique({ where: { id: p.id } })).stock).toBe(10);
});
test('Customer reads their saved orders', async () => {
  const r = await api.get('/api/orders').set(bearer(token));
  expect(r.status).toBe(200);
  expect(r.body.data.some((x) => x.id === order.id)).toBe(true);
});
test('Another customer cannot read an order', async () => {
  await api
    .post('/api/auth/register')
    .send({ name: 'Другой', email: 'other@example.test', password });
  const t = (await api.post('/api/auth/login').send({ email: 'other@example.test', password })).body
    .accessToken;
  expect((await api.get('/api/orders/' + order.id).set(bearer(t))).status).toBe(404);
  expect((await api.get('/api/orders').set(bearer(t))).body.data).toEqual([]);
});
test('Admin can read customer order', async () =>
  expect((await api.get('/api/orders/' + order.id).set(bearer(adminToken))).status).toBe(200));
test('Role claim in JWT cannot elevate database role', async () => {
  const { jti } = jwt.decode(token);
  const forged = jwt.sign({ role: 'admin' }, env.JWT_SECRET, {
    subject: user.id,
    jwtid: jti,
    expiresIn: '1h',
    issuer: 'internet-shop-api',
    audience: 'shop-client',
  });
  expect((await api.get('/api/admin/products').set(bearer(forged))).status).toBe(403);
});
test('Logout revokes the token on server', async () => {
  const t = (await api.post('/api/auth/login').send({ email: user.email, password })).body
    .accessToken;
  expect((await api.post('/api/auth/logout').set(bearer(t))).status).toBe(200);
  expect((await api.get('/api/auth/me').set(bearer(t))).status).toBe(401);
});
test('Soft deletion hides catalog product and preserves order snapshot', async () => {
  expect(
    (await api.delete('/api/admin/products/' + product.id).set(bearer(adminToken))).status,
  ).toBe(200);
  expect((await api.get('/api/products/' + product.id)).status).toBe(404);
  expect(
    (await api.get('/api/orders/' + order.id).set(bearer(token))).body.data.items[0].name,
  ).toBe(product.name);
});
test('Admin can restore a hidden product', async () => {
  expect(
    (
      await api
        .patch('/api/admin/products/' + product.id)
        .set(bearer(adminToken))
        .send({ active: true })
    ).status,
  ).toBe(200);
  expect((await api.get('/api/products/' + product.id)).status).toBe(200);
});
test('Disallowed CORS origin returns 403', async () =>
  expect((await api.get('/api/categories').set('Origin', 'https://untrusted.example')).status).toBe(
    403,
  ));
test('Allowed CORS origin receives matching header', async () => {
  const origin = env.CORS_ORIGINS.split(',')[0];
  const r = await api.get('/api/categories').set('Origin', origin);
  expect(r.status).toBe(200);
  expect(r.headers['access-control-allow-origin']).toBe(origin);
});
test('Auth rate limit returns structured 429', async () => {
  const limited = request(createApp({ authLimit: 1 }));
  await limited.post('/api/auth/login').send({ email: 'unknown@example.test', password: 'wrong' });
  const r = await limited
    .post('/api/auth/login')
    .send({ email: 'unknown@example.test', password: 'wrong' });
  expect(r.status).toBe(429);
  expect(r.body.error.status).toBe(429);
});
test('Malformed JSON has structured 400 response', async () => {
  const r = await api.post('/api/auth/login').set('Content-Type', 'application/json').send('{');
  expect(r.status).toBe(400);
  expect(r.body.error.status).toBe(400);
});
test('Unknown root route has structured 404 response', async () =>
  expect((await api.get('/missing')).status).toBe(404));
