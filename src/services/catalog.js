import { prisma } from '../config/db.js';
import { catalogQuery } from '../middleware/validate.js';
import { HttpError } from '../middleware/errors.js';
const include = { category: true };
export const presentProduct = (p) => ({
  ...p,
  imageUrl: p.imageId ? `/api/images/${p.imageId}` : `/assets/${p.illustration}.svg`,
});
export async function listProducts(query, admin = false) {
  const { q, category, sort, min, max, page, limit, all } = catalogQuery.parse(query);
  if (all && !admin) throw new HttpError(403, 'Просмотр скрытых товаров доступен администратору');
  const where = {
    ...(!all ? { active: true } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(category ? { category: { slug: category } } : {}),
    ...(min !== undefined || max !== undefined
      ? {
          priceCents: {
            ...(min !== undefined ? { gte: min } : {}),
            ...(max !== undefined ? { lte: max } : {}),
          },
        }
      : {}),
  };
  const orderBy =
    sort === 'price_asc'
      ? [{ priceCents: 'asc' }, { id: 'asc' }]
      : sort === 'price_desc'
        ? [{ priceCents: 'desc' }, { id: 'asc' }]
        : sort === 'name'
          ? [{ name: 'asc' }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'asc' }];
  const [data, total] = await prisma.$transaction(
    [
      prisma.product.findMany({ where, include, orderBy, skip: (page - 1) * limit, take: limit }),
      prisma.product.count({ where }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  return {
    data: data.map(presentProduct),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}
export async function getProduct(id, admin = false) {
  const p = await prisma.product.findFirst({
    where: { id, ...(!admin ? { active: true } : {}) },
    include,
  });
  if (!p) throw new HttpError(404, 'Товар не найден');
  return presentProduct(p);
}
export async function categories() {
  return prisma.category.findMany({ orderBy: { name: 'asc' } });
}
async function checkRelations(data) {
  if (data.categoryId && !(await prisma.category.findUnique({ where: { id: data.categoryId } })))
    throw new HttpError(404, 'Категория не найдена');
  if (
    data.imageId &&
    !(await prisma.imageAsset.findUnique({ where: { id: data.imageId }, select: { id: true } }))
  )
    throw new HttpError(404, 'Изображение не найдено');
}
export async function createProduct(data) {
  await checkRelations(data);
  return presentProduct(await prisma.product.create({ data, include }));
}
export async function updateProduct(id, data) {
  await getProduct(id, true);
  await checkRelations(data);
  return presentProduct(await prisma.product.update({ where: { id }, data, include }));
}
export async function deleteProduct(id) {
  await getProduct(id, true);
  await prisma.product.update({ where: { id }, data: { active: false } });
  return { deleted: true };
}
