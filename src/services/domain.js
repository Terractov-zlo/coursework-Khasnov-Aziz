import { createHash } from 'node:crypto';
import { HttpError } from '../middleware/errors.js';
export function normalizeItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 50)
    throw new HttpError(400, 'В корзине должно быть от 1 до 50 позиций');
  const merged = new Map();
  for (const item of items) {
    if (
      !item ||
      typeof item.productId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        item.productId,
      ) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    )
      throw new HttpError(400, 'Неверная позиция корзины');
    const quantity = (merged.get(item.productId) || 0) + item.quantity;
    if (quantity > 99) throw new HttpError(400, 'Не более 99 единиц одного товара');
    merged.set(item.productId, quantity);
  }
  return [...merged]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, quantity]) => ({ productId, quantity }));
}
export function totalCents(items) {
  let total = 0;
  for (const item of items) {
    if (
      !Number.isInteger(item.priceCents) ||
      item.priceCents < 0 ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1
    )
      throw new HttpError(400, 'Неверная стоимость');
    total += item.priceCents * item.quantity;
    if (!Number.isSafeInteger(total) || total > 2000000000)
      throw new HttpError(400, 'Сумма заказа слишком велика');
  }
  return total;
}
export function orderFingerprint(input) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        items: normalizeItems(input.items),
        recipient: input.recipient.trim(),
        phone: input.phone.trim(),
        address: input.address.trim(),
      }),
    )
    .digest('hex');
}
export function stockMessage(name) {
  return `Недостаточно товара «${name}». Обновите корзину.`;
}
