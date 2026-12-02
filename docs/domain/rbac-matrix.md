# RBAC-матрица маркетплейса Conditera

> **Статус документа:** источник истины по ролям и правам. Сверяется с реальным кодом.
> Пометки: **(цель)** — целевое состояние из ТЗ владельца, ещё не реализовано; **(факт)** — уже реализовано в коде.
> Версия кода, с которой сверено: `prisma/schema.prisma` (25 моделей, `datasource db { provider = "sqlite" }`), `src/lib/order-machine.ts`, `src/lib/auth.ts`, `src/lib/ledger.ts`, роуты `src/app/api/**`.

---

## 1. Вводная

### 1.1. Цель документа

Единый реестр: **кто (роль) → что (ресурс) → какие действия**. Документ используется для:

- реализации серверного role-guard и целевых кабинетов (`dashboardViewByRole`);
- аудита безопасности (сверка «документ ↔ код» — раздел 6);
- проектирования RLS-политик Supabase (раздел 5.4).

### 1.2. Принципы разграничения доступа

1. **Никогда не доверять клиенту.** Роль, статус заказа, суммы и права передаются/выводятся только на сервере. Факт: данные клиента уже не используются для переходов — переход заказа проверяется машиной состояний `src/lib/order-machine.ts` (`canTransition(current, next, role)`), а роль актора выводится сервером из участия в заказе (`buyerId`/`confectionerId`), а не из запроса.
2. **Серверная проверка на каждом роуте.** Каждый API-роут обязан начинаться с `requireUser()` / `requireRole()` (факт: `src/lib/auth.ts`). Цель: единый role-guard middleware (раздел 5.2), запрет «анонимных» проверок вручную.
3. **Primary role.** У пользователя есть одна первичная роль (highest priority по `ROLE_PRIORITY`) и при необходимости — набор дополнительных. Primary role определяет кабинет (`dashboardViewByRole`) и дефолтный контекст действий.
4. **Мультироли.** Поддерживаются комбинации, например `CUSTOMER + COURIER` (цель). Приоритет проверки прав — по `ROLE_PRIORITY`: первая совпавшая роль из списка пользователя, дающая доступ, разрешает действие.
5. **Deny-by-default.** Всё, что явно не разрешено матрицей, — запрещено. «—» в матрице означает «запрещено, вне зоны ответственности роли» (общая сноска ко всем таблицам).
6. **Неизменяемость финансового следа.** Права на `FinancialTransaction`/`FinancialLedgerEntry` — только чтение (RA) и только у SUPER_ADMIN/ADMIN; исправления — компенсирующими проводками через `recordLedger` (`src/lib/ledger.ts`), а не редактированием.
7. **Сессия не выдаётся до подтверждения почты/2FA** и защищена от шаринга аккаунта (раздел 5.5, целевые правила; в схеме полей пока нет — Gap G5/G6).

---

## 2. Легенда матрицы

Действия:

| Маркер | Действие | Комментарий |
|---|---|---|
| **C** | create | создание записи ресурса |
| **RO** | read-own | чтение только «своих» записей (по `userId`, `buyerId`, `confectionerId` и т.п.) |
| **RA** | read-all | чтение любых записей ресурса |
| **UO** | update-own | изменение только своих записей (для `Order`/`Review` — через машину состояний/правила) |
| **UA** | update-all | изменение любых записей |
| **D** | delete | удаление записи |
| **MOD** | moderate | скрытие/правка контента без удаления (публ./скрыт., правка описаний) |
| **APR** | approve | подтверждение/верификация (сертификация, инспекция, выплаты) |
| **EXP** | export | выгрузка (CSV/отчёт) |

Ресурсы (в скобках — реальные модели/поля, если реализованы):

| Колонка | Ресурс | Реализация |
|---|---|---|
| **Продукт** | витрина/изделия | `Product`, `Category` (факт) |
| **Заказ** | заказы и их события | `Order`, `OrderItem`, `OrderEvent.actorRole`, `ProductionStage`, `OrderMedia` (факт) |
| **Финансы** | ledger и споры | `FinancialTransaction`, `FinancialLedgerEntry`, `Dispute.status` (факт) |
| **Рецепты** | маркетплейс рецептов | модель в схеме **отсутствует** (цель; в `ledger.ts` уже есть `RECIPE_SALE`, `AUTHOR_ESCROW`, `LOYALTY_LIABILITY`, `GIFT_CERT_LIABILITY`) |
| **Отзывы** | оценки сделок | `Review` (факт) |
| **Пользователи** | аккаунты | `User.role String @default("BUYER")`, `Session` (факт) |
| **CMS** | контент платформы | модель/разрешения **отсутствуют** (цель) |
| **Аналитика** | отчёты и метрики | `ConfectionerProfile`-статистика (частично, факт) |
| **Выплаты** | Payout | `Payout.status REQUESTED|APPROVED|PROCESSING|PAID|FAILED|CANCELLED` (факт) |
| **Модерация** | проверки контента/документов | `ConfectionerProfile.verified`, `Dispute` (частично, факт) |
| **Чат** | сообщения | `Message.isSystem`, `CakeRequest`, `RequestOffer` (факт) |

Общая сноска ко всем «—»: **ресурс/действие вне зоны ответственности роли, запрещено по умолчанию (deny-by-default).** Частные причины помечены нумерованными сносками под таблицами.

Кабинет: в строке каждой роли указан целевой `dashboardViewByRole`. **Факт по всем 31 роли: dashboard-кабинеты в коде не реализованы** (поиск `dashboard` по `src/**` — 0 совпадений); интерфейс разделён по страницам, а не по ролям.

---

## 3. Главная матрица (31 роль)

### 3.1. Группа A — администрирование и спецпроверки (9 ролей)

