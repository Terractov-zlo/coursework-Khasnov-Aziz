# СВОЁ. Интернет-магазин и REST API

Проект учебной практики ПМ4 и курсовой. Хасанов Азиз Анварджонович, 3 курс, группа 12 ТИС.

Полный клиент и сервер: каталог, поиск, фильтры, карточка, регистрация, вход, корзина, оформление заказа, история покупок и управление товарами администратором. Цены отображаются в тенге; в базе используются целые тиыны (priceCents). Реальные платежи и отправка посылок не подключены.

## Быстрый запуск Windows

Установить Node.js 24 LTS и Git. Команды выполнять в каталоге проекта. На Windows использовать npm.cmd, если PowerShell блокирует npm.ps1.

```powershell
npm.cmd ci
npm.cmd run setup:local
npm.cmd run launch
```

Открыть **http://127.0.0.1:3100/**. Здесь находится интерфейс магазина. Проверка базы: http://127.0.0.1:3100/api/health. Остановка: Ctrl+C. После первоначальной установки можно запускать START.cmd двойным щелчком. При уже работающем магазине launcher сообщает его адрес.

Учебные аккаунты и случайные локальные пароли находятся в **.local/access.txt**. Этот файл и .env исключены из Git и архива. Пароль не публикуется в README. При повторной подготовке существующий .env и пароли пользователей сохраняются.

Локальная PostgreSQL использует порт **55433**, API — **3100**. Старый проект посещаемости использует другие порты. Для раздельного запуска: в первом терминале npm.cmd run db:local, во втором npm.cmd start. Данные PostgreSQL на Windows находятся в %LOCALAPPDATA%/AttendanceCoursework/clusters; директория выбирается по хешу пути проекта. На другом компьютере следует выполнить установку заново, а не копировать .env и node_modules.

## Собственная PostgreSQL и конфигурация

Создать отдельную роль без прав суперпользователя и принадлежащую ей базу. Скопировать .env.example в .env, задать DATABASE_URL, случайный JWT_SECRET длиной от 32 символов, CORS_ORIGINS и сильные пароли seed. Затем:

```sh
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm start
```

setup:local и db:local предназначены только для локального PostgreSQL на 55433. Для внешней БД они не применяются. HOST по умолчанию 127.0.0.1; на Render требуется 0.0.0.0 и платформенный PORT. TRUST_PROXY=1 допустим только за настроенным одним обратным прокси.

## Проверки

```sh
npm run check
npm test
npm audit
npm run test:smoke
npm run test:browser
```

Jest выполняет 21 модульный тест и 52 интеграционных сценария Supertest. Локальный runner создаёт отдельный PostgreSQL shop_test, применяет миграцию и останавливает кластер после проверки. Рабочий журнал заказов не очищается. Для CI: npm test -- --external-db с DATABASE_URL изолированной базы, имя которой заканчивается на _test. Успешный протокол: docs/test-summary.json и docs/jest-*.json.

Smoke проверяет главную страницу, готовность БД, категории, каталог и 401 для заказов без JWT. Другой адрес задаётся переменной SMOKE_BASE_URL. Браузерная проверка требует установленный Edge или Chrome; BROWSER_EXECUTABLE задаёт другой путь. Она создаёт отдельного учебного покупателя, проходит покупку и административный CRUD, сохраняет скриншоты и удаляет собственные тестовые данные с восстановлением остатков.

GitHub Actions (.github/workflows/ci.yml) запускает установку, проверку синтаксиса, генерацию Prisma, тесты и npm audit при push и pull_request на Ubuntu с PostgreSQL 17. Последний локальный результат не выдаётся за результат GitHub Actions: фактический статус смотрят на вкладке Actions.

## Модель данных

Пять предметных сущностей: User, Category, Product, Order и OrderItem. Session и ImageAsset являются техническими таблицами. Сеансы отзываются на сервере; изображения хранятся в PostgreSQL, что позволяет обходиться без постоянного диска на Render. OrderItem сохраняет снимок имени и цены товара.

```mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o{ Order : places
  Category ||--o{ Product : contains
  ImageAsset o|--o{ Product : illustrates
  Product ||--o{ OrderItem : referenced_by
  Order ||--|{ OrderItem : contains
  User {
    uuid id PK
    string email UK
    string name
    string passwordHash
    Role role
  }
  Session {
    uuid id PK
    uuid userId FK
    datetime expiresAt
  }
  Category {
    uuid id PK
    string name UK
    string slug UK
  }
  Product {
    uuid id PK
    uuid categoryId FK
    uuid imageId FK
    string name
    int priceCents
    int stock
    boolean active
  }
  ImageAsset {
    uuid id PK
    string filename UK
    bytes bytes
    string mime
  }
  Order {
    uuid id PK
    uuid userId FK
    uuid clientKey
    string fingerprint
    int totalCents
    OrderStatus status
  }
  OrderItem {
    uuid id PK
    uuid orderId FK
    uuid productId FK
    string name
    int priceCents
    int quantity
  }
```

UNIQUE: User.email, Category.name, Category.slug, ImageAsset.filename, Order(userId,clientKey), OrderItem(orderId,productId). У Product FK на Category, необязательный FK на ImageAsset; у Order FK на User; у OrderItem FK на Order и Product. SQL-миграция содержит те же отношения.

## Правила доступа и безопасности

| Действие | Гость | Покупатель | Администратор |
|---|---|---|---|
| Каталог и изображения | Да | Да | Да |
| Создание заказа | Нет | Да | Да |
| Просмотр заказов | Нет | Только свои | Все |
| Создание, изменение, скрытие товара | Нет | Нет | Да |
| Загрузка изображения | Нет | Нет | Да |

Пароли хешируются Argon2id. JWT HS256 действует один час, проверяются issuer, audience, sub, jti, exp и iat. Реальная роль читается из БД. Logout удаляет Session, и тот же токен получает 401. Клиент хранит токен в sessionStorage, удаляет его при выходе и 401 и перенаправляет на вход.

Helmet задаёт защитные заголовки и CSP без inline-script. CORS разрешает перечисленные origin. Общий лимит — 600 запросов за 15 минут на IP; вход и регистрация совместно ограничены 20 запросами. Ответ 429 имеет JSON-структуру и заголовки RateLimit.

Изображения: multipart только на административном маршруте, один файл до 2 МБ, не более 16 миллионов входных пикселей. Принимаются JPEG/PNG/WebP; MIME проверяется вместе с фактическим декодированием Sharp. SVG, испорченные данные и анимация отклоняются. Перекодирование в WebP удаляет метаданные, а случайное имя UUID исключает пользовательские пути. Изображение отдаётся с image/webp и nosniff.

Сумму заказа клиент не задаёт. Сервер читает цены из БД, атомарно уменьшает остатки и создаёт заказ в одной транзакции. Любая неудачная позиция откатывает весь заказ. Одинаковый clientKey и данные повторно возвращают уже созданный заказ; тот же ключ с другими данными даёт 409. Сортировка строк по productId уменьшает риск взаимных блокировок.

Удаление товара является скрытием (active=false). Это сохраняет ссылки и снимки в прежних заказах; публичная карточка скрытого товара возвращает 404. PATCH с active=true восстанавливает его. Цена или название в уже оформленном заказе не меняются после редактирования каталога.

## Контракты API

Все защищённые запросы передают Authorization: Bearer <JWT>. JSON-тела используют Content-Type: application/json. Загрузка изображения использует multipart/form-data, получение изображения возвращает бинарный WebP. Это медиа-исключения из JSON-контракта. UUID, email и токены ниже иллюстрируют формат и не являются рабочими учётными данными.

### GET /api/health

Готовность API и PostgreSQL. Доступ: guest / user / admin.

Параметры: Нет

