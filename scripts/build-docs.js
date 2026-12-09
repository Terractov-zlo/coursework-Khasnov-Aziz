import { readFileSync, writeFileSync } from 'node:fs';
const id = '11111111-1111-4111-8111-111111111111',
  cid = '22222222-2222-4222-8222-222222222222',
  pid = '33333333-3333-4333-8333-333333333333';
const user = { id, email: 'customer@example.test', name: 'Покупатель', role: 'user' };
const product = {
  id: pid,
  name: 'Тихий звук',
  description: 'Беспроводные наушники',
  priceCents: 2490000,
  stock: 18,
  categoryId: cid,
  category: { id: cid, name: 'Звук', slug: 'audio' },
  active: true,
  imageId: null,
  imageUrl: '/assets/headphones.svg',
  illustration: 'headphones',
  createdAt: '2026-12-09T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
};
const productBody = {
  name: product.name,
  description: product.description,
  priceCents: product.priceCents,
  stock: product.stock,
  categoryId: cid,
};
const orderBody = {
  clientKey: id,
  recipient: 'Учебный покупатель',
  phone: '+77000000000',
  address: 'Учебный адрес',
  items: [{ productId: pid, quantity: 1 }],
};
const order = {
  id,
  userId: id,
  status: 'NEW',
  totalCents: 2490000,
  recipient: orderBody.recipient,
  phone: orderBody.phone,
  address: orderBody.address,
  items: [{ productId: pid, name: product.name, quantity: 1, priceCents: 2490000 }],
  createdAt: product.createdAt,
};
const endpoints = [];
function add(
  method,
  url,
  purpose,
  access,
  body,
  response,
  status = 200,
  parameters = 'Нет',
  errors = '400, 401, 403, 404, 500',
) {
  endpoints.push({ method, url, purpose, access, body, response, status, parameters, errors });
}
add(
  'GET',
  '/api/health',
  'Готовность API и PostgreSQL',
  'guest / user / admin',
  null,
  { status: 'ok', service: 'internet-shop-api' },
  200,
  'Нет',
  '429, 500',
);
add(
  'POST',
  '/api/auth/register',
  'Регистрация покупателя',
  'guest / user / admin',
  { name: 'Покупатель', email: 'new@example.test', password: '<PASSWORD_MIN_10_CHARACTERS>' },
  { data: user },
  201,
  'Имя до 100, email до 254, пароль 10-128 символов; неизвестные поля запрещены',
  '400, 409, 429, 500',
);
add(
  'POST',
  '/api/auth/login',
  'Вход и создание сеанса',
  'guest / user / admin',
  { email: user.email, password: '<LOCAL_PASSWORD>' },
  { accessToken: '<JWT>', tokenType: 'Bearer', expiresIn: 3600, user },
  200,
  'Нормализованный email и пароль',
  '400, 401, 429, 500',
);
add('GET', '/api/auth/me', 'Текущий пользователь', 'user / admin', null, { data: user });
add('POST', '/api/auth/logout', 'Завершение сеанса и отзыв текущего JWT', 'user / admin', null, {
  data: { loggedOut: true },
});
add(
  'GET',
  '/api/categories',
  'Категории каталога',
  'guest / user / admin',
  null,
  { data: [product.category] },
  200,
  'Нет',
  '403 (CORS), 429, 500',
);
const filters =
  'Query: q до 100 символов; category — slug; sort: new / price_asc / price_desc / name; min,max — цена в тиынах; page 1-10000; limit 1-60 (по умолчанию 12). Неизвестные фильтры запрещены.';
