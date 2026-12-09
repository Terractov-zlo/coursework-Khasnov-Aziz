import 'dotenv/config';
import { z } from 'zod';
import { prisma } from '../src/config/db.js';
import { hashPassword } from '../src/services/auth.js';
export const seedProducts=[
  ['Тихий звук','Беспроводные наушники с мягкими амбушюрами и активным шумоподавлением. До 32 часов музыки без подзарядки.',2490000,18,'audio','headphones'],
  ['Клавиши 75','Компактная механическая клавиатура с тихими переключателями и алюминиевым корпусом. Подключение по USB-C и Bluetooth.',3290000,12,'workspace','keyboard'],
  ['Тёплый свет','Настольная лампа с регулировкой яркости и температуры света. Устойчивая металлическая подставка.',1590000,21,'workspace','lamp'],
  ['Звук рядом','Портативная акустическая колонка с защитой от брызг. Чистый звук и до 12 часов автономной работы.',1890000,15,'audio','speaker'],
  ['Точный клик','Лёгкая беспроводная мышь с бесшумными кнопками. Подходит для долгой работы и небольших поездок.',990000,30,'workspace','mouse'],
  ['На своём месте','Алюминиевая подставка для ноутбука. Приподнимает экран и складывается для перевозки.',1290000,16,'workspace','stand'],
  ['Новые мысли','Блокнот формата A5 в тканевой обложке. 192 страницы плотной бумаги для планов и идей.',390000,40,'everyday','notebook'],
  ['Вода с собой','Стальная термобутылка объёмом 500 мл. Сохраняет температуру напитка и герметично закрывается.',690000,25,'everyday','bottle'],
];
try {
  const cfg=z.object({SEED_ADMIN_EMAIL:z.email().transform(s=>s.toLowerCase()),SEED_ADMIN_PASSWORD:z.string().min(10),SEED_USER_EMAIL:z.email().transform(s=>s.toLowerCase()),SEED_USER_PASSWORD:z.string().min(10)}).parse(process.env);
  if(cfg.SEED_ADMIN_EMAIL===cfg.SEED_USER_EMAIL)throw new Error('Seed emails must differ');
  const accounts=[{email:cfg.SEED_ADMIN_EMAIL,password:cfg.SEED_ADMIN_PASSWORD,name:'Администратор',role:'admin'},{email:cfg.SEED_USER_EMAIL,password:cfg.SEED_USER_PASSWORD,name:'Покупатель',role:'user'}];
  const hashes=await Promise.all(accounts.map(a=>hashPassword(a.password)));
  await prisma.$transaction(async db=>{
    for(const [index,a] of accounts.entries()){
      const existing=await db.user.findUnique({where:{email:a.email}});
      if(existing&&existing.role!==a.role)throw new Error('Existing account has incompatible role');
      if(!existing)await db.user.create({data:{email:a.email,name:a.name,role:a.role,passwordHash:hashes[index]}});
    }
    for(const [slug,name] of [['audio','Звук'],['workspace','Рабочее место'],['everyday','Каждый день']])await db.category.upsert({where:{slug},create:{slug,name},update:{}});
    for(const [name,description,priceCents,stock,slug,illustration] of seedProducts){
      const category=await db.category.findUnique({where:{slug}});
      if(!await db.product.findFirst({where:{name}}))await db.product.create({data:{name,description,priceCents,stock,categoryId:category.id,illustration}});
    }
  });
  console.log('Учебные аккаунты, 3 категории и 8 товаров подготовлены.');
} finally {await prisma.$disconnect();}
