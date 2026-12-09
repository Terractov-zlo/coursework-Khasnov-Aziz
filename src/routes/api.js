import { Router } from 'express';
import multer from 'multer';
import * as c from '../controllers/api.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateId, schemas } from '../middleware/validate.js';
export function routes(authLimiter) {
  const api = Router();
  api.get('/health', c.health);
  api.post('/auth/register', authLimiter, validate(schemas.register), c.register);
  api.post('/auth/login', authLimiter, validate(schemas.login), c.login);
  api.get('/categories', c.categories);
  api.get('/products', c.products);
  api.get('/products/:id', validateId, c.product);
  api.get('/images/:id', validateId, c.image);
  api.use(requireAuth);
  api.get('/auth/me', (req, res) => res.json({ data: req.user }));
  api.post('/auth/logout', c.logout);
  api.get('/orders', c.listOrders);
  api.get('/orders/:id', validateId, c.order);
  api.post('/orders', validate(schemas.order), c.createOrder);
  api.use('/admin', requireRole('admin'));
  api.get('/admin/products', c.products);
  api.get('/admin/products/:id', validateId, c.product);
  api.post('/admin/products', validate(schemas.product), c.createProduct);
  api.patch('/admin/products/:id', validateId, validate(schemas.productPatch), c.updateProduct);
  api.delete('/admin/products/:id', validateId, c.deleteProduct);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
  });
  api.post('/admin/images', upload.single('image'), c.upload);
  return api;
}
