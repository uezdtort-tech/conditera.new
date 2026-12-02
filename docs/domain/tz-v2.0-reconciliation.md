# Сверка пакета «источник истины» с ТЗ v2.0 (Supabase)

> Дополнение ко всем артефактам `docs/domain/`. Версия 1.0.
> Источник: `upload/ТЗ_Уездный_кондитер_v2.0_Supabase (1).docx` — авторитетная
> редакция ТЗ (16.08.2026, срок 14 дней, self-hosted Supabase).
> ТЗ v2.0 **решает** часть открытых вопросов пакета и **вводит новые конфликты**,
> зафиксированные ниже (не молча).

---

## 1. Что ТЗ v2.0 ЗАКРЫВАЕТ (обновления наших вопросов)

| Наш вопрос/Gap | Было открыто | Решение из ТЗ v2.0 | Где в ТЗ |
|---|---|---|---|
| **G-MS6 / F2 / Q10: PostgreSQL** | «17» — проектное | **PostgreSQL 15.6** (`supabase/postgres:15.6.1`, расширения pgsodium, pg_cron, pgbouncer). Enum и RLS доступны | §4.1.1, §5.2 |
| **Стек доступа к данным** | Prisma + миграции | **supabase-js + PostgREST** вместо PrismaClient; типы генерируются `supabase gen types`. Prisma удаляется вместе с PGlite/adapter'ами | §4.2, §5.4 |
| **РЛС/RLS** | «никогда не отключать» — принцип | RLS — **ключевой механизм безопасности**: политики вместо ручной проверки в API routes; подход «DEFAULT PERMISSIVE → tighten» + unit-тесты на RLS | §8.3, §13 |
| **Q4: 2FA** | открыт | **TOTP 2FA** встроена в GoTrue (Google Authenticator/Authy); OAuth Google+Яндекс+VK, Magic Link, email confirmation, password reset | §7.1.1 |
| **Сессии/шаринг аккаунта** | наши целевые правила | GoTrue: access token 1 ч + refresh 7 дней, встроенные `auth.sessions`/`auth.mfa_*`. Наши целевые лимиты устройств (Q3) остаются дополнением | §7.1.1–7.1.2 |
| **Автоматизации** | n8n-контур | **pg_cron + Edge Functions**: брошенная корзина (каждый час), дайджест (9:00 MSK), сгорание бонусов (полночь), backup (3:00 MSK) | §7.11 |
| **Поиск** | — | **Postgres FTS** (tsvector GENERATED + GIN) + pg_trgm для опечаток; реиндексация триггером | §7.10 |
| **Realtime** | socket.io :3030 (MVP) | **Supabase Realtime** (postgres_changes, broadcast, presence) — Socket.IO и Redis удалены | §4.2, §7.5 |
| **Финансовые unit-тесты** | «30 тестов Finance» | В пакете уже **39 тестов** `src/lib/finance` (commission/promos/refunds/escrow/payouts/ads) — превышают критерий ТЗ | §12.1 |
| **Гибридная миграция данных** | — | **postgres_fdw**: старая БД как foreign server (schema_legacy, read-only), новые записи — в public; ETL месяц, затем FDW отключается | §8.5 |

**Судьба наших Prisma-диффов:** семантика сохраняется как источник для
`0001_init.sql` (конвертация `prisma migrate diff --from-empty` + нормализация:
UUID `gen_random_uuid()`, `created_at/updated_at` триггером, `deleted_at` soft
delete, JSON-колонки, Postgres enums). В формате Prisma-диффов они больше не
применяются к целевому коду — целевой формат: `supabase/migrations/*.sql`.

---

## 2. НОВЫЕ конфликты ТЗ ↔ пакет (требуют решения)