| # | Роль | Кабинет (цель) | Продукт | Заказ | Финансы | Рецепты¹ | Отзывы | Пользователи | CMS¹ | Аналитика | Выплаты | Модерация | Чат |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | SUPER_ADMIN | dashboard-admin | C, RA, UA, D, EXP | C, RO, RA, UA, D, EXP | RO, RA, EXP | C, RO, RA, UA, D, EXP | RA, MOD, D, EXP | C, RO, RA, UA, D, EXP | C, RO, UA, D, EXP | RA, EXP | RO, RA, APR, EXP | RO, MOD, APR, EXP | RA, MOD |
| 2 | ADMIN | dashboard-admin | C, RA, UA, D | C, RO, RA, UA, EXP | RO, RA, EXP | C, RO, RA, UA, D | RA, MOD, D, EXP | C, RO, RA, UA, EXP² | C, RO, UA, D | RA, EXP | RO, RA, APR, EXP | RO, MOD, APR, EXP | RA, MOD |
| 3 | INSPECTOR | dashboard-admin | RO, RA, EXP | RO | — | RO, RA, EXP | RO, RA | RO, UO | — | RO, EXP | — | RO, APR, EXP | RO |
| 4 | FRANCHISEE | dashboard-admin | RO³ | RO³ | RO³ | — | RO³ | UO | — | RO³, EXP | — | — | RO³ |
| 5 | CERTIFICATION_AGENT | dashboard-admin | RO | — | — | RO, RA | RO | RO, UO | — | — | — | RO, APR, EXP⁴ | RO |
| 6 | QUALITY_INSPECTOR | dashboard-admin | RO, RA | RO⁵ | — | RO | RO | RO, UO | — | — | — | RO, APR | RO |
| 7 | NUTRITIONIST | dashboard-admin | UO⁶ | — | — | RO, APR⁷ | RO | RO, UO | RO | — | — | RO | RO |
| 8 | MODERATOR | dashboard-admin | RA, MOD, UO⁸ | RO | — | RA, MOD | RA, MOD, D | RO | RO, MOD | RO | — | RA, MOD, APR | RA, MOD |
| 9 | SUPPORT | dashboard-admin | RO | RO, RA | RO | RO | RO | RO, UO | — | — | RO | RO⁹ | RA, C |

**Сноски к 3.1:**
1. Ресурсы «Рецепты» и «CMS» в текущей схеме отсутствуют (25 моделей не содержат Recipe/CMS); права заданы для целевого состояния. Финансовый след рецептов/лояльности уже предусмотрен в `src/lib/ledger.ts` (`RECIPE_SALE`, `AUTHOR_ESCROW`, `LOYALTY_LIABILITY`, `GIFT_CERT_LIABILITY`) — Gap G6.
2. ADMIN **не** удаляет пользователей (D) — разделение полномочий с SUPER_ADMIN (снижение риска массового удаления).
3. FRANCHISEE видит **только данные своих франчайзи-точек** (фильтр по привязке точка→франчайзи, целевое поле `FranchiseeUnit.franchiseeId` — Gap G6).
4. CERTIFICATION_AGENT подтверждает (APR) документы соответствия/сертификаты кондитеров и поставщиков.
5. QUALITY_INSPECTOR видит заказы в статусе `QUALITY_CHECK` (модель `Order.status` — строка, переход из `IN_PRODUCTION` делает MASTER, `src/lib/order-machine.ts`).
6. NUTRITIONIST правит **только** поля `Product.composition` и `Product.allergens`.
7. NUTRITIONIST подтверждает нутрициологическую корректность рецепта (APR) перед публикацией.
8. MODERATOR при модерации правит только контентные поля (`title`, `description`, `imagesJson`), не цены и не владельца.
9. SUPPORT не имеет права менять решения — только эскалация в `Dispute`/модераторам (комментарии через `DisputeEvent`).

### 3.2. Группа B — B2B и партнёры (10 ролей)

| # | Роль | Кабинет (цель) | Продукт | Заказ | Финансы | Рецепты¹ | Отзывы | Пользователи | CMS¹ | Аналитика | Выплаты | Модерация | Чат |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 10 | CORPORATE_CLIENT | dashboard-customer | RO | C, RO, UO¹⁰ | RO | RO | C, RO, UO, D | UO | — | — | — | — | C, RO |
| 11 | WHOLESALER | dashboard-customer | RO | C, RO | RO | — | C, RO | UO | — | RO | — | — | C, RO |
| 12 | FOOD_SERVICE | dashboard-customer | RO | C, RO | RO | — | C, RO | UO | — | RO | — | — | C, RO |
| 13 | EVENT_ORGANIZER | dashboard-customer | RO | C, RO | RO | — | C, RO | UO | — | RO | — | — | C, RO |
| 14 | PICKUP_POINT | dashboard-extra | RO | RO, UO¹¹ | RO | — | — | UO | — | RO | RO | — | C, RO |
| 15 | VENUE_OWNER | dashboard-extra | RO | RO | RO | — | — | UO | — | RO | RO | — | C, RO |
| 16 | ANIMATOR_AGENCY | dashboard-extra | RO | C, RO | RO | — | C, RO | UO | — | RO | — | — | C, RO |
| 17 | RECREATION_CENTER | dashboard-extra | RO | RO | RO | — | — | UO | — | RO | RO | — | C, RO |
| 18 | KIDS_CLUB | dashboard-extra | RO | RO | RO | — | — | UO | — | RO | RO | — | C, RO |
| 19 | STUDIO | dashboard-confectioner | C, RO, UO, D¹² | RO, UO¹³ | RO | RO | RO | UO | — | RO | C, RO | — | C, RO |