Заголовки: Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "status": "ok",
  "service": "internet-shop-api"
}
```

Типичные ошибки: 429, 500.

### POST /api/auth/register

Регистрация покупателя. Доступ: guest / user / admin.

Параметры: Имя до 100, email до 254, пароль 10-128 символов; неизвестные поля запрещены

Заголовки: Content-Type: application/json

Request Body:

```json
{
  "name": "Покупатель",
  "email": "new@example.test",
  "password": "<PASSWORD_MIN_10_CHARACTERS>"
}
```

Успешный ответ: 201. Response Body:

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "email": "customer@example.test",
    "name": "Покупатель",
    "role": "user"
  }
}
```

Типичные ошибки: 400, 409, 429, 500.

### POST /api/auth/login

Вход и создание сеанса. Доступ: guest / user / admin.

Параметры: Нормализованный email и пароль

Заголовки: Content-Type: application/json

Request Body:

```json
{
  "email": "customer@example.test",
  "password": "<LOCAL_PASSWORD>"
}
```

Успешный ответ: 200. Response Body:

```json
{
  "accessToken": "<JWT>",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": "11111111-1111-4111-8111-111111111111",
    "email": "customer@example.test",
    "name": "Покупатель",
    "role": "user"
  }
}
```

Типичные ошибки: 400, 401, 429, 500.

### GET /api/auth/me

Текущий пользователь. Доступ: user / admin.

Параметры: Нет

Заголовки: Authorization: Bearer <JWT>; Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "email": "customer@example.test",
    "name": "Покупатель",
    "role": "user"
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### POST /api/auth/logout

Завершение сеанса и отзыв текущего JWT. Доступ: user / admin.

Параметры: Нет

Заголовки: Authorization: Bearer <JWT>; Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": {
    "loggedOut": true
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### GET /api/categories

Категории каталога. Доступ: guest / user / admin.

Параметры: Нет

Заголовки: Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": [
    {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Звук",
      "slug": "audio"
    }
  ]
}
```

Типичные ошибки: 403 (CORS), 429, 500.

### GET /api/products

Каталог с поиском, фильтрами и пагинацией. Доступ: guest / user / admin.

Параметры: Query: q до 100 символов; category — slug; sort: new / price_asc / price_desc / name; min,max — цена в тиынах; page 1-10000; limit 1-60 (по умолчанию 12). Неизвестные фильтры запрещены.

Заголовки: Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": [
    {
      "id": "33333333-3333-4333-8333-333333333333",
      "name": "Тихий звук",
      "description": "Беспроводные наушники",
      "priceCents": 2490000,
      "stock": 18,
      "categoryId": "22222222-2222-4222-8222-222222222222",
      "category": {
        "id": "22222222-2222-4222-8222-222222222222",
        "name": "Звук",
        "slug": "audio"
      },
      "active": true,
      "imageId": null,
      "imageUrl": "/assets/headphones.svg",
      "illustration": "headphones",
      "createdAt": "2026-12-09T00:00:00.000Z",
      "updatedAt": "2026-12-09T00:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 1,
    "pages": 1
  }
}
```

Типичные ошибки: 400, 403, 429, 500.

### GET /api/products/:id

Карточка активного товара и категория. Доступ: guest / user / admin.

Параметры: Path: UUID id

