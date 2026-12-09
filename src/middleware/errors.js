import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let status = err.status || 500;
  let message = err.message;
  if (err instanceof ZodError) {
    status = 400;
    message = 'Некорректные входные данные';
  }
  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некорректный JSON';
  }
  if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Слишком большой запрос';
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    message = 'Изображение не больше 2 МБ';
  }
  if (err.name === 'MulterError' && err.code !== 'LIMIT_FILE_SIZE') {
    status = 400;
    message = 'Некорректная загрузка изображения';
  }
  if (err.code === 'P2002') {
    status = 409;
    message = 'Запись с такими уникальными полями уже существует';
  }
  if (err.code === 'P2003') {
    status = 409;
    message = 'Операция нарушает связи данных';
  }
  if (err.code === 'P2025') {
    status = 404;
    message = 'Запись не найдена';
  }
  if (status >= 500) {
    message = 'Внутренняя ошибка сервера';
    console.error('[server error]', err.code || err.name);
  }
  res
    .status(status)
    .json({
      error: {
        status,
        message,
        ...(err instanceof ZodError
          ? { fields: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) }
          : {}),
      },
    });
}