**Сноски к 3.2:**
1. См. сноску 1 к 3.1 (ресурс отсутствует в схеме — целевое состояние).
10. CORPORATE_CLIENT: UO по заказу — только через машину состояний: `CANCELLED` до/после оплаты, подтверждение получения `COMPLETED`, открытие `DISPUTED` (см. `TRANSITIONS` в `src/lib/order-machine.ts`). Остальные «—» — по общей сноске к разделу 2.
11. PICKUP_POINT: целевое — подтверждение выдачи (`HANDED_OVER` + сверка `Order.handoverCode`) для заказов `deliveryType = 'PICKUP'`, назначенных на точку. Факт: передачу сегодня фиксирует только `MASTER` (`/api/orders/[id]`, проверка `role !== 'MASTER'`).
12. STUDIO: тот же контракт прав, что у CONFECTIONER, — studio-вариант `ConfectionerProfile.activityType = 'STUDIO'`; D — только деактивация собственных изделий (`isActive = false`).
13. STUDIO/CONFECTIONER: UO по заказу — переходы `ACCEPTED`, `IN_PRODUCTION`, `QUALITY_CHECK→READY|IN_PRODUCTION`, `READY→HANDOVER_PENDING`, `HANDOVER_PENDING→HANDED_OVER`, `CANCELLED` (MASTER-ветки `TRANSITIONS`).

### 3.3. Группа C — исполнители и контент (9 ролей)

| # | Роль | Кабинет (цель) | Продукт | Заказ | Финансы | Рецепты¹ | Отзывы | Пользователи | CMS¹ | Аналитика | Выплаты | Модерация | Чат |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 20 | SUPPLIER | dashboard-supplier | C, RO, UO, D¹⁴ | RO¹⁵ | RO | — | RO | UO | — | RO | C, RO | — | C, RO |
| 21 | RECIPE_DEVELOPER | dashboard-recipe-developer | — | — | RO | C, RO, UO, D | RO | UO | RO | RO | C, RO | — | C, RO |
| 22 | LOYALTY_PARTNER | dashboard-loyalty-partner | RO | RO | RO¹⁶ | — | — | UO | — | RO | RO | — | RO |
| 23 | CONFECTIONER | dashboard-confectioner | C, RO, UO, D | RO, UO¹³ | RO | RO | C, RO¹⁷ | UO | — | RO | C, RO | — | C, RO |
| 24 | COURIER | dashboard-courier | RO | RO, UO¹⁸ | RO | — | RO¹⁹ | UO | — | RO | C, RO | — | C, RO |
| 25 | BLOGGER | dashboard-extra | RO | RO | RO | RO | C | UO | C, RO, UO | RO | — | — | C, RO |
| 26 | TASTER | dashboard-extra | RO | C, RO | — | RO | C, RO | UO | — | — | — | — | C, RO |
| 27 | COPYWRITER | dashboard-extra | UO²⁰ | — | — | — | — | UO | C, RO, UO | RO | — | — | C, RO |
| 28 | AI_ASSISTANT | dashboard-extra | RO | RO | — | RO | RO | — ²¹ | RO | — | — | — | C²² |

**Сноски к 3.3:**
1. См. сноску 1 к 3.1 (ресурс отсутствует в схеме — целевое состояние).
14. SUPPLIER: только **свои** позиции ингредиентов/кампаний (созданные этим `User.id`); D — только деактивация своих позиций.
15. SUPPLIER: только заказы, содержащие его позиции (целевая связь `OrderItem.supplierId` — Gap G7).
16. LOYALTY_PARTNER: RO по операциям с баллами (`LOYALTY_LIABILITY` в `ledger.ts`), полных сумм сделки не видит.
17. CONFECTIONER: C по отзывам — целевой «ответ кондитера на отзыв»; поле ответа в модели `Review` отсутствует — Gap G7.
18. COURIER: целевое — подтверждение доставки `HANDED_OVER` для назначенных доставок (целевое поле `Order.courierId` — Gap G7). Факт: `HANDOVER_PENDING→HANDED_OVER` разрешён только `MASTER` (проверка `role !== 'MASTER'` в `/api/orders/[id]`).
19. COURIER: RO отзывов — только оценка доставки `Review.deliveryScore` по своим доставкам; создавать отзывы не может.
20. COPYWRITER: UO — только `title`/`description` товаров из назначенных ему задач.
21. AI_ASSISTANT — служебная серверная роль: действует через backend с сервисным токеном, **не имеет пользовательской сессии** (`Session` ей не выдаётся), поэтому UO/C по `User` невозможны.
22. AI_ASSISTANT: C по чату — только системные сообщения (`Message.isSystem = true`).

### 3.4. Группа D — покупатели и гости (2 роли)

| # | Роль | Кабинет (цель) | Продукт | Заказ | Финансы | Рецепты¹ | Отзывы | Пользователи | CMS¹ | Аналитика | Выплаты | Модерация | Чат |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 29 | CUSTOMER | dashboard-customer | RO | C, RO, UO¹⁰ | RO | RO²³ | C, RO, UO, D | RO, UO | — | — | — | — | C, RO |
| 30 | GUEST | — (без кабинета) | RO²⁴ | — | — | RO²⁵ | RO | — | RO²⁶ | — | — | — | — |

**Сноски к 3.4:**
1. См. сноску 1 к 3.1.
10. CUSTOMER: UO по заказу — через машину состояний: `CANCELLED`, `COMPLETED` (подтверждение получения), `DISPUTED` (BUYER-ветки `TRANSITIONS`).
23. CUSTOMER: RO рецептов — просмотр и покупка целевых рецептов (оплата `RECIPE_SALE`, эскроу автора `AUTHOR_ESCROW` — уже в `ledger.ts`).
24. GUEST: RO — только публичный каталог (`Product.isActive = true`), без персональных данных кондитера до оплаты.
25. GUEST: RO — только публичное превью рецептов.
26. GUEST: RO — только публичные CMS-страницы.

