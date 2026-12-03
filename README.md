# Conditera — «Уездный кондитер»

Маркетплейс домашних кондитеров: каталог готовых изделий, конструктор тортов
(бисквит, начинки, декор), заявки мастерам, кабинеты покупателя / кондитера / админа.

## Стек

- **Next.js 16** (App Router) + TypeScript
- **Prisma ORM** — SQLite (sandbox) / PostgreSQL (`prisma/schema.postgresql.prisma` — для локального / продакшн-деплоя)
- **Tailwind CSS 4 + shadcn/ui**, иконки Lucide
- Auth: NextAuth.js v4

## Продакшн-деплой (Docker)

```bash
cp .env.example .env.production      # заполнить реальные значения
npm run db:generate:prod             # Prisma-клиент из PostgreSQL-схемы
npm run db:deploy:prod               # миграции: prisma/migrations/
docker compose up -d --build
curl https://conditera.ru/api/health # {"status":"ok","db":"up"}
```

Состав деплой-набора:

- `Dockerfile` — multi-stage сборка (node:20-alpine, output: standalone, healthcheck на `/api/health`)
- `docker-compose.yml` — app + PostgreSQL 16 + Caddy (авто-HTTPS для `DOMAIN`)
- `deploy/Caddyfile` — reverse-proxy c security-заголовками и редиректом www
- `prisma/schema.postgresql.prisma` — боевая схема БД (все модели, включая PromoCode / GiftCertificate / Referral)
- `prisma/migrations/` — baseline-миграция PostgreSQL
- `.env.example` — полный список переменных окружения

## Локальная разработка

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Тестовые аккаунты (seed):

| Роль        | Email                    | Пароль        |
|-------------|--------------------------|---------------|
| Покупатель  | buyer@conditera.ru       | buyer12345    |
| Кондитер    | anna@conditera.ru        | conditera123  |
| Админ       | admin@conditera.ru       | admin12345    |

## Обновление продакшн-копии (C:/Conditera.ru)

### Вариант 3: Git + Архив (гибрид)

```bash
cd C:/Conditera.ru

# Если архив приходит как "слепок", а не git-репозиторий:
git checkout -b backup-before-update
tar -xf new_archive.tar
git add -A
git commit -m "chore: update from archive $(date +%Y-%m-%d)"
git checkout main
git merge backup-before-update
# Если конфликты — решить, потом:
npm install
npx prisma migrate deploy
npm run build
```

### Чек-лист при обновлении

| Шаг | Что делать                                                     |
|-----|----------------------------------------------------------------|
| 1   | Бэкап `.env.production`, `prisma/schema.prisma`, `.secrets-backup/` |
| 2   | Остановить сервер (`docker compose down`)                      |
| 3   | Распаковать архив / `git pull`                                 |
| 4   | Восстановить конфиги (`.env.production`)                       |
| 5   | `npm install` (если package.json менялся)                      |
| 6   | `npx prisma generate`                                          |
| 7   | `npx prisma migrate deploy` (если схема БД менялась)           |
| 8   | `npm run build`                                                |
| 9   | `docker compose up -d`                                         |
| 10  | Health-check: `curl https://conditera.ru/api/auth/me`          |

### Обновление одной командой

```bash
cd C:/Conditera.ru && git pull && npm install && npx prisma migrate deploy && npm run build && docker compose up -d
```

## Что не попадает в репозиторий

`.env*`, `db/*.db` (локальная SQLite), `tool-results/`, `*.pid`, архивы, логи —
см. `.gitignore`. Конфиги окружения храните отдельно (`.env.production`) и
бэкапьте перед каждым обновлением.
