import { currentSession } from '../services/auth.js';
import { HttpError } from './errors.js';
export async function requireAuth(req, res, next) {
  const match = /^Bearer ([^ ]+)$/i.exec(req.headers.authorization || '');
  if (!match) throw new HttpError(401, 'Требуется вход в аккаунт');
  const session = await currentSession(match[1]);
  req.user = session.user;
  req.sessionId = session.id;
  next();
}
export const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) throw new HttpError(403, 'Недостаточно прав');
  next();
};
