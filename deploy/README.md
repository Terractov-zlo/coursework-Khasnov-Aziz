# Развёртывание и обновление

Файлы подготовлены для реальной установки. Публикация на Render и установка на Ubuntu подтверждаются только фактическими URL и результатом smoke-проверки. Владелец сообщил, что Ubuntu-сервера пока нет.

## Render

1. Подключить GitHub-репозиторий к Render через New → Blueprint, выбрать `render.yaml`.
2. Проверить, что web service и PostgreSQL используют Free. Не подтверждать платный план без отдельного решения владельца.
3. При общем домене CORS автоматически берёт `RENDER_EXTERNAL_URL`. Для отдельного клиента явно задать `CORS_ORIGINS`: разрешённые origin через запятую без завершающего `/`. Маска `*` для доступа к аккаунту не используется.
4. `DATABASE_URL` берётся из связанной базы, `JWT_SECRET` и пароли seed генерируются Render. Уточнить их значения в приватных переменных сервиса, не добавлять в README или чат.
5. Build выполняет npm ci и генерацию Prisma; start-deploy применяет миграцию и идемпотентный seed, затем запускает сервер на `0.0.0.0:$PORT`.
6. Проверить главную страницу, `/api/health` и выполнить smoke: `SMOKE_BASE_URL=https://имя.onrender.com npm run test:smoke`.
7. Сохранить настоящий URL и commit SHA в `docs/deployment-status.json`.

Изображения хранятся в PostgreSQL, поэтому перезапуск web service их не удаляет. Бесплатный web service засыпает после простоя; бесплатная PostgreSQL ограничена сроком жизни. Перед защитой проверить актуальные ограничения и выполнить резервное копирование.

## Ubuntu

Нужны Ubuntu, SSH и sudo, PostgreSQL 17, Node.js 24, npm, Git, Nginx. Для HTTPS нужны домен и возможность изменить DNS.

1. Установить компоненты по официальным инструкциям поставщиков. Проверить `node --version`, `psql --version`, `nginx -v`.
2. Создать служебного пользователя: `sudo useradd --system --home /srv/internet-shop --shell /usr/sbin/nologin internet-shop`.
3. В PostgreSQL создать отдельную роль `shop` с сильным паролем и базу `internet_shop`, владельцем которой является shop. Не использовать суперпользователя PostgreSQL в приложении.
4. Создать `/etc/internet-shop.env`, доступный только root (`chmod 600`). Содержимое по `.env.example`; `HOST=127.0.0.1`, `PORT=3100`, `NODE_ENV=production`, `TRUST_PROXY=1`, `CORS_ORIGINS=https://ваш-домен`. Все значения с пробелами и специальными символами заключать в одинарные кавычки; файл используется также shell-скриптом обновления. JWT-секрет можно получить командой `openssl rand -hex 48`.
5. Скопировать `deploy/internet-shop.service` в `/etc/systemd/system/`. Убедиться, что Node установлен как `/usr/bin/node`, либо исправить ExecStart на фактический путь.
6. Скопировать `deploy/nginx.conf` в `/etc/nginx/sites-available/internet-shop`, заменить `shop.example.com` на реальный домен, включить конфигурацию ссылкой из sites-enabled. Удалять чужие конфигурации не нужно.
7. Разрешить только SSH, HTTP и HTTPS в firewall; не открывать 3100 и PostgreSQL наружу. При отсутствии домена HTTP допустим только для первичного smoke без передачи паролей; полноценный публичный вход выполнять после HTTPS.
8. Запустить `sudo bash deploy/update.sh main`, затем `sudo systemctl enable internet-shop`.
9. Выполнить `sudo nginx -t`, перезагрузить Nginx, выпустить сертификат через Certbot по его официальной инструкции.
10. Проверить `systemctl status internet-shop`, `journalctl -u internet-shop`, публичный URL и smoke.

## Обновление

Перед обновлением: успешный CI, резервная копия, записанный предыдущий commit. `update.sh` создаёт новый release, устанавливает lock-зависимости, генерирует клиент, применяет миграции, переключает current и перезапускает systemd. После старта проверяются главная, БД, каталог и защищённый маршрут. При неуспехе возвращается прежний код; откат данных или схемы не выполняется автоматически. Миграции должны быть обратно совместимыми с предыдущим выпуском. Нельзя применять migrate reset в рабочей базе.

После обновления проверить вручную: вход, добавление в корзину, заказ, собственную историю, запрет административных действий обычному пользователю и загрузку изображения администратором. Записать время, SHA, URL и результат.

## Источники

- [Render Blueprint](https://render.com/docs/blueprint-spec)
- [Ограничения Free](https://render.com/docs/free)
- [Prisma production migrations](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production)
- [systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)
- [Nginx proxy](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)