> **Примечание по нумерации.** Целевой `ROLE_PRIORITY` из ТЗ содержит ровно 30 перечисленных имён; в ТЗ заявлено «31 роль, 31-я — GUEST». В перечне выше — 30 именованных ролей; при сверке с владельцем проверить, не пропущена ли в списке отдельная роль (например, различение `CUSTOMER` и базового `BUYER` из факта). См. раздел 8, вопрос Q1.

### 3.5. Приоритет и мультироли (цель)

- `ROLE_PRIORITY` (по убыванию) — порядок следования ролей в разделах 3.1–3.4 (SUPER_ADMIN → … → CUSTOMER → GUEST).
- Primary role = первая роль пользователя в `ROLE_PRIORITY`. Пример: пользователь `CUSTOMER + COURIER` получает кабинет `dashboard-customer` (CUSTOMER старше COURIER в приоритете), но серверные права по доставкам берутся из роли COURIER.
- Все проверки прав выполняются по **сумме ролей** пользователя, а кабинет — по primary role.

---

## 4. Описание ролей

### 4.1. Администрирование и спецпроверки

- **SUPER_ADMIN** — владелец платформы; полный доступ, включая удаление пользователей и CMS.
- **ADMIN** — операционный администратор маркетплейса: модерация, выплаты, поддержка споров; без удаления пользователей.
- **INSPECTOR** — санитарный/регуляторный инспектор: аудит каталога, рецептов и производственных данных (экспорт для надзорных органов).
- **FRANCHISEE** — франчайзи Conditera: операционный обзор и аналитика **только своих** точек.
- **CERTIFICATION_AGENT** — проверяет и подтверждает сертификаты/документы соответствия кондитеров и поставщиков.
- **QUALITY_INSPECTOR** — независимая проверка качества изделий на этапе `QUALITY_CHECK`; подтверждает/отклоняет качество.
- **NUTRITIONIST** — нутрициолог: валидирует состав, аллергены и нутрициологию рецептов перед публикацией.
- **MODERATOR** — модератор контента: фото, описания, отзывы, чаты; скрывает/правит, не удаляет аккаунты.
- **SUPPORT** — поддержка: чтение заказов, финансов, чатов; отвечает пользователю, эскалирует споры.

### 4.2. B2B и партнёры

- **CORPORATE_CLIENT** — корпоративный закупщик: заказы тортов/наборов для компаний, корпоративные отчёты.
- **WHOLESALER** — оптовый закупщик: крупные партии кондитерских изделий со скидками объёма.
- **FOOD_SERVICE** — HoReCa: рестораны/кафе, закупающие десерты для меню.
- **EVENT_ORGANIZER** — организатор мероприятий: массовые заказы «сладких столов» под событие.
- **PICKUP_POINT** — пункт выдачи: принимает и выдаёт заказы `deliveryType = 'PICKUP'`, сверяет `handoverCode`.
- **VENUE_OWNER** — владелец площадки: принимает заказы на площадку, видит аналитику по своим площадкам.
- **ANIMATOR_AGENCY** — агентство аниматоров: партнёрские услуги на мероприятиях, сопутствующие заказам.
- **RECREATION_CENTER** — база отдыха/центр развлечений: партнёр площадки с выплатами за размещённые заказы.
- **KIDS_CLUB** — детский клуб: партнёр для детских мероприятий с кондитерской частью.
- **STUDIO** — кондитерская студия: полноценный продавец с тем же контрактом прав, что CONFECTIONER.

### 4.3. Исполнители и контент

- **SUPPLIER** — поставщик ингредиентов/упаковки: управляет своими позициями и кампаниями, получает выплаты.
- **RECIPE_DEVELOPER** — автор рецептов: публикует рецепты в маркетплейс рецептов, получает выплаты через эскроу автора.
- **LOYALTY_PARTNER** — партнёр программы лояльности: начисление/списание баллов, отчёты по операциям.
- **CONFECTIONER** — кондитер: производит изделия, ведёт витрину, принимает/готовит/передаёт заказы, запрашивает выплаты.
- **COURIER** — курьер: доставляет заказы, подтверждает передачу, получает выплаты за доставку.
- **BLOGGER** — блогер: публикует CMS-материалы (обзоры), получает бонусы.
- **TASTER** — дегустатор: заказывает образцы и пишет дегустационные отзывы.
- **COPYWRITER** — копирайтер: правит тексты карточек товаров и CMS по назначенным задачам.
- **AI_ASSISTANT** — служебная серверная роль ИИ-помощника: читает контент, пишет системные сообщения чата; без пользовательской сессии.

### 4.4. Покупатели и гости

- **CUSTOMER** — покупатель: витрина, заказы, эскроу-оплата, отзывы, споры, покупка рецептов.
- **GUEST** — гость без сессии: публичный каталог, превью рецептов и CMS; всё персональное — запрещено.

---

## 5. Реализация в коде

### 5.1. Факт: где проверяются права сегодня

- **Сессия** — `src/lib/auth.ts`: cookie `conditera_session` (httpOnly, sameSite=lax, TTL 30 дней), токен `randomBytes(32)` в модели `Session` (`token @unique`, `expiresAt`). Пароли — scrypt (`hashPassword`/`verifyPassword`).
- **Проверки** — `requireUser()` (401 без сессии), `requireRole('BUYER'|'CONFECTIONER'|'ADMIN')` (403 при несовпадении). Вызов `requireRole` есть только в `/api/payouts` (POST и PATCH — `CONFECTIONER`).
- **Инлайн-проверки роли** — вручную в отдельных роутах: `user.role !== 'CONFECTIONER'` (`/api/confectioner/products` POST, `/api/confectioner/profile` PUT), `user.role !== 'ADMIN'` (`/api/orders/[id]/dispute` PATCH).
- **Машина состояний** — `src/lib/order-machine.ts`: `canTransition(current, next, role)`, `ActorRole = 'BUYER' | 'MASTER' | 'SYSTEM'`; роль актора выводится сервером из участия (`buyerId`/`confectionerId`), переходы журналируются в `OrderEvent.actorRole`.
- **Финансы** — `src/lib/ledger.ts`: `recordLedger` с `assertBalanced` (двойная запись), идемпотентность по `idempotencyKey` (`FinancialTransaction.idempotencyKey @unique`).
- **Выплаты** — `/api/payouts`: POST проверяет `ConfectionerProfile.balanceKopecks`, атомарное списание + проводки `payoutLines` в одной `$transaction`; PATCH — отмена только в статусе `REQUESTED` и только владельцем.

