import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { routes } from './routes/api.js';
import { errorHandler, HttpError } from './middleware/errors.js';
export function createApp({ authLimit = 20, apiLimit = 600 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY === '1' ? 1 : false);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  );
  const origins = env.CORS_ORIGINS.split(',').map((x) => x.trim());
  app.use(
    cors({
      origin(origin, done) {
        if (!origin || origins.includes(origin)) done(null, true);
        else done(new HttpError(403, 'Этот источник запросов не разрешён'));
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: '64kb' }));
  const handler = (req, res) =>
    res
      .status(429)
      .json({ error: { status: 429, message: 'Слишком много запросов. Повторите позже.' } });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: authLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler,
  });
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: apiLimit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler,
    }),
    routes(authLimiter),
  );
  const publicPath = fileURLToPath(new URL('../public/', import.meta.url));
  app.use(
    express.static(publicPath, {
      index: 'index.html',
      maxAge: env.NODE_ENV === 'production' ? '1h' : 0,
    }),
  );
  app.use((req, res) =>
    res.status(404).json({ error: { status: 404, message: 'Маршрут не найден' } }),
  );
  app.use(errorHandler);
  return app;
}
export const app = createApp();
