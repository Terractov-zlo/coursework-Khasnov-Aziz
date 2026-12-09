import { prisma } from '../config/db.js';
import { HttpError } from '../middleware/errors.js';
import { normalizeItems, totalCents, orderFingerprint, stockMessage } from './domain.js';
const include = { items: true };
export async function createOrder(input, user) {
  const items = normalizeItems(input.items),
    fingerprint = orderFingerprint(input);
  const where = { userId_clientKey: { userId: user.id, clientKey: input.clientKey } };
  function reuse(order) {
    if (order.fingerprint !== fingerprint)
      throw new HttpError(409, 'Ключ заказа уже использован с другими данными');
    return { order, created: false };
  }
  try {
    return await prisma.$transaction(
      async (db) => {
        const existing = await db.order.findUnique({ where, include });
        if (existing) return reuse(existing);
        const lines = [];
        for (const item of items) {
          const product = await db.product.findFirst({
            where: { id: item.productId, active: true },
          });
          if (!product) throw new HttpError(404, 'Товар не найден или снят с продажи');
          const changed = await db.product.updateMany({
            where: { id: product.id, active: true, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (changed.count !== 1) throw new HttpError(409, stockMessage(product.name));
          lines.push({
            productId: product.id,
            name: product.name,
            priceCents: product.priceCents,
            quantity: item.quantity,
          });
        }
        const order = await db.order.create({
          data: {
            userId: user.id,
            clientKey: input.clientKey,
            fingerprint,
            recipient: input.recipient,
            phone: input.phone,
            address: input.address,
            totalCents: totalCents(lines),
            items: { create: lines },
          },
          include,
        });
        return { order, created: true };
      },
      { timeout: 15000 },
    );
  } catch (err) {
    if (err.code === 'P2002') {
      const existing = await prisma.order.findUnique({ where, include });
      if (existing) return reuse(existing);
    }
    throw err;
  }
}
export async function listOrders(user) {
  return prisma.order.findMany({
    where: user.role === 'admin' ? {} : { userId: user.id },
    include,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}
export async function getOrder(id, user) {
  const order = await prisma.order.findFirst({
    where: { id, ...(user.role === 'admin' ? {} : { userId: user.id }) },
    include,
  });
  if (!order) throw new HttpError(404, 'Заказ не найден');
  return order;
}
