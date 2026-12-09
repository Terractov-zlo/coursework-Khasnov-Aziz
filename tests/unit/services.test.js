import { describe, test, expect } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { normalizeItems, totalCents, orderFingerprint } from '../../src/services/domain.js';
import { hashPassword, verifyPassword } from '../../src/services/auth.js';
import { prepareImage } from '../../src/services/images.js';
const id = randomUUID(),
  other = randomUUID();
const checkout = (items) => ({
  items,
  recipient: 'Покупатель',
  phone: '+77000000000',
  address: 'Учебный адрес',
});
describe('Cart and order services', () => {
  test('Repeated product rows become one line without losing quantity', () =>
    expect(
      normalizeItems([
        { productId: id, quantity: 2 },
        { productId: id, quantity: 3 },
      ]),
    ).toEqual([{ productId: id, quantity: 5 }]));
  test('Empty checkout is rejected', () => expect(() => normalizeItems([])).toThrow());
  test('Negative quantity cannot increase inventory', () =>
    expect(() => normalizeItems([{ productId: id, quantity: -1 }])).toThrow());
  test('Fractional quantity is rejected', () =>
    expect(() => normalizeItems([{ productId: id, quantity: 1.5 }])).toThrow());
  test('Invalid product identifier is rejected', () =>
    expect(() => normalizeItems([{ productId: 'bad', quantity: 1 }])).toThrow());
  test('Merged quantity cannot bypass 99-item limit', () =>
    expect(() =>
      normalizeItems([
        { productId: id, quantity: 60 },
        { productId: id, quantity: 50 },
      ]),
    ).toThrow());
  test('Integer money preserves exact kopecks', () =>
    expect(
      totalCents([
        { priceCents: 101, quantity: 3 },
        { priceCents: 299, quantity: 2 },
      ]),
    ).toBe(901));
  test('Order total above database integer bound is rejected', () =>
    expect(() => totalCents([{ priceCents: 100000000, quantity: 99 }])).toThrow());
  test('Negative stored price is rejected', () =>
    expect(() => totalCents([{ priceCents: -1, quantity: 1 }])).toThrow());
  test('Same checkout has same fingerprint regardless of cart order', () =>
    expect(
      orderFingerprint(
        checkout([
          { productId: id, quantity: 1 },
          { productId: other, quantity: 2 },
        ]),
      ),
    ).toBe(
      orderFingerprint(
        checkout([
          { productId: other, quantity: 2 },
          { productId: id, quantity: 1 },
        ]),
      ),
    ));
  test('Changed address is a different checkout', () => {
    const a = checkout([{ productId: id, quantity: 1 }]);
    expect(orderFingerprint(a)).not.toBe(orderFingerprint({ ...a, address: 'Другой адрес' }));
  });
  test('Changed quantity is a different checkout', () =>
    expect(orderFingerprint(checkout([{ productId: id, quantity: 1 }]))).not.toBe(
      orderFingerprint(checkout([{ productId: id, quantity: 2 }])),
    ));
});
describe('Password services', () => {
  test('Stored representation uses Argon2id, never plain password', async () => {
    const hash = await hashPassword('SafeTestPassword-123');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain('SafeTestPassword');
  });
  test('Correct password verifies', async () =>
    expect(
      await verifyPassword(await hashPassword('SafeTestPassword-123'), 'SafeTestPassword-123'),
    ).toBe(true));
  test('Wrong password fails', async () =>
    expect(
      await verifyPassword(await hashPassword('SafeTestPassword-123'), 'AnotherPassword-123'),
    ).toBe(false));
  test('Independent salts produce different hashes', async () =>
    expect(await hashPassword('SafeTestPassword-123')).not.toBe(
      await hashPassword('SafeTestPassword-123'),
    ));
});
describe('Image service', () => {
  test('Real PNG is re-encoded into safe WebP and random filename', async () => {
    const buffer = await sharp({
      create: { width: 8, height: 6, channels: 3, background: '#354ef4' },
    })
      .png()
      .toBuffer();
    const result = await prepareImage({
      buffer,
      mimetype: 'image/png',
      originalname: '../../unsafe.png',
    });
    expect(result.filename).toMatch(/^[0-9a-f-]{36}\.webp$/);
    expect(result.mime).toBe('image/webp');
    expect(result.width).toBe(8);
    expect(result.bytes.toString('ascii', 8, 12)).toBe('WEBP');
  });
  test('MIME type does not allow disguised text', async () =>
    expect(
      prepareImage({ buffer: Buffer.from('not an image'), mimetype: 'image/png' }),
    ).rejects.toThrow());
  test('SVG with active content is rejected', async () =>
    expect(
      prepareImage({ buffer: Buffer.from('<svg/>'), mimetype: 'image/svg+xml' }),
    ).rejects.toThrow());
  test('Files over 2 MB are rejected before decoding', async () =>
    expect(
      prepareImage({ buffer: Buffer.alloc(2 * 1024 * 1024 + 1), mimetype: 'image/jpeg' }),
    ).rejects.toThrow());
  test('Missing image has a useful validation error', async () =>
    expect(prepareImage()).rejects.toThrow('Выберите изображение'));
});
