import { z } from 'zod';
const text = (max) => z.string().trim().min(1).max(max);
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const uuid = z.uuid();
export const schemas = {
  register: z.strictObject({ name: text(100), email, password: z.string().min(10).max(128) }),
  login: z.strictObject({ email, password: z.string().min(1).max(128) }),
  product: z.strictObject({
    name: text(140),
    description: text(3000),
    priceCents: z.number().int().min(1).max(100000000),
    stock: z.number().int().min(0).max(100000),
    categoryId: uuid,
    imageId: uuid.nullable().optional(),
    illustration: z
      .enum(['headphones', 'keyboard', 'lamp', 'speaker', 'mouse', 'stand', 'notebook', 'bottle'])
      .default('headphones'),
  }),
  productPatch: z
    .strictObject({
      name: text(140).optional(),
      description: text(3000).optional(),
      priceCents: z.number().int().min(1).max(100000000).optional(),
      stock: z.number().int().min(0).max(100000).optional(),
      categoryId: uuid.optional(),
      imageId: uuid.nullable().optional(),
      active: z.boolean().optional(),
    })
    .refine((o) => Object.keys(o).length > 0, 'Укажите изменения'),
  order: z.strictObject({
    clientKey: uuid,
    recipient: text(100),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[\d ()-]{7,25}$/),
    address: text(500),
    items: z
      .array(z.strictObject({ productId: uuid, quantity: z.number().int().min(1).max(99) }))
      .min(1)
      .max(50),
  }),
};
export const catalogQuery = z
  .strictObject({
    q: z.string().trim().max(100).optional(),
    category: z.string().max(60).optional(),
    sort: z.enum(['new', 'price_asc', 'price_desc', 'name']).default('new'),
    min: z.coerce.number().int().min(0).optional(),
    max: z.coerce.number().int().min(0).max(100000000).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(60).default(12),
    all: z.enum(['1']).optional(),
  })
  .refine(
    (o) => o.min === undefined || o.max === undefined || o.min <= o.max,
    'Неверный диапазон цены',
  );
export const validate = (schema) => (req, res, next) => {
  req.input = schema.parse(req.body);
  next();
};
export const validateId = (req, res, next) => {
  uuid.parse(req.params.id);
  next();
};
