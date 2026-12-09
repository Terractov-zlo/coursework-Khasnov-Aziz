import { mkdirSync, writeFileSync } from 'node:fs';
import { config } from 'dotenv';
config({ quiet: true });
const variables = {
  baseUrl: 'http://127.0.0.1:3100',
  userEmail: 'customer@example.test',
  userPassword: '',
  adminEmail: 'admin@example.test',
  adminPassword: '',
  userToken: '',
  adminToken: '',
  categoryId: '',
  demoProductId: '',
};
const item = [];
function add(name, method, path, status, token, body, save) {
  const request = { method, url: '{{baseUrl}}' + path, auth: { type: 'noauth' }, header: [] };
  if (token) request.header.push({ key: 'Authorization', value: `Bearer {{${token}}}` });
  if (body) {
    request.header.push({ key: 'Content-Type', value: 'application/json' });
    request.body = {
      mode: 'raw',
      raw: JSON.stringify(body, null, 2),
      options: { raw: { language: 'json' } },
    };
  }
  const exec = [`pm.test('HTTP ${status}', () => pm.response.to.have.status(${status}));`];
  if (save)
    exec.push(
      `if (pm.response.code === ${status}) pm.collectionVariables.set('${save.key}', ${save.value});`,
    );
  item.push({
    name: String(item.length + 1).padStart(2, '0') + '. ' + name,
    request,
    event: [{ listen: 'test', script: { type: 'text/javascript', exec } }],
  });
}
add('Готовность сервера и базы', 'GET', '/api/health', 200);
add('Каталог', 'GET', '/api/products', 200);
add('Заказы без токена: 401', 'GET', '/api/orders', 401);
add(
  'Вход покупателя',
  'POST',
  '/api/auth/login',
  200,
  null,
  { email: '{{userEmail}}', password: '{{userPassword}}' },
  { key: 'userToken', value: 'pm.response.json().accessToken' },
);
add('Покупателю запрещён admin: 403', 'GET', '/api/admin/products', 403, 'userToken');
add(
  'Вход администратора',
  'POST',
  '/api/auth/login',
  200,
  null,
  { email: '{{adminEmail}}', password: '{{adminPassword}}' },
  { key: 'adminToken', value: 'pm.response.json().accessToken' },
);
add('Категории: сохранить связанный id', 'GET', '/api/categories', 200, null, null, {
  key: 'categoryId',
  value: 'pm.response.json().data[0].id',
});
add(
  'Создать отдельный товар: 201',
  'POST',
  '/api/admin/products',
  201,
  'adminToken',
  {
    name: 'Демонстрация {{$timestamp}}',
    description: 'Отдельный товар для показа CRUD на защите.',
    priceCents: 125000,
    stock: 3,
    categoryId: '{{categoryId}}',
    illustration: 'notebook',
  },
  { key: 'demoProductId', value: 'pm.response.json().data.id' },
);
add('Прочитать товар с категорией: 200', 'GET', '/api/products/{{demoProductId}}', 200);
add('Изменить цену: 200', 'PATCH', '/api/admin/products/{{demoProductId}}', 200, 'adminToken', {
  priceCents: 149000,
});
add(
  'Скрыть демонстрационный товар: 200',
  'DELETE',
  '/api/admin/products/{{demoProductId}}',
  200,
  'adminToken',
);
add('Скрытый товар исчез из каталога: 404', 'GET', '/api/products/{{demoProductId}}', 404);
add('Выйти из admin', 'POST', '/api/auth/logout', 200, 'adminToken');
add('Прежний токен отозван: 401', 'GET', '/api/auth/me', 401, 'adminToken');
add('Выйти из user', 'POST', '/api/auth/logout', 200, 'userToken');
mkdirSync('docs', { recursive: true });
writeFileSync(
  'docs/demo.postman_collection.json',
  JSON.stringify(
    {
      info: {
        name: 'СВОЁ. Защита: 15 запросов по порядку',
        description:
          'Запускать сверху вниз. Пароли задаются только локально. CRUD использует отдельный demoProductId и не скрывает исходный ассортимент.',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
      },
      variable: Object.entries(variables).map(([key, value]) => ({ key, value })),
      item,
    },
    null,
    2,
  ),
);
if (process.env.SEED_ADMIN_PASSWORD && process.env.SEED_USER_PASSWORD) {
  mkdirSync('.local', { recursive: true });
  const local = {
    baseUrl: variables.baseUrl,
    userEmail: process.env.SEED_USER_EMAIL,
    userPassword: process.env.SEED_USER_PASSWORD,
    adminEmail: process.env.SEED_ADMIN_EMAIL,
    adminPassword: process.env.SEED_ADMIN_PASSWORD,
  };
  writeFileSync(
    '.local/shop-demo.postman_environment.json',
    JSON.stringify(
      {
        name: 'СВОЁ. Локальный показ',
        _postman_variable_scope: 'environment',
        values: Object.entries(local).map(([key, value]) => ({
          key,
          value,
          enabled: true,
          type: key.endsWith('Password') ? 'secret' : 'default',
        })),
      },
      null,
      2,
    ),
  );
}
console.log(
  'Created public demo collection; private environment is kept in .local when local seed credentials exist.',
);