| ID | Конфликт | Детали | Рекомендация пакета |
|---|---|---|---|
| TZ-1 | **Статусы заказа.** ТЗ (E2E-сценарий «Order status»): `paid → accepted → preparing → ready → shipped → delivered` (6). Пакет/факт: машина `order-machine.ts` — 11 статусов с эскроу (`AWAITING_PAYMENT…DISPUTED`) | ТЗ-статусы — упрощение без спорной семантики и эскроу | Серверная машина 11 статусов — источник истины; ТЗ-статусы = UI-слой. Маппинг: `preparing→IN_PRODUCTION`, `ready→READY`, `shipped→HANDOVER_PENDING`, `delivered→HANDED_OVER→COMPLETED`. Утвердить у владельца |
| TZ-2 | **Гостевая корзина.** ТЗ §7.2.1: `cart_items — безопасная, даже без логина (session ID)`; но §9 API-матрица: `/api/cart` — роль USER, JWT | Внутреннее противоречие ТЗ. Наш вопрос Q12 (корзина гостя запрещена фактом) | Решить: корзина гостя через anonymous session (RLS по `session_id`) ИЛИ требование логина. До решения — текущий факт (требуется вход) |
| TZ-3 | **Эскроу отсутствует в ТЗ v2.0** | В ТЗ только `orders/payments` и payouts (admin). Эскроу-модель (MASTER_ESCROW, споры, холды) — бизнес-требование пакета | Эскроу реализуется поверх `orders`+`payments` таблицами ledger в `0001_init.sql`; согласовать с владельцем (это главное отличие MVP-модели от ТЗ-инфраструктуры) |
| TZ-4 | **127 моделей (v1.0) vs 25 моделей (текущий репозиторий)** | ТЗ требует сохранить 127 моделей; в этом репозитории — MVP на 25 моделях | Пакет описывает ядро; при конверсии `0001_init.sql` брать полноту 127 моделей с нормализацией (ТЗ допускает), наши диффы добавляют целевые сущности |
| TZ-5 | **Роли: ТЗ = 5 кабинетов + MODERATOR/SUPPORT в API** vs реестр 30 ролей пакета | API-матрица ТЗ использует ADMIN, SUPPORT, MODERATOR, USER; дашборды — 5 ролей; RoleSwitcher для мультиролей | Фазовый план: фаза 1 (ТЗ) — 5 кабинетов; MODERATOR/SUPPORT — права без отдельных кабинетов (через AdminDashboard); остальные 25 ролей реестра — фаза 2+ (реестр остаётся источником) |
| TZ-6 | **Chat: таблицы ТЗ** (`chat_channels/channel_members/messages/message_reads/attachments`) vs факт `Message` (MVP) | ТЗ-модель богаче (unread, presence, вложения) | ТЗ-модель принимается как целевая; факт-`Message` мигрирует в `chat_messages` при конверсии схемы |
| TZ-7 | **VPS 4 GB RAM** и 13 контейнеров | ТЗ: чистое RAM ~1.8 GB, риск OOM «Средняя/High», митигация upgrade 8 GB / swap 4 GB | Инфраструктурное ограничение вне доменных доков; учтено в плане приёмки |

---

## 3. Маппинги (принято без вопросов)

### 3.1. Статусы заказа (рекомендация пакета, к утверждению TZ-1)

| Статус ТЗ v2.0 | Машина `order-machine.ts` | Финансовое событие |
|---|---|---|
| — (создан) | `AWAITING_PAYMENT` | — |
| paid | `PAID` | `ORDER_PAYMENT` (эскроу открыт) |
| accepted | `ACCEPTED` | — |
| preparing | `IN_PRODUCTION` (+`QUALITY_CHECK` скрыт в UI) | — |
| ready | `READY` | — |
| shipped | `HANDOVER_PENDING` | — |
| delivered | `HANDED_OVER` → `COMPLETED` (48ч автоподтверждение) | `ORDER_COMPLETION` (эскроу → баланс) |
| — (нет в ТЗ) | `CANCELLED`, `DISPUTED` | `ORDER_REFUND` / `DISPUTE_*` |

### 3.2. Роли: фазовый план (TZ-5)

| Фаза | Кабинеты | Права в API-матрице ТЗ |
|---|---|---|
| Фаза 1 (ТЗ v2.0, 14 дней) | CUSTOMER, CONFECTIONER, SUPPLIER, COURIER, ADMIN | + MODERATOR (модерация отзывов/товаров), SUPPORT (CRM-лиды/клиенты) — без отдельных кабинетов |
| Фаза 2 (после стабилизации) | + MODERATOR, SUPPORT кабинеты | по матрице rbac-matrix.md |
| Фаза 3+ | остальные 25 ролей реестра (30 ролей) | по матрице; роли LOYALTY_PARTNER/RECIPE_DEVELOPER — со спецификациями roles-profiles-dashboards §4 |

