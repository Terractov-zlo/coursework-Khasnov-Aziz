import 'dotenv/config';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { prisma } from '../src/config/db.js';
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3100';
const executablePath = [
  process.env.BROWSER_EXECUTABLE,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const run = randomUUID().slice(0, 8),
  email = `browser-${run}@example.test`,
  password = 'BrowserTestPassword-' + run;
const records = [],
  errors = [];
let fixtureId, imageId;
page.on('pageerror', (e) => errors.push(e.message));
mkdirSync('docs/screenshots', { recursive: true });
const shot = async (name, p = page) => {
  await p.screenshot({ path: `docs/screenshots/${name}.png`, fullPage: true });
  records.push({ name, action: 'screenshot' });
};
try {
  await page.goto(base);
  await page.locator('.product-card').first().waitFor();
  assert.equal(await page.locator('.product-card').count(), 8);
  records.push({ action: 'catalog', passed: true });
  await shot('01-catalog');
  await page.getByRole('button', { name: 'Звук', exact: true }).click();
  await page.waitForFunction(() =>
    document.querySelector('.catalog-count')?.textContent.includes('2'),
  );
  assert.equal(await page.locator('.product-card').count(), 2);
  records.push({ action: 'category-filter', passed: true });
  await page.getByRole('button', { name: 'Все товары', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.product-card').length === 8);
  await page.locator('input[name=q]').fill('Тихий');
  await page.locator('#filters button').click();
  await page.waitForFunction(() => document.querySelectorAll('.product-card').length === 1);
  records.push({ action: 'search', passed: true });
  await page.locator('.product-picture').first().click();
  await page.locator('.detail-info').waitFor();
  await shot('03-product');
  await page.getByRole('button', { name: 'Добавить в корзину', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.count')?.textContent === '1');
  await page.locator('.cart-link').click();
  await page.locator('.cart-row').waitFor();
  await shot('04-cart');
  records.push({ action: 'cart', passed: true });
  await page.getByRole('link', { name: 'Оформить заказ', exact: true }).click();
  await page.locator('#auth-form').waitFor();
  await page.getByRole('link', { name: 'Зарегистрироваться', exact: true }).click();
  await page.getByLabel('Имя', { exact: true }).fill('Учебный покупатель');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await page.locator('#checkout-form').waitFor();
  records.push({ action: 'registration-and-login', passed: true });
  await page.getByLabel('Телефон', { exact: true }).fill('+77000000000');
  await page.getByLabel('Адрес', { exact: true }).fill('Учебный город, Тестовая улица, 1');
  await shot('05-checkout');
  await page.getByRole('button', { name: 'Подтвердить заказ', exact: true }).click();
  await page.locator('.order-card').waitFor();
  assert.match(await page.locator('.order-card').textContent(), /Тихий звук/);
  await shot('06-orders');
  records.push({ action: 'checkout-and-orders', passed: true });
  await page.getByRole('button', { name: 'Выйти', exact: true }).click();
  await page.getByRole('link', { name: 'Войти', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('shop_token')), null);
  records.push({ action: 'logout', passed: true });
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const mp = await mobile.newPage();
  await mp.goto(base);
  await mp.locator('.product-card').first().waitFor();
  assert.equal(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shot('02-mobile', mp);
  await mobile.close();
  records.push({ action: 'mobile-layout', passed: true });
  await page.getByRole('link', { name: 'Войти', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill(process.env.SEED_ADMIN_EMAIL);
  await page.getByLabel('Пароль', { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('link', { name: 'Управление', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Управление', exact: true }).click();
  await page.locator('.admin-table').waitFor();
  await shot('07-admin');
  await page.getByRole('button', { name: 'Добавить товар', exact: true }).click();
  await page.getByLabel('Название', { exact: true }).fill('Браузерный тест ' + run);
  await page
    .getByLabel('Описание', { exact: true })
    .fill('Учебный товар для проверки формы администратора');
  await page.getByLabel('Цена, ₸', { exact: true }).fill('1234.56');
  await page.getByLabel('Остаток, шт.', { exact: true }).fill('4');
  const png = await sharp({ create: { width: 24, height: 24, channels: 3, background: '#354ef4' } })
    .png()
    .toBuffer();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/admin/products') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Сохранить товар', exact: true }).click();
  const response = await created;
  assert.equal(response.status(), 201);
  const product = (await response.json()).data;
  fixtureId = product.id;
  imageId = product.imageId;
  await page
    .locator('tr')
    .filter({ hasText: 'Браузерный тест ' + run })
    .waitFor();
  records.push({ action: 'admin-create-and-upload', passed: true });
  const row = page.locator('tr').filter({ hasText: 'Браузерный тест ' + run });
  await row.getByRole('button', { name: 'Изменить', exact: true }).click();
  await page.getByLabel('Цена, ₸', { exact: true }).fill('1500');
  await page.getByRole('button', { name: 'Сохранить товар', exact: true }).click();
  await page.locator('#product-dialog').waitFor({ state: 'hidden' });
  records.push({ action: 'admin-edit', passed: true });
  page.once('dialog', (d) => d.accept());
  await page
    .locator('tr')
    .filter({ hasText: 'Браузерный тест ' + run })
    .getByRole('button', { name: 'Скрыть', exact: true })
    .click();
  await page.waitForFunction(
    (name) =>
      [...document.querySelectorAll('tr')].some(
        (r) => r.textContent.includes(name) && r.textContent.includes('Скрыт'),
      ),
    'Браузерный тест ' + run,
  );
  records.push({ action: 'admin-delete', passed: true });
  await page.getByRole('button', { name: 'Выйти', exact: true }).click();
  assert.deepEqual(errors, []);
  writeFileSync(
    'docs/browser-results.json',
    JSON.stringify(
      { executedAt: new Date().toISOString(), base, passed: true, records, consoleErrors: errors },
      null,
      2,
    ),
  );
  console.log(
    `Browser checks passed: ${records.filter((r) => r.passed).length}; screenshots: ${records.filter((r) => r.name).length}`,
  );
} catch (e) {
  await page.screenshot({ path: '.local/browser-failure.png', fullPage: true });
  writeFileSync(
    'docs/browser-results.json',
    JSON.stringify({ passed: false, error: e.message, records, consoleErrors: errors }, null, 2),
  );
  throw e;
} finally {
  await browser.close();
  const customer = await prisma.user.findUnique({ where: { email } });
  if (customer)
    await prisma.$transaction(async (db) => {
      const orders = await db.order.findMany({
        where: { userId: customer.id },
        include: { items: true },
      });
      for (const order of orders)
        for (const item of order.items)
          await db.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
      await db.order.deleteMany({ where: { userId: customer.id } });
      await db.user.delete({ where: { id: customer.id } });
    });
  if (fixtureId) await prisma.product.delete({ where: { id: fixtureId } });
  if (imageId) await prisma.imageAsset.delete({ where: { id: imageId } });
  await prisma.$disconnect();
}