### 5.2. Цель: серверный role-guard middleware

Единая точка проверки для всех роутов (вместо ручных `user.role !== 'X'`):

```ts
// (цель) src/lib/rbac.ts — скелет, реализация после внедрения userRoles
import { requireUser } from '@/lib/auth'
import { hasAnyRole, type UserRole } from '@/lib/roles'

export async function requireRoles(...allowed: UserRole[]) {
  const user = await requireUser()
  const roles = await userRolesOf(user.id) // UserRoleAssignment (цель)
  if (!hasAnyRole(roles, allowed)) throw new ApiError(403, 'Недостаточно прав для этого действия')
  return { user, roles }
}
```

Требования к guard-у: (1) проверка по сумме ролей + `ROLE_PRIORITY`; (2) проверка владения ресурсом отдельным шагом (ownership-check), а не смешивание с ролью; (3) запрет «публичных» mutating-роутов без сессии; (4) аудит-лог отказов 403.

### 5.3. Правила для существующих API-роутов

Формат: роут → роли (цель) → действия. «Факт» — как проверяется сегодня.

| Роут | Роли (цель) | Действия/правила | Факт |
|---|---|---|---|
| `POST /api/auth/register` | публично → CUSTOMER (дефолт), CONFECTIONER | создание аккаунта; выдача роли — только из whitelist, не из тела запроса без валидации | факт: zod `role: z.enum(['BUYER','CONFECTIONER']).default('BUYER')`; выдача `ADMIN`/иных через API запрещена |
| `POST /api/auth/login`, `POST /api/auth/logout` | публично / сессия | login — после подтверждения email (цель); logout — удаление своей `Session` | факт: подтверждений нет (Gap G4) |
| `GET /api/auth/me` | любая авторизованная | RO своего профиля и ролей | факт: возвращает `user.role` |
| `GET/POST/PATCH/DELETE /api/cart` | CUSTOMER, GUEST-переход, все B2B-покупатели | RO/UO/D **только** своих `CartItem` (`userId`) | факт: `requireUser` + фильтр `userId` |
| `GET /api/catalog`, `/api/catalog/categories`, `/api/catalog/products/[id]` | публично (GUEST) | RO только `isActive = true` | факт: публично |
| `GET /api/masters` | публично (GUEST) | RO только `role = 'CONFECTIONER'` и `profile.verified` | факт: where по role+profile |
| `GET/POST/PUT /api/confectioner/products` | CONFECTIONER, STUDIO, SUPPLIER¹ | C/UO/D только своих изделий (`confectionerId = user.id`) | факт: POST/PUT проверяют `user.role !== 'CONFECTIONER'`; владение проверяется по изделию |
| `GET/PUT /api/confectioner/profile` | CONFECTIONER, STUDIO | UO своего `ConfectionerProfile` | факт: PUT — инлайн-проверка роли |
| `GET /api/confectioner/stats` | CONFECTIONER, STUDIO, FRANCHISEE² | RO своей аналитики | факт: только `requireUser` — **проверка роли отсутствует** (Gap G7) |
| `GET/POST /api/orders`, `GET/PATCH /api/orders/[id]` | CUSTOMER/B2B-покупатели (BUYER-ветка), CONFECTIONER/STUDIO (MASTER-ветка) | RO своих; PATCH — переходы только через `canTransition` | факт: роль актора выводится из участия; `OrderEvent.actorRole` журналируется |
| `POST/PATCH /api/orders/[id]/dispute` | CUSTOMER (открытие), ADMIN/SUPPORT³ (решение) | открытие `Dispute.status='OPEN'`; решение — `RESOLVED_FOR_BUYER/RESOLVED_FOR_SELLER/CLOSED` только админ-ролью | факт: открытие/чтение — владелец или `ADMIN`; решение — `user.role !== 'ADMIN'` → 403 |
| `GET/POST /api/orders/[id]/media` | участники заказа | RO/C только по своим заказам | факт: `requireUser` + проверка участия |
| `POST /api/orders/[id]/review` | CUSTOMER, B2B-покупатели | C только по своему завершённому (`COMPLETED`) заказу | факт: проверка участия + статуса |
| `GET/POST /api/orders/[id]/stages` | CONFECTIONER/STUDIO (C), участники (RO) | отметка `ProductionStage` только мастером | факт: проверка участия |
| `GET/POST/PATCH /api/payouts` | CONFECTIONER, STUDIO, COURIER, SUPPLIER, RECIPE_DEVELOPER⁴ | C (REQUESTED) с проверкой `balanceKopecks`; PATCH — отмена своего `REQUESTED`; APR (APPROVED/PAID) — только ADMIN/SUPER_ADMIN (цель) | факт: POST/PATCH — `requireRole('CONFECTIONER')`; **эндпоинт подтверждения выплаты в API отсутствует** (Gap G8) |
| `GET/POST /api/messages` | участники заказа/заявки; SUPPORT (RA всех); AI_ASSISTANT (isSystem) | C/RO только в своих тредах `Message.orderId`/`requestId` | факт: `requireUser` + проверка принадлежности |
| `GET/POST /api/requests`, `GET/PATCH /api/requests/[id]`, `GET/POST /api/requests/[id]/offers` | CUSTOMER (C/RO/UO своих), CONFECTIONER с `verified = true` (offers) | рассылка заявки — только верифицированным кондитерам | факт: master-режим фильтрует `role = 'CONFECTIONER'` + `profile.verified` |
| `GET/POST /api/notifications` | любая авторизованная | RO/UO (read) только своих `Notification` | факт: `requireUser` + `userId` |
| `GET/POST/DELETE /api/favorites` | CUSTOMER, B2B | RO/C/D только своих `Favorite` (`@@unique([userId, productId])`) | факт: `requireUser` + `userId` |

