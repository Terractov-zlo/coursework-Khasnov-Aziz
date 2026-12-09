import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';
export const publicUser = { id: true, email: true, name: true, role: true };
export const hashPassword = (password) =>
  argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (hash, password) => argon2.verify(hash, password);
export async function register(input) {
  const { password, ...data } = input;
  return prisma.user.create({
    data: { ...data, role: 'user', passwordHash: await hashPassword(password) },
    select: publicUser,
  });
}
export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(user.passwordHash, password)))
    throw new HttpError(401, 'Неверный email или пароль');
  const id = randomUUID();
  await prisma.session.create({
    data: { id, userId: user.id, expiresAt: new Date(Date.now() + 3600000) },
  });
  const accessToken = jwt.sign({}, env.JWT_SECRET, {
    subject: user.id,
    jwtid: id,
    expiresIn: '1h',
    algorithm: 'HS256',
    issuer: 'internet-shop-api',
    audience: 'shop-client',
  });
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: 3600,
    user: Object.fromEntries(Object.keys(publicUser).map((key) => [key, user[key]])),
  };
}
export async function currentSession(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'internet-shop-api',
      audience: 'shop-client',
    });
  } catch {
    throw new HttpError(401, 'Войдите в аккаунт заново');
  }
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (
    !uuid.test(payload.sub || '') ||
    !uuid.test(payload.jti || '') ||
    !Number.isInteger(payload.exp) ||
    !Number.isInteger(payload.iat)
  )
    throw new HttpError(401, 'Некорректный токен');
  const session = await prisma.session.findUnique({
    where: { id: payload.jti },
    include: { user: { select: publicUser } },
  });
  if (!session || session.userId !== payload.sub || session.expiresAt <= new Date())
    throw new HttpError(401, 'Сеанс завершён');
  return { id: session.id, user: session.user };
}
export async function logout(id) {
  await prisma.session.deleteMany({ where: { id } });
}
