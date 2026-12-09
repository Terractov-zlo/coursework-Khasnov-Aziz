import * as auth from '../services/auth.js';
import * as catalog from '../services/catalog.js';
import * as orders from '../services/orders.js';
import * as images from '../services/images.js';
import { prisma } from '../config/db.js';
export const health = async (req, res) => {
  await prisma.$queryRawUnsafe('SELECT 1');
  res.json({ status: 'ok', service: 'internet-shop-api' });
};
export const register = async (req, res) =>
  res.status(201).json({ data: await auth.register(req.input) });
export const login = async (req, res) => res.json(await auth.login(req.input));
export const logout = async (req, res) => {
  await auth.logout(req.sessionId);
  res.json({ data: { loggedOut: true } });
};
export const categories = async (req, res) => res.json({ data: await catalog.categories() });
export const products = async (req, res) =>
  res.json(await catalog.listProducts(req.query, req.user?.role === 'admin'));
export const product = async (req, res) =>
  res.json({ data: await catalog.getProduct(req.params.id, req.user?.role === 'admin') });
export const createProduct = async (req, res) =>
  res.status(201).json({ data: await catalog.createProduct(req.input) });
export const updateProduct = async (req, res) =>
  res.json({ data: await catalog.updateProduct(req.params.id, req.input) });
export const deleteProduct = async (req, res) =>
  res.json({ data: await catalog.deleteProduct(req.params.id) });
export const createOrder = async (req, res) => {
  const result = await orders.createOrder(req.input, req.user);
  res.status(result.created ? 201 : 200).json({ data: result.order });
};
export const listOrders = async (req, res) => res.json({ data: await orders.listOrders(req.user) });
export const order = async (req, res) =>
  res.json({ data: await orders.getOrder(req.params.id, req.user) });
export const upload = async (req, res) =>
  res.status(201).json({ data: await images.saveImage(req.file) });
export const image = async (req, res) => {
  const image = await images.getImage(req.params.id);
  res
    .set({
      'Content-Type': image.mime,
      'Content-Disposition': `inline; filename="${image.filename}"`,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    })
    .send(Buffer.from(image.bytes));
};