Сноски: ¹ SUPPLIER — только свои позиции/кампании. ² FRANCHISEE — агрегат только своих точек. ³ SUPPORT — подготовка решения (черновик), финальное решение — ADMIN. ⁴ Роли получателей выплат расширяются целевым состоянием; механика идемпотентности (`idempotencyKey`) сохраняется.

### 5.4. Цель: Supabase RLS (правило — RLS никогда не отключается)

Целевое состояние предполагает миграцию с SQLite на PostgreSQL/Supabase (Prisma `enum` не поддерживается провайдером sqlite — см. Gap G3; RLS — фича Postgres). Политики-эталоны для пользовательских таблиц:

```sql
-- Примеры целевых политик (цель). RLS включён навсегда; отключение запрещено.

alter table "CartItem" enable row level security;
create policy "cart_own" on "CartItem"
  for all using (auth.uid() = "userId") with check (auth.uid() = "userId");

alter table "Order" enable row level security;
create policy "order_participant_read" on "Order"
  for select using (auth.uid() in ("buyerId", "confectionerId")
                    or exists (select 1 from "UserRoleAssignment" u
                               where u."userId" = auth.uid()
                                 and u.role in ('SUPER_ADMIN','ADMIN','SUPPORT')));
create policy "order_buyer_mutate" on "Order"
  for update using (auth.uid() = "buyerId")
  with check (auth.uid() = "buyerId");

alter table "Review" enable row level security;
create policy "review_buyer_own" on "Review"
  for all using (auth.uid() = "buyerId") with check (auth.uid() = "buyerId");

alter table "Message" enable row level security;
create policy "message_thread_participant" on "Message"
  for all using (
    exists (select 1 from "Order" o where o.id = "Message"."orderId"
            and auth.uid() in (o."buyerId", o."confectionerId"))
    or exists (select 1 from "CakeRequest" r where r.id = "Message"."requestId"
               and auth.uid() = r."buyerId")
    or exists (select 1 from "UserRoleAssignment" u
               where u."userId" = auth.uid() and u.role in ('SUPER_ADMIN','ADMIN','SUPPORT','MODERATOR'))
  );

alter table "Payout" enable row level security;
create policy "payout_own_read" on "Payout"
  for select using (auth.uid() = "confectionerId"
                    or exists (select 1 from "UserRoleAssignment" u
                               where u."userId" = auth.uid()
                                 and u.role in ('SUPER_ADMIN','ADMIN')));

alter table "FinancialLedgerEntry" enable row level security;
-- журнал неизменяем: никаких insert/update/delete политик для клиентских ролей
create policy "ledger_admin_read" on "FinancialLedgerEntry"
  for select using (exists (select 1 from "UserRoleAssignment" u
                            where u."userId" = auth.uid()
                              and u.role in ('SUPER_ADMIN','ADMIN')));
```

### 5.5. Сессии: подтверждение почты/2FA и защита от шаринга аккаунта

Правила (цель):

1. **Никогда не выдавать сессию до подтверждения почты** (`User.emailConfirmedAt IS NOT NULL`); для админ-ролей — до прохождения 2FA (`User.twofaEnabled` + проверка кода при login). В `createSession` добавить серверную проверку перед выдачей cookie.
2. **Одна активная сессия на устройство**: `Session.deviceId`; повторный login на том же устройстве ротирует токен (старый `Session` инвалидируется, `rotatedFrom` — аудиторский след).
3. **Лимит устройств**: не более N (цель: 5) активных `Session` на пользователя; при превышении инвалидируются самые старые.
4. **Rotация token**: периодическая ротация (цель: при каждом login и по TTL-половине), старый токен удаляется.
5. **Факт сегодня:** `Session` содержит только `id, token, userId, expiresAt, createdAt`; deviceId/лимитов/ротации/полей подтверждения нет (Gaps G5, G6). Аккаунт можно расшарить неограниченным числом устройств.

### 5.6. Mermaid: поток проверки прав (цель)

```mermaid
flowchart TD
    A["HTTP-запрос с cookie conditera_session"] --> B{"Session найдена и не истекла?"}
    B -- "нет" --> X["401 Требуется авторизация"]
    B -- "да" --> C["getCurrentUser: загрузка User, userRoles, ConfectionerProfile"]
    C --> D{"emailConfirmedAt установлен и 2FA пройдена?"}
    D -- "нет" --> Y["403 Сессия недействительна до подтверждения"]
    D -- "да" --> E{"Устройство в лимите? deviceId совпадает?"}
    E -- "нет" --> Y
    E -- "да" --> F["role-guard: сумма ролей x ROLE_PRIORITY x матрица прав"]
    F -- "запрещено" --> Z["403 Недостаточно прав, аудит 403"]
    F -- "разрешено" --> G{"Ресурс персональный? Владение по userId, buyerId, confectionerId"}
    G -- "не владелец и нет RA" --> Z
    G -- "владелец или RA" --> H["Handler: canTransition, recordLedger, идемпотентность"]
    H --> I["200 + запись OrderEvent.actorRole, Notification"]
```

---

## 6. Gaps: расхождения документ ↔ код