`public.user_roles` (user_id, role, is_active) — эквивалент нашей модели
`UserRoleAssignment` (rbac Gaps); primary role и RoleSwitcher — по принципам
rbac-matrix §1.2.

### 3.3. Модули ТЗ ↔ артефакты пакета

| Модуль ТЗ v2.0 | Таблицы (ТЗ) | Артефакт пакета, который его специфицирует |
|---|---|---|
| Auth | auth.*, profiles, user_roles | rbac-matrix §5–6 (GoTrue закрывает email/2FA/сессии) |
| Marketplace | products, product_categories/images/attributes/reviews/favorites, cart_items, orders, order_items, order_status_history, payments, deliveries | product-card-spec (поля карточки), financial-model (комиссия/эскроу) |
| Cake Builder | cake_builder_options, inquiries, negotiations(+revisions/messages) | marketplace-structure §5 (CakeRequest/RequestOffer — факт MVP) |
| Chat | chat_channels/members/messages/reads/attachments | marketplace-structure §6 |
| CRM | support_tickets(+messages), leads(+activities), customer_profiles/timeline/segments | rbac-matrix (SUPPORT-сценарий) |
| CMS | cms_pages/banners/navigation/site_settings/blog(+categories)/redirects | rbac-matrix (CMS-ресурс), product-card-spec (SEO) |
| Payments | payments, поток webhook | financial-model §3 (эскроу поверх), §10 (идемпотентность) |
| Telegram | Edge Functions (3) | rbac-matrix (системные акторы) |
| Search | FTS + pg_trgm | product-card-spec (SEO-URL) |
| Automation | pg_cron + 6 Edge Functions | financial-model §7 (сгорание баллов = bonus-expiry) |
| Analytics | analytics_events/daily_stats | recipe-card-spec (аналитика автора — аналог) |

---

## 4. Обновления артефактов пакета (внесены этой сверкой)

- `marketplace-structure.md`: G-MS6 обновлён — PostgreSQL **15.6** (Supabase), supabase-js, FDW-миграция; Prisma-диффы → SQL-миграции.
- `financial-model.md`: F2 обновлён (15.6, enum/RLS доступны); добавлен TZ-3 (эскроу поверх ТЗ-таблиц).
- `rbac-matrix.md`: Q4/Q10 частично закрыты (GoTrue 2FA, PostgreSQL 15.6); фазовый план ролей (TZ-5) добавлен.
- `roles-profiles-dashboards.md`: RD-9 — ТЗ v2.0 фаза 1 = 5 кабинетов; RoleSwitcher; MODERATOR/SUPPORT через AdminDashboard.
- `owner-summary.md`: раздел 4b — сводка решений ТЗ v2.0 и открытых конфликтов.

---

## 5. Открытые вопросы владельцу (по ТЗ v2.0)

1. **TZ-1:** утвердить маппинг статусов ТЗ ↔ 11-статусная машина с эскроу (§3.1) — или упростить машину до 6 статусов ТЗ (тогда спорная семантика и автоподтверждение уходят)?
2. **TZ-2:** гостевая корзина — разрешить (anonymous session + RLS по session_id) или оставить требование входа (противоречие внутри ТЗ §7.2.1 vs §9)?
3. **TZ-3:** эскроу/споры/холды — входят ли в scope 14-дневной реконструкции или это фаза 2 поверх ТЗ-таблиц?
4. **TZ-4:** конверсия 127 моделей — подтверждить, что нормализация (ТЗ §8.1 допускает) может объединять дублирующие модели (SimpleX-bridge и основной чат и т.п.).
5. **F-1a (по-прежнему открыт):** тарифная сетка 3 vs 4 тарифа (START/BASIC/PREMIUM/BUSINESS) — ТЗ v2.0 ставки не задаёт.
6. **TZ-6:** unread/presence/вложения чата — в scope фазы 1?
7. Подтвердить приёмку пакета: 39 finance-тестов засчитываются в критерий «Finance 30 тестов» ТЗ §12.1.