Заголовки: Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": {
    "id": "33333333-3333-4333-8333-333333333333",
    "name": "Тихий звук",
    "description": "Беспроводные наушники",
    "priceCents": 2490000,
    "stock": 18,
    "categoryId": "22222222-2222-4222-8222-222222222222",
    "category": {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Звук",
      "slug": "audio"
    },
    "active": true,
    "imageId": null,
    "imageUrl": "/assets/headphones.svg",
    "illustration": "headphones",
    "createdAt": "2026-12-09T00:00:00.000Z",
    "updatedAt": "2026-12-09T00:00:00.000Z"
  }
}
```

Типичные ошибки: 400, 404, 429, 500.

### GET /api/images/:id

Получение сохранённого изображения. Доступ: guest / user / admin.

Параметры: Path: UUID id; файл доступен без токена для отображения каталога

Заголовки: Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```text
Бинарное изображение: Content-Type: image/webp; Content-Disposition: inline; filename="<UUID>.webp"
```

Типичные ошибки: 400, 404, 429, 500.

### GET /api/orders

Последние 100 заказов: свои для user, все для admin. Доступ: user / admin.

Параметры: Сортировка по createdAt, сначала новые

Заголовки: Authorization: Bearer <JWT>; Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "userId": "11111111-1111-4111-8111-111111111111",
      "status": "NEW",
      "totalCents": 2490000,
      "recipient": "Учебный покупатель",
      "phone": "+77000000000",
      "address": "Учебный адрес",
      "items": [
        {
          "productId": "33333333-3333-4333-8333-333333333333",
          "name": "Тихий звук",
          "quantity": 1,
          "priceCents": 2490000
        }
      ],
      "createdAt": "2026-12-09T00:00:00.000Z"
    }
  ]
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### GET /api/orders/:id

Один доступный заказ со строками. Доступ: user / admin.

Параметры: Path: UUID id; чужой заказ для user возвращает 404

Заголовки: Authorization: Bearer <JWT>; Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "userId": "11111111-1111-4111-8111-111111111111",
    "status": "NEW",
    "totalCents": 2490000,
    "recipient": "Учебный покупатель",
    "phone": "+77000000000",
    "address": "Учебный адрес",
    "items": [
      {
        "productId": "33333333-3333-4333-8333-333333333333",
        "name": "Тихий звук",
        "quantity": 1,
        "priceCents": 2490000
      }
    ],
    "createdAt": "2026-12-09T00:00:00.000Z"
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### POST /api/orders

Создание заказа с серверной ценой и проверкой остатков. Доступ: user / admin.

Параметры: clientKey — новый UUID; 1-50 строк, quantity 1-99. Повтор того же clientKey и тела возвращает тот же заказ с 200. Изменённое тело с прежним ключом — 409.

Заголовки: Authorization: Bearer <JWT>; Content-Type: application/json

Request Body:

```json
{
  "clientKey": "11111111-1111-4111-8111-111111111111",
  "recipient": "Учебный покупатель",
  "phone": "+77000000000",
  "address": "Учебный адрес",
  "items": [
    {
      "productId": "33333333-3333-4333-8333-333333333333",
      "quantity": 1
    }
  ]
}
```

Успешный ответ: 201 (200 при повторе того же заказа). Response Body:

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "userId": "11111111-1111-4111-8111-111111111111",
    "status": "NEW",
    "totalCents": 2490000,
    "recipient": "Учебный покупатель",
    "phone": "+77000000000",
    "address": "Учебный адрес",
    "items": [
      {
        "productId": "33333333-3333-4333-8333-333333333333",
        "name": "Тихий звук",
        "quantity": 1,
        "priceCents": 2490000
      }
    ],
    "createdAt": "2026-12-09T00:00:00.000Z"
  }
}
```

Типичные ошибки: 400, 401, 404, 409, 429, 500.

### GET /api/admin/products

Управление каталогом. Доступ: admin.

Параметры: Query: q до 100 символов; category — slug; sort: new / price_asc / price_desc / name; min,max — цена в тиынах; page 1-10000; limit 1-60 (по умолчанию 12). Неизвестные фильтры запрещены. all=1 включает скрытые товары.