| ID | Документ (цель) | Код (факт) | Риск |
|---|---|---|---|
| G1 | 31 роль + `ROLE_PRIORITY`, primary role | `User.role String @default("BUYER")` — только `BUYER \| CONFECTIONER \| ADMIN`; `ActorRole = 'BUYER' \| 'MASTER' \| 'SYSTEM'` только для заказа | B2B/спецроли невозможны без мультирольной модели |
| G2 | Типизированный реестр ролей (enum) | роли — «magic strings» без единого типа/константы | опечатки ролей не ловятся компилятором |
| G3 | Целевой enum `UserRole` | datasource `sqlite` — Prisma **не поддерживает enum** на SQLite | нужен реестр-константа в коде и/или миграция на PostgreSQL (обязательно для RLS, п. 5.4) |
| G4 | Мультироли (`CUSTOMER + COURIER`) | одна строка `role`; связей/массивов ролей нет | нет primary/secondary ролей, нет `dashboardViewByRole` |
| G5 | Сессия не выдаётся до подтверждения email/2FA | полей `emailConfirmedAt`, `twofaEnabled` в `User` нет; login выдаёт сессию сразу | unverified-аккаунты получают доступ |
| G6 | Защита от шаринга аккаунта (deviceId, лимит устройств, ротация) | `Session` — только `token, userId, expiresAt, createdAt` | один токен = неограниченный шаринг |
| G7 | Ресурсы Recipe, CMS, права на них | моделей `Recipe`, CMS-разрешений в схеме нет; при этом `ledger.ts` уже знает `RECIPE_SALE`, `AUTHOR_ESCROW`, `LOYALTY_LIABILITY`, `GIFT_CERT_LIABILITY` | финансовые проводки без сущностей-источников |
| G8 | Подтверждение выплат (APR: `APPROVED/PROCESSING/PAID`) | `/api/payouts` реализует только `REQUESTED` и `CANCELLED`; админ-подтверждения нет | `Payout.status` застревает в `REQUESTED` |
| G9 | `/api/confectioner/stats` — только CONFECTIONER/STUDIO | роут проверяет лишь `requireUser`, роль не проверяется | любой авторизованный пользователь видит статистику кондитера (по владению профилем) |
| G10 | Целевые dashboard-кабинеты (8 шт.) | в `src/**` нет ни одного `dashboard` | UI не разделён по ролям |

### Предлагаемые Prisma-диффы (аддитивные, НЕ применять, миграции не выполнять)

**Дифф 1 — реестр ролей в коде** (SQLite не поддерживает Prisma enum, поэтому единый источник истины — TS-константа; значения совпадают с целевым `ROLE_PRIORITY`):

```diff
--- /dev/null
+++ src/lib/roles.ts
@@
+// Реестр ролей RBAC (цель). Порядок = ROLE_PRIORITY (первая — высший приоритет).
+// Примечание: prisma/sqlite не поддерживает enum, поэтому роль хранится как
+// String с валидацией по этому реестру (zod: z.enum(USER_ROLES)).
+export const USER_ROLES = [
+  'SUPER_ADMIN',
+  'ADMIN',
+  'INSPECTOR',
+  'FRANCHISEE',
+  'CERTIFICATION_AGENT',
+  'QUALITY_INSPECTOR',
+  'NUTRITIONIST',
+  'MODERATOR',
+  'SUPPORT',
+  'CORPORATE_CLIENT',
+  'WHOLESALER',
+  'FOOD_SERVICE',
+  'EVENT_ORGANIZER',
+  'PICKUP_POINT',
+  'VENUE_OWNER',
+  'ANIMATOR_AGENCY',
+  'RECREATION_CENTER',
+  'KIDS_CLUB',
+  'STUDIO',
+  'SUPPLIER',
+  'RECIPE_DEVELOPER',
+  'LOYALTY_PARTNER',
+  'CONFECTIONER',
+  'COURIER',
+  'BLOGGER',
+  'TASTER',
+  'COPYWRITER',
+  'AI_ASSISTANT',
+  'CUSTOMER',
+  'GUEST',
+] as const
+
+export type UserRole = (typeof USER_ROLES)[number]
+
+export const ROLE_PRIORITY: readonly UserRole[] = USER_ROLES
+
+export function hasAnyRole(userRoles: UserRole[], allowed: UserRole[]): boolean {
+  return userRoles.some((r) => allowed.includes(r))
+}
```

**Дифф 2 — мультироли и подтверждение аккаунта** (`prisma/schema.prisma`, только аддитивные поля/модель; не ломает существующие модели):

```diff
@@ prisma/schema.prisma (модель User)
 model User {
   id           String   @id @default(cuid())
   email        String   @unique
   passwordHash String
   name         String
   phone        String?
   role         String   @default("BUYER") // BUYER | CONFECTIONER | ADMIN
   city         String?
   createdAt    DateTime @default(now())
   updatedAt    DateTime @updatedAt
+
+  // --- RBAC (цель): первичная роль продублирована из UserRoleAssignment с isPrimary = true ---
+  primaryRole      String?   // значение из USER_ROLES (src/lib/roles.ts); sqlite без enum
+
+  // --- Подтверждение аккаунта (цель): сессия не выдаётся до подтверждения ---
+  emailConfirmedAt DateTime?
+  phoneConfirmedAt DateTime?
+  twofaEnabled     Boolean   @default(false)
+  twofaSecret      String?   // секрет TOTP (шифруется на уровне приложения)
+
+  userRoles UserRoleAssignment[]

   profile        ConfectionerProfile?
   products       Product[]
@@
   ledgerActor    FinancialTransaction[]

   @@index([role])
+  @@index([primaryRole])
 }
```

```diff
@@ prisma/schema.prisma (новая модель, добавить рядом с User)
+// Мультироли (цель): одна первичная + дополнительные.
+// Права = сумма ролей; кабинет = primaryRole по ROLE_PRIORITY.
+model UserRoleAssignment {
+  id          String   @id @default(cuid())
+  userId      String
+  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
+  role        String   // значение из USER_ROLES (src/lib/roles.ts); sqlite без enum
+  isPrimary   Boolean  @default(false)
+  grantedAt   DateTime @default(now())
+  grantedById String?  // кем выдана (SUPER_ADMIN/ADMIN)
+
+  @@unique([userId, role])
+  @@index([role])
+}
```