add(
  'GET',
  '/api/products',
  'Каталог с поиском, фильтрами и пагинацией',
  'guest / user / admin',
  null,
  { data: [product], pagination: { page: 1, limit: 12, total: 1, pages: 1 } },
  200,
  filters,
  '400, 403, 429, 500',
);
add(
  'GET',
  '/api/products/:id',
  'Карточка активного товара и категория',
  'guest / user / admin',
  null,
  { data: product },
  200,
  'Path: UUID id',
  '400, 404, 429, 500',
);
add(
  'GET',
  '/api/images/:id',
  'Получение сохранённого изображения',
  'guest / user / admin',
  null,
  'Бинарное изображение: Content-Type: image/webp; Content-Disposition: inline; filename="<UUID>.webp"',
  200,
  'Path: UUID id; файл доступен без токена для отображения каталога',
  '400, 404, 429, 500',
);
add(
  'GET',
  '/api/orders',
  'Последние 100 заказов: свои для user, все для admin',
  'user / admin',
  null,
  { data: [order] },
  200,
  'Сортировка по createdAt, сначала новые',
);
add(
  'GET',
  '/api/orders/:id',
  'Один доступный заказ со строками',
  'user / admin',
  null,
  { data: order },
  200,
  'Path: UUID id; чужой заказ для user возвращает 404',
);
add(
  'POST',
  '/api/orders',
  'Создание заказа с серверной ценой и проверкой остатков',
  'user / admin',
  orderBody,
  { data: order },
  201,
  'clientKey — новый UUID; 1-50 строк, quantity 1-99. Повтор того же clientKey и тела возвращает тот же заказ с 200. Изменённое тело с прежним ключом — 409.',
  '400, 401, 404, 409, 429, 500',
);
add(
  'GET',
  '/api/admin/products',
  'Управление каталогом',
  'admin',
  null,
  { data: [product], pagination: { page: 1, limit: 12, total: 1, pages: 1 } },
  200,
  filters + ' all=1 включает скрытые товары.',
);
add(
  'GET',
  '/api/admin/products/:id',
  'Активная или скрытая карточка для редактирования',
  'admin',
  null,
  { data: product },
  200,
  'Path: UUID id',
);
add(
  'POST',
  '/api/admin/products',
  'Создание товара',
  'admin',
  productBody,
  { data: product },
  201,
  'priceCents — целое 1-100000000; stock 0-100000; существующий categoryId; необязательный imageId и illustration',
  '400, 401, 403, 404, 409, 429, 500',
);
add(
  'PATCH',
  '/api/admin/products/:id',
  'Частичное изменение или восстановление товара',
  'admin',
  { priceCents: 2590000, stock: 20, active: true },
  { data: { ...product, priceCents: 2590000, stock: 20 } },
  200,
  'Path: UUID id; минимум одно поле; name, description, priceCents, stock, categoryId, imageId, active',
);
add(
  'DELETE',
  '/api/admin/products/:id',
  'Скрытие товара с сохранением истории заказов',
  'admin',
  null,
  { data: { deleted: true } },
  200,
  'Path: UUID id; физическое удаление не применяется',
);
add(
  'POST',
  '/api/admin/images',
  'Безопасная загрузка изображения',
  'admin',
  'multipart/form-data, единственное поле image; JPEG, PNG или WebP, до 2 МБ',
  { data: { id, filename: id + '.webp', width: 1000, height: 700, url: '/api/images/' + id } },
  201,
  'Изображение декодируется, ограничивается по пикселям, пересохраняется в WebP; имя задаёт сервер',
  '400, 401, 403, 413, 429, 500',
);
writeFileSync('docs/endpoints.json', JSON.stringify(endpoints, null, 2));
const er = readFileSync('docs/er.mmd', 'utf8');
let readme = `# СВОЁ. Интернет-магазин и REST API\n\nПроект учебной практики ПМ4 и курсовой. Хасанов Азиз Анварджонович, 3 курс, группа 12 ТИС.\n\nПолный клиент и сервер: каталог, поиск, фильтры, карточка, регистрация, вход, корзина, оформление заказа, история покупок и управление товарами администратором. Цены отображаются в тенге; в базе используются целые тиыны (priceCents). Реальные платежи и отправка посылок не подключены.\n\n## Быстрый запуск Windows\n\nУстановить Node.js 24 LTS и Git. Команды выполнять в каталоге проекта. На Windows использовать npm.cmd, если PowerShell блокирует npm.ps1.\n\n\`\`\`powershell\nnpm.cmd ci\nnpm.cmd run setup:local\nnpm.cmd run launch\n\`\`\`\n\nОткрыть **http://127.0.0.1:3100/**. Здесь находится интерфейс магазина. Проверка базы: http://127.0.0.1:3100/api/health. Остановка: Ctrl+C. После первоначальной установки можно запускать START.cmd двойным щелчком. При уже работающем магазине launcher сообщает его адрес.\n\nУчебные аккаунты и случайные локальные пароли находятся в **.local/access.txt**. Этот файл и .env исключены из Git и архива. Пароль не публикуется в README. При повторной подготовке существующий .env и пароли пользователей сохраняются.\n\nЛокальная PostgreSQL использует порт **55433**, API — **3100**. Старый проект посещаемости использует другие порты. Для раздельного запуска: в первом терминале npm.cmd run db:local, во втором npm.cmd start. Данные PostgreSQL на Windows находятся в %LOCALAPPDATA%/AttendanceCoursework/clusters; директория выбирается по хешу пути проекта. На другом компьютере следует выполнить установку заново, а не копировать .env и node_modules.\n\n## Собственная PostgreSQL и конфигурация\n\nСоздать отдельную роль без прав суперпользователя и принадлежащую ей базу. Скопировать .env.example в .env, задать DATABASE_URL, случайный JWT_SECRET длиной от 32 символов, CORS_ORIGINS и сильные пароли seed. Затем:\n\n\`\`\`sh\nnpm ci\nnpm run db:generate\nnpm run db:migrate\nnpm run db:seed\nnpm start\n\`\`\`\n\nsetup:local и db:local предназначены только для локального PostgreSQL на 55433. Для внешней БД они не применяются. HOST по умолчанию 127.0.0.1; на Render требуется 0.0.0.0 и платформенный PORT. TRUST_PROXY=1 допустим только за настроенным одним обратным прокси.\n\n## Проверки\n\n\`\`\`sh\nnpm run check\nnpm test\nnpm audit\nnpm run test:smoke\nnpm run test:browser\n\`\`\`\n\nJest выполняет 21 модульный тест и 52 интеграционных сценария Supertest. Локальный runner создаёт отдельный PostgreSQL shop_test, применяет миграцию и останавливает кластер после проверки. Рабочий журнал заказов не очищается. Для CI: npm test -- --external-db с DATABASE_URL изолированной базы, имя которой заканчивается на _test. Успешный протокол: docs/test-summary.json и docs/jest-*.json.\n\nSmoke проверяет главную страницу, готовность БД, категории, каталог и 401 для заказов без JWT. Другой адрес задаётся переменной SMOKE_BASE_URL. Браузерная проверка требует установленный Edge или Chrome; BROWSER_EXECUTABLE задаёт другой путь. Она создаёт отдельного учебного покупателя, проходит покупку и административный CRUD, сохраняет скриншоты и удаляет собственные тестовые данные с восстановлением остатков.\n\nGitHub Actions (.github/workflows/ci.yml) запускает установку, проверку синтаксиса, генерацию Prisma, тесты и npm audit при push и pull_request на Ubuntu с PostgreSQL 17. Последний локальный результат не выдаётся за результат GitHub Actions: фактический статус смотрят на вкладке Actions.\n\n## Модель данных\n\nПять предметных сущностей: User, Category, Product, Order и OrderItem. Session и ImageAsset являются техническими таблицами. Сеансы отзываются на сервере; изображения хранятся в PostgreSQL, что позволяет обходиться без постоянного диска на Render. OrderItem сохраняет снимок имени и цены товара.\n\n\`\`\`mermaid\n${er}\`\`\`\n\nUNIQUE: User.email, Category.name, Category.slug, ImageAsset.filename, Order(userId,clientKey), OrderItem(orderId,productId). У Product FK на Category, необязательный FK на ImageAsset; у Order FK на User; у OrderItem FK на Order и Product. SQL-миграция содержит те же отношения.\n\n## Правила доступа и безопасности\n\n| Действие | Гость | Покупатель | Администратор |\n|---|---|---|---|\n| Каталог и изображения | Да | Да | Да |\n| Создание заказа | Нет | Да | Да |\n| Просмотр заказов | Нет | Только свои | Все |\n| Создание, изменение, скрытие товара | Нет | Нет | Да |\n| Загрузка изображения | Нет | Нет | Да |\n\nПароли хешируются Argon2id. JWT HS256 действует один час, проверяются issuer, audience, sub, jti, exp и iat. Реальная роль читается из БД. Logout удаляет Session, и тот же токен получает 401. Клиент хранит токен в sessionStorage, удаляет его при выходе и 401 и перенаправляет на вход.\n\nHelmet задаёт защитные заголовки и CSP без inline-script. CORS разрешает перечисленные origin. Общий лимит — 600 запросов за 15 минут на IP; вход и регистрация совместно ограничены 20 запросами. Ответ 429 имеет JSON-структуру и заголовки RateLimit.\n\nИзображения: multipart только на административном маршруте, один файл до 2 МБ, не более 16 миллионов входных пикселей. Принимаются JPEG/PNG/WebP; MIME проверяется вместе с фактическим декодированием Sharp. SVG, испорченные данные и анимация отклоняются. Перекодирование в WebP удаляет метаданные, а случайное имя UUID исключает пользовательские пути. Изображение отдаётся с image/webp и nosniff.\n\nСумму заказа клиент не задаёт. Сервер читает цены из БД, атомарно уменьшает остатки и создаёт заказ в одной транзакции. Любая неудачная позиция откатывает весь заказ. Одинаковый clientKey и данные повторно возвращают уже созданный заказ; тот же ключ с другими данными даёт 409. Сортировка строк по productId уменьшает риск взаимных блокировок.\n\nУдаление товара является скрытием (active=false). Это сохраняет ссылки и снимки в прежних заказах; публичная карточка скрытого товара возвращает 404. PATCH с active=true восстанавливает его. Цена или название в уже оформленном заказе не меняются после редактирования каталога.\n\n## Контракты API\n\nВсе защищённые запросы передают Authorization: Bearer <JWT>. JSON-тела используют Content-Type: application/json. Загрузка изображения использует multipart/form-data, получение изображения возвращает бинарный WebP. Это медиа-исключения из JSON-контракта. UUID, email и токены ниже иллюстрируют формат и не являются рабочими учётными данными.\n\n`;
for (const e of endpoints) {
  readme += `### ${e.method} ${e.url}\n\n${e.purpose}. Доступ: ${e.access}.\n\nПараметры: ${e.parameters}\n\nЗаголовки: ${e.access === 'admin' || e.access === 'user / admin' ? 'Authorization: Bearer <JWT>; ' : ''}${e.method === 'POST' && e.url.endsWith('/images') ? 'multipart/form-data (boundary устанавливает клиент)' : e.body ? 'Content-Type: application/json' : 'Accept: application/json (для изображения image/webp)'}\n\nRequest Body:\n\n\`\`\`${typeof e.body === 'string' ? 'text' : 'json'}\n${e.body === null ? 'Тело отсутствует' : typeof e.body === 'string' ? e.body : JSON.stringify(e.body, null, 2)}\n\`\`\`\n\nУспешный ответ: ${e.status}${e.url === '/api/orders' && e.method === 'POST' ? ' (200 при повторе того же заказа)' : ''}. Response Body:\n\n\`\`\`${typeof e.response === 'string' ? 'text' : 'json'}\n${typeof e.response === 'string' ? e.response : JSON.stringify(e.response, null, 2)}\n\`\`\`\n\nТипичные ошибки: ${e.errors}.\n\n`;
}
readme += `## Формат ошибок\n\n\`\`\`json\n{"error":{"status":400,"message":"Некорректные входные данные","fields":[{"path":"stock","message":"..."}]}}\n\`\`\`\n\n400: неверные поля; 401: нет действительного сеанса; 403: нет прав; 404: отсутствующая или недоступная строка; 409: конфликт остатка или ключа заказа; 413: слишком большой JSON/файл; 429: лимит запросов; 500: внутренний сбой без SQL и секретов.\n\n## Структура\n\n\`\`\`text\nsrc/routes → src/controllers → src/services → Prisma → PostgreSQL\nsrc/middleware: JWT/роль, Zod, ошибки\npublic/: HTML, CSS, JavaScript, собственные SVG-иллюстрации\nprisma/: схема, SQL-миграция и seed\ntests/: Jest unit и Supertest integration\ndeploy/: systemd, Nginx, update/backup, руководство\ndocs/: ER, контракты, коллекция, отчёты и результаты проверок\n\`\`\`\n\n## Развёртывание\n\n[Инструкция Render и Ubuntu](deploy/README.md). [Текущий подтверждённый статус](docs/deployment-status.json). Не публиковать .env, .local/access.txt, node_modules, ключи и токены. Для Render используются явно выбранные Free-планы. У бесплатной БД ограничен срок жизни; проверить условия перед защитой. Данные для Ubuntu пока отсутствуют, поэтому установка на VPS не считается выполненной.\n\n## Защита\n\n1. Открыть магазин, отфильтровать каталог и перейти в карточку.\n2. Зарегистрироваться, добавить товар, оформить заказ и открыть историю.\n3. В Postman показать 401 без JWT, 403 для покупателя и успешный admin CRUD.\n4. Загрузить PNG администратором; показать отказ для текста или большого файла.\n5. Показать Jest/Supertest, Actions, ER и миграцию.\n6. При наличии опубликованных окружений показать их реальные URL и smoke.\n\nПубличный репозиторий: https://github.com/Terractov-zlo/coursework-Khasnov-Aziz . История коммитов отражает фактические этапы разработки; прошлые даты и посещённые занятия не имитируются.\n`;
readme += `\n\n## Материалы для сдачи и защиты\n\nИсходники: https://github.com/Terractov-zlo/coursework-Khasnov-Aziz. Первый GitHub Actions завершился успешно; актуальные внешние установки отражаются в docs/deployment-status.json. Render требует подключения аккаунта, Ubuntu-сервер пока отсутствует.\n\n- Курсовая записка: docs/Курсовая_Интернет_магазин_Хасанов_Азиз.docx и PDF.\n- Краткий отчёт: docs/Отчет_по_практике_Интернет_магазин_Хасанов_Азиз.docx и PDF.\n- Презентация: docs/Защита_Интернет_магазин_Хасанов_Азиз.pptx, доклад и вопросы: docs/DEFENSE.md.\n- Соответствие требованиям: docs/COMPLIANCE.md.\n- Схема Ubuntu: docs/deployment.mmd и docs/deployment.png.\n- Контрольный список: docs/UPDATE_CHECKLIST.md.\n\nДля пересборки документов на Windows с установленным Word: установить Python и пакеты из requirements-docs.txt, выполнить python scripts/build-defense.py, python scripts/build-reports.py, затем powershell -NoProfile -ExecutionPolicy Bypass -File scripts/export-reports.ps1. PDF формирует python scripts/render-report.py; для краткого отчёта передать его имя без расширения. PDF имеет собственное обновлённое содержание; пагинация может отличаться от Word. Сначала обновлять свидетельства проверок и фактический статус публикации.\n`;
readme += '\n\n## Показ проекта\n\nПошаговый сценарий: [docs/DEMO.md](docs/DEMO.md). Упорядоченная коллекция для защиты: docs/demo.postman_collection.json. Для подготовки локального Postman-окружения выполнить node scripts/build-demo.js; приватный файл появится только в .local и не включается в Git или архив. 15 запросов демонстрации проверены на работающем локальном API; результаты: docs/demo-checks.json.\n';
writeFileSync('README.md', readme);
const collection = {
  info: {
    name: 'СВОЁ Internet Shop API',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://127.0.0.1:3100' },
    { key: 'token', value: '' },
    { key: 'userEmail', value: 'customer@example.test' },
    { key: 'userPassword', value: '' },
    { key: 'productId', value: '' },
    { key: 'categoryId', value: '' },
    { key: 'imageId', value: '' },
    { key: 'orderId', value: '' },
  ],
  item: endpoints.map((e) => {
    let body = e.body && typeof e.body === 'object' ? structuredClone(e.body) : e.body;
    if (e.url === '/api/auth/login')
      body = { email: '{{userEmail}}', password: '{{userPassword}}' };
    if (e.url === '/api/auth/register')
      body = {
        name: 'Учебный покупатель',
        email: 'new-{{$timestamp}}@example.test',
        password: '{{userPassword}}',
      };
    if (body?.categoryId) body.categoryId = '{{categoryId}}';
    if (e.url === '/api/orders' && e.method === 'POST')
      body = {
        ...body,
        clientKey: '{{$guid}}',
        items: [{ productId: '{{productId}}', quantity: 1 }],
      };
    const exec = [];
    if (e.url === '/api/auth/login')
      exec.push(
        "if (pm.response.code === 200) pm.collectionVariables.set('token', pm.response.json().accessToken);",
      );
    if (e.url === '/api/categories')
      exec.push(
        "if (pm.response.code === 200 && pm.response.json().data.length) pm.collectionVariables.set('categoryId', pm.response.json().data[0].id);",
      );
    if (e.url === '/api/products')
      exec.push(
        "if (pm.response.code === 200 && pm.response.json().data.length) pm.collectionVariables.set('productId', pm.response.json().data[0].id);",
      );
    if (e.url === '/api/admin/products' && e.method === 'POST')
      exec.push(
        "if (pm.response.code === 201) pm.collectionVariables.set('productId', pm.response.json().data.id);",
      );
    if (e.url === '/api/admin/images')
      exec.push(
        "if (pm.response.code === 201) pm.collectionVariables.set('imageId', pm.response.json().data.id);",
      );
    if (e.url === '/api/orders' && e.method === 'POST')
      exec.push(
        "if (pm.response.code < 300) pm.collectionVariables.set('orderId', pm.response.json().data.id);",
      );
    return {
      name: e.purpose,
      request: {
        method: e.method,
        header: [
          ...(e.access === 'admin' || e.access === 'user / admin'
            ? [{ key: 'Authorization', value: 'Bearer {{token}}' }]
            : []),
          ...(body && typeof body !== 'string'
            ? [{ key: 'Content-Type', value: 'application/json' }]
            : []),
        ],
        url:
          '{{baseUrl}}' +
          e.url.replace(
            ':id',
            e.url.includes('products')
              ? '{{productId}}'
              : e.url.includes('images')
                ? '{{imageId}}'
                : '{{orderId}}',
          ),
        ...(body
          ? {
              body:
                typeof body === 'string'
                  ? { mode: 'formdata', formdata: [{ key: 'image', type: 'file', src: [] }] }
                  : {
                      mode: 'raw',
                      raw: JSON.stringify(body, null, 2),
                      options: { raw: { language: 'json' } },
                    },
            }
          : {}),
      },
      ...(exec.length ? { event: [{ listen: 'test', script: { exec } }] } : {}),
    };
  }),
};
// Store only placeholder credentials; users supply passwords in local Postman values.
writeFileSync('docs/postman_collection.json', JSON.stringify(collection, null, 2));
console.log(`Documented ${endpoints.length} endpoints.`);
