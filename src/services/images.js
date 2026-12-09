import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { prisma } from '../config/db.js';
import { HttpError } from '../middleware/errors.js';
export async function prepareImage(file) {
  if (!file) throw new HttpError(400, 'Выберите изображение');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype))
    throw new HttpError(400, 'Разрешены JPEG, PNG и WebP');
  if (file.buffer.length > 2 * 1024 * 1024) throw new HttpError(413, 'Изображение не больше 2 МБ');
  try {
    const image = sharp(file.buffer, { limitInputPixels: 16000000, animated: false });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || meta.pages > 1)
      throw new Error('Unsupported format');
    const { data, info } = await image
      .rotate()
      .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return {
      filename: randomUUID() + '.webp',
      mime: 'image/webp',
      bytes: data,
      width: info.width,
      height: info.height,
    };
  } catch {
    throw new HttpError(400, 'Файл не является допустимым изображением');
  }
}
export async function saveImage(file) {
  const data = await prepareImage(file);
  const image = await prisma.imageAsset.create({
    data,
    select: { id: true, filename: true, width: true, height: true },
  });
  return { ...image, url: `/api/images/${image.id}` };
}
export async function getImage(id) {
  const image = await prisma.imageAsset.findUnique({ where: { id } });
  if (!image) throw new HttpError(404, 'Изображение не найдено');
  return image;
}