**Дифф 3 — защита сессий** (`prisma/schema.prisma`, модель Session, аддитивные поля):

```diff
@@ prisma/schema.prisma (модель Session)
 model Session {
   id        String   @id @default(cuid())
   token     String   @unique
   userId    String
   user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
   expiresAt DateTime
   createdAt DateTime @default(now())
+
+  // --- Защита от шаринга аккаунта (цель) ---
+  deviceId     String    @default("")  // идентификатор устройства (fingerprint/uuid из клиента, проверяется на сервере)
+  deviceLabel  String?   // человекочитаемое имя устройства
+  lastSeenAt   DateTime  @default(now())
+  rotatedFrom  String?   // token предшествующей сессии (ротация токенов, аудиторский след)
+  ip           String?
+  userAgent    String?
+  confirmed2FA Boolean   @default(false) // 2FA-код подтверждён при выдаче этой сессии
+
+  @@index([userId])
+  @@index([deviceId])
 }
```

Все три диффа аддитивны: не переименовывают и не удаляют существующие поля/модели; `@@unique([userId, role])` допускает частичное внедрение (начать с `primaryRole`, потом заполнять `UserRoleAssignment`). Миграции не выполнялись и выполняться не должны до решения владельца (раздел 8).

---

## 7. Открытые вопросы владельцу

1. **Q1 — состав ролей.** Перечень целевого `ROLE_PRIORITY` содержит 30 имён при заявленных 31 (31-я — GUEST). Пропущенная роль? Различать ли `CUSTOMER` и фактический `BUYER`, или `BUYER` становится алиасом `CUSTOMER`?
   > **Решено 2025-Q4 (сверка с аудитом владельца `РОЛИ_ПРОФИЛИ_ДАШБОРДЫ_ПОЛНОЕ_ОПИСАНИЕ`).** Объединение перечня ТЗ и аудита = ровно 30 именованных ролей; отдельной 31-й не существует. `BUYER` — legacy-алиас `CUSTOMER`. Реестр «роль → профиль → дашборд» для всех 30 ролей: `docs/domain/roles-profiles-dashboards.md` (§2); недостающие в аудите роли (LOYALTY_PARTNER, RECIPE_DEVELOPER, AI_ASSISTANT) специфицированы там же (§4).
2. **Q2 — состав мультиролей.** Какие комбинации разрешены (например, `CUSTOMER+COURIER` поддержана; допустим ли `CONFECTIONER+SUPPLIER`, `ADMIN+MODERATOR`)? Кто выдаёт дополнительные роли и как отзывается primary?
3. **Q3 — лимит устройств.** Сколько одновременных сессий на пользователя (цель в п. 5.5: 5)? Нужен ли пользовательский список устройств с возможностью отзыва?
4. **Q4 — 2FA.** Обязательна ли 2FA для всех админ-ролей (SUPER_ADMIN, ADMIN, INSPECTOR, FRANCHISEE, MODERATOR, SUPPORT) или только для SUPER_ADMIN/ADMIN? Канал — TOTP или SMS?
   > **Частично решено ТЗ v2.0:** 2FA — TOTP, встроена в GoTrue (`auth.mfa_factors`); OAuth Google+Яндекс+VK, Magic Link, email confirmation — всё из коробки. Осталось решить: обязательность 2FA по ролям (политика платформы поверх GoTrue).
   > **Фазовый план ролей (ТЗ v2.0 §7.7/§9, TZ-5):** фаза 1 — 5 кабинетов (CUSTOMER, CONFECTIONER, SUPPLIER, COURIER, ADMIN) + права MODERATOR (модерация отзывов/товаров) и SUPPORT (CRM) без отдельных кабинетов; `public.user_roles` (user_id, role, is_active) + RoleSwitcher. Остальные 25 ролей реестра — фазы 2+.
5. **Q5 — FRANCHISEE-изоляция.** Модель привязки «точка → франчайзи»: нужна ли отдельная модель `FranchiseeUnit` (не в схеме)? Может ли франчайзи заводить кондитеров на своих точках?
6. **Q6 — WHOLESALER/FOOD_SERVICE.** Это покупатели (как в матрице) или продавцы опта? От этого зависит направление прав C по `Product`.
7. **Q7 — подтверждение выплат.** Кто финансово подтверждает `Payout` (`REQUESTED → APPROVED → PROCESSING → PAID`): только ADMIN или автоматизация платёжного провайдера со статусом PROCESSING? Нужен ли ручной шаг SUPER_ADMIN для сумм выше порога?
8. **Q8 — Dispute-эскалация.** Кто переводит `Dispute.status` в `RESOLVED_FOR_BUYER/RESOLVED_FOR_SELLER/CLOSED`: ADMIN единолично или коллегиально (MODERATOR готовит, ADMIN решает)? Участвует ли SUPPORT?
9. **Q9 — COURIER-передача.** Курьер подтверждает `HANDED_OVER` (сейчас только MASTER) — требуется ли код `handoverCode` при этом, и как влияет на эскроу (`MASTER_ESCROW → MASTER_BALANCE`)?
10. **Q10 — платформа.** Целевая БД: остаёмся на SQLite (тогда без Prisma enum и без RLS) или мигрируем на Supabase/PostgreSQL (обязательное условие для RLS из п. 5.4)?
11. **Q11 — AI_ASSISTANT.** Сервисный токен вместо пользователя? Какой объём прав на чтение персональных данных (в матрице — только контент)?
12. **Q12 — GUEST.** Конверсия гостя: корзина без сессии запрещена (факт `requireUser`) — оставляем ли требование регистрации перед добавлением в корзину?