Заголовки: Authorization: Bearer <JWT>; Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": [
    {
      "id": "33333333-3333-4333-8333-333333333333",
      "name": "Тихий звук",
      "description": "Беспроводные наушники",
      "priceCents": 2490000,
      "stock": 18,
      "categoryId": "22222222-2222-4222-8222-222222222222",
      "category": {
        "id": "22222222-2222-4222-8222-222222222222",
        "name": "Звук",
        "slug": "audio"
      },
      "active": true,
      "imageId": null,
      "imageUrl": "/assets/headphones.svg",
      "illustration": "headphones",
      "createdAt": "2026-12-09T00:00:00.000Z",
      "updatedAt": "2026-12-09T00:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 1,
    "pages": 1
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### GET /api/admin/products/:id

Активная или скрытая карточка для редактирования. Доступ: admin.

Параметры: Path: UUID id

Заголовки: Authorization: Bearer <JWT>; Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": {
    "id": "33333333-3333-4333-8333-333333333333",
    "name": "Тихий звук",
    "description": "Беспроводные наушники",
    "priceCents": 2490000,
    "stock": 18,
    "categoryId": "22222222-2222-4222-8222-222222222222",
    "category": {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Звук",
      "slug": "audio"
    },
    "active": true,
    "imageId": null,
    "imageUrl": "/assets/headphones.svg",
    "illustration": "headphones",
    "createdAt": "2026-12-09T00:00:00.000Z",
    "updatedAt": "2026-12-09T00:00:00.000Z"
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### POST /api/admin/products

Создание товара. Доступ: admin.

Параметры: priceCents — целое 1-100000000; stock 0-100000; существующий categoryId; необязательный imageId и illustration

Заголовки: Authorization: Bearer <JWT>; Content-Type: application/json

Request Body:

```json
{
  "name": "Тихий звук",
  "description": "Беспроводные наушники",
  "priceCents": 2490000,
  "stock": 18,
  "categoryId": "22222222-2222-4222-8222-222222222222"
}
```

Успешный ответ: 201. Response Body:

```json
{
  "data": {
    "id": "33333333-3333-4333-8333-333333333333",
    "name": "Тихий звук",
    "description": "Беспроводные наушники",
    "priceCents": 2490000,
    "stock": 18,
    "categoryId": "22222222-2222-4222-8222-222222222222",
    "category": {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Звук",
      "slug": "audio"
    },
    "active": true,
    "imageId": null,
    "imageUrl": "/assets/headphones.svg",
    "illustration": "headphones",
    "createdAt": "2026-12-09T00:00:00.000Z",
    "updatedAt": "2026-12-09T00:00:00.000Z"
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 409, 429, 500.

### PATCH /api/admin/products/:id

Частичное изменение или восстановление товара. Доступ: admin.

Параметры: Path: UUID id; минимум одно поле; name, description, priceCents, stock, categoryId, imageId, active

Заголовки: Authorization: Bearer <JWT>; Content-Type: application/json

Request Body:

```json
{
  "priceCents": 2590000,
  "stock": 20,
  "active": true
}
```

Успешный ответ: 200. Response Body:

```json
{
  "data": {
    "id": "33333333-3333-4333-8333-333333333333",
    "name": "Тихий звук",
    "description": "Беспроводные наушники",
    "priceCents": 2590000,
    "stock": 20,
    "categoryId": "22222222-2222-4222-8222-222222222222",
    "category": {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Звук",
      "slug": "audio"
    },
    "active": true,
    "imageId": null,
    "imageUrl": "/assets/headphones.svg",
    "illustration": "headphones",
    "createdAt": "2026-12-09T00:00:00.000Z",
    "updatedAt": "2026-12-09T00:00:00.000Z"
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### DELETE /api/admin/products/:id

Скрытие товара с сохранением истории заказов. Доступ: admin.

Параметры: Path: UUID id; физическое удаление не применяется

Заголовки: Authorization: Bearer <JWT>; Accept: application/json (для изображения image/webp)

Request Body:

```json
Тело отсутствует
```

Успешный ответ: 200. Response Body:

```json
{
  "data": {
    "deleted": true
  }
}
```

Типичные ошибки: 400, 401, 403, 404, 500.

### POST /api/admin/images

Безопасная загрузка изображения. Доступ: admin.

Параметры: Изображение декодируется, ограничивается по пикселям, пересохраняется в WebP; имя задаёт сервер

Заголовки: Authorization: Bearer <JWT>; multipart/form-data (boundary устанавливает клиент)

Request Body:

```text
multipart/form-data, единственное поле image; JPEG, PNG или WebP, до 2 МБ
```

Успешный ответ: 201. Response Body:

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "filename": "11111111-1111-4111-8111-111111111111.webp",
    "width": 1000,
    "height": 700,
    "url": "/api/images/11111111-1111-4111-8111-111111111111"
  }
}
```

Типичные ошибки: 400, 401, 403, 413, 429, 500.

## Формат ошибок

```json
{"error":{"status":400,"message":"Некорректные входные данные","fields":[{"path":"stock","message":"..."}]}}
```

400: неверные поля; 401: нет действительного сеанса; 403: нет прав; 404: отсутствующая или недоступная строка; 409: конфликт остатка или ключа заказа; 413: слишком большой JSON/файл; 429: лимит запросов; 500: внутренний сбой без SQL и секретов.

## Структура

```text
src/routes → src/controllers → src/services → Prisma → PostgreSQL
src/middleware: JWT/роль, Zod, ошибки
public/: HTML, CSS, JavaScript, собственные SVG-иллюстрации
prisma/: схема, SQL-миграция и seed
tests/: Jest unit и Supertest integration
deploy/: systemd, Nginx, update/backup, руководство
docs/: ER, контракты, коллекция, отчёты и результаты проверок
```

## Развёртывание

[Инструкция Render и Ubuntu](deploy/README.md). [Текущий подтверждённый статус](docs/deployment-status.json). Не публиковать .env, .local/access.txt, node_modules, ключи и токены. Для Render используются явно выбранные Free-планы. У бесплатной БД ограничен срок жизни; проверить условия перед защитой. Данные для Ubuntu пока отсутствуют, поэтому установка на VPS не считается выполненной.

## Защита

1. Открыть магазин, отфильтровать каталог и перейти в карточку.
2. Зарегистрироваться, добавить товар, оформить заказ и открыть историю.
3. В Postman показать 401 без JWT, 403 для покупателя и успешный admin CRUD.
4. Загрузить PNG администратором; показать отказ для текста или большого файла.
5. Показать Jest/Supertest, Actions, ER и миграцию.
6. При наличии опубликованных окружений показать их реальные URL и smoke.

Публичный репозиторий: https://github.com/Terractov-zlo/coursework-Khasnov-Aziz . История коммитов отражает фактические этапы разработки; прошлые даты и посещённые занятия не имитируются.


## Материалы для сдачи и защиты

Исходники: https://github.com/Terractov-zlo/coursework-Khasnov-Aziz. Первый GitHub Actions завершился успешно; актуальные внешние установки отражаются в docs/deployment-status.json. Render требует подключения аккаунта, Ubuntu-сервер пока отсутствует.

- Курсовая записка: docs/Курсовая_Интернет_магазин_Хасанов_Азиз.docx и PDF.
- Краткий отчёт: docs/Отчет_по_практике_Интернет_магазин_Хасанов_Азиз.docx и PDF.
- Презентация: docs/Защита_Интернет_магазин_Хасанов_Азиз.pptx, доклад и вопросы: docs/DEFENSE.md.
- Соответствие требованиям: docs/COMPLIANCE.md.
- Схема Ubuntu: docs/deployment.mmd и docs/deployment.png.
- Контрольный список: docs/UPDATE_CHECKLIST.md.

Для пересборки документов на Windows с установленным Word: установить Python и пакеты из requirements-docs.txt, выполнить python scripts/build-defense.py, python scripts/build-reports.py, затем powershell -NoProfile -ExecutionPolicy Bypass -File scripts/export-reports.ps1. PDF формирует python scripts/render-report.py; для краткого отчёта передать его имя без расширения. PDF имеет собственное обновлённое содержание; пагинация может отличаться от Word. Сначала обновлять свидетельства проверок и фактический статус публикации.


## Показ проекта

Пошаговый сценарий: [docs/DEMO.md](docs/DEMO.md). Упорядоченная коллекция для защиты: docs/demo.postman_collection.json. Для подготовки локального Postman-окружения выполнить node scripts/build-demo.js; приватный файл появится только в .local и не включается в Git или архив. 15 запросов демонстрации проверены на работающем локальном API; результаты: docs/demo-checks.json.
