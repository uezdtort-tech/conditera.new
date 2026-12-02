# Роли и кабинеты — статус внедрения в этом репозитории

> Версия 1.0. Дата: 2026-12-01. Адаптация «Дополнений к канон-документу»
> (upload/roles-cabinets-additions) к текущему MVP-коду: Next.js 16 SPA,
> Prisma + SQLite, кастомная cookie-сессия. Канон-источники:
> `docs/domain/rbac-matrix.md`, `docs/domain/roles-profiles-dashboards.md`.
>
> Обозначения: **В КОДЕ** — реализовано и подключено к UI, данные из реальных
> таблиц; **ХАБ** — роль обслуживается хабом `dashboard-extra` (описание роли,
> доступные разделы, дорожная карта); **ПЛАН** — только в реестре.

---

## 1. Что внедрено (волна 1)

| # | Что | Файлы | Статус |
|---|---|---|---|
| 1 | **Реестр 30 ролей** (канон-источник: метки, группы, приоритеты, статусы, карта кабинетов) | `src/lib/roles.ts`: `ROLES`, `ROLE_REGISTRY`, `ROLE_PRIORITY`, `pickPrimaryRole`, `dashboardViewByRole`, `roleLabel`, `ASSIGNABLE_ROLES` | В КОДЕ |
| 2 | **requireRole с набором ролей** — серверный гвард принимает `string \| string[]`, значения сверяются с реестром | `src/lib/auth.ts` | В КОДЕ |
| 3 | **DashboardShell-каркас**: шапка (заголовок + метка роли) + вкладки; KpiCard, EmptyState, LoadingState, ErrorState, KpiSkeleton, CabinetLoginGate, useTabData (ленивая загрузка раздела с retry) | `src/components/dashboard/shared.tsx` | В КОДЕ |
| 4 | **Кабинет покупателя** (dashboard-buyer): Обзор (KPI: заказы, потрачено, заявки, избранное), Заказы, Заявки, Избранное, Уведомления («отметить все прочитанными»); данные — `/api/orders?role=buyer`, `/api/requests`, `/api/favorites`, `/api/notifications` | `src/components/dashboard/buyer-dashboard.tsx`; view `{ name: 'dashboard' }` в `src/lib/store.ts` + роутер в `src/app/page.tsx` | В КОДЕ |
| 5 | **Кабинет администратора** (dashboard-admin): Обзор (пользователи по ролям, GMV, комиссия, эскроу, заказы по статусам), Пользователи (поиск, фильтр, смена любой роли из реестра, верификация в таблице), Верификация кондитеров (одобрить/снять), Споры (список + переход к заказу), Финансы (обороты по счетам ledger + последние транзакции) | `src/components/dashboard/admin-dashboard.tsx`; API: `/api/admin/overview`, `/api/admin/users` (GET/PATCH), `/api/admin/disputes`, `/api/admin/ledger` — все `requireRole('ADMIN')`, Zod, уведомления пользователю при смене роли/верификации | В КОДЕ |
| 6 | **Хаб расширенных ролей** (dashboard-extra) — обслуживает SUPPLIER, COURIER, MODERATOR, SUPPORT и др.: карточка роли, доступные общие разделы, дорожная карта всех 30 ролей | `src/components/dashboard/extra-dashboard.tsx` | В КОДЕ (ХАБ) |
| 7 | **Роутер кабинетов по роли**: `dashboardViewByRole` → buyer/confectioner/admin/extra/null | `src/components/dashboard/dashboard-router.tsx`; header: «Мой кабинет» / «Управление платформой» / «Кабинет роли» | В КОДЕ |
| 8 | **В-9: баннер верификации** во v2-кабинете кондитера (обзор): «Профиль на проверке» / «Профиль верифицирован» | `src/components/views/cabinet-view.tsx` + `VerificationStatusBanner` | В КОДЕ |
| 9 | **Демо-аккаунты расширенных ролей**: support@conditera.ru (SUPPORT), courier@conditera.ru (COURIER) — вход в один клик из окна входа | `prisma/seed.ts`, `src/components/views/auth-view.tsx` | В КОДЕ |

Проверки волны 1: `tsc --noEmit` чисто, lint без предупреждений, браузерный
смоук-тест всех кабинетов (desktop + mobile).

## 2. Карта «роль → кабинет → статус»

| Роль | Кабинет | Статус |
|---|---|---|
| BUYER (CUSTOMER) | dashboard-buyer | В КОДЕ |
| CONFECTIONER / STUDIO | dashboard-confectioner (`cabinet-view`: обзор, каталог, заказы, заявки, финансы, профиль) | В КОДЕ |
| ADMIN / SUPER_ADMIN | dashboard-admin | В КОДЕ |
| SUPPLIER, COURIER, MODERATOR, SUPPORT, BLOGGER, TASTER, FRANCHISEE, NUTRITIONIST, CORPORATE_CLIENT, COPYWRITER, FOOD_SERVICE, EVENT_ORGANIZER, PICKUP_POINT, WHOLESALER, RECIPE_DEVELOPER, QUALITY_INSPECTOR, CERTIFICATION_AGENT, VENUE_OWNER, INSPECTOR | dashboard-extra | ХАБ |
| ANIMATOR_AGENCY, RECREATION_CENTER, KIDS_CLUB, LOYALTY_PARTNER | dashboard-extra (спецификация ролей — в roles-profiles-dashboards.md §4) | ПЛАН |
| GUEST | кабинет отсутствует (каталог/рецепты читает, действия через окно входа) | сервисная |
| AI_ASSISTANT | кабинет отсутствует (сервисный актор) | сервисная |

Мульти-роли: `pickPrimaryRole` по `ROLE_PRIORITY` готова; в БД сейчас одна
первичная роль (`User.role`), переключатель активной роли — по мере появления
мульти-ролей (В-4 канона).

## 3. Дорожная карта (следующие волны)

1. **Волна 2 (P0):** детализация финансов в кабинете кондитера (эскроу-статус
   по заказу, налоговый режим НПД); payouts-очередь и сверка в кабинете админа;
   RBAC-гварды на все мутирующие роуты (`requireRole`/ownership) вместо
   inline-проверок.
2. **Волна 3 (P1):** первые самостоятельные кабинеты из хаба: SUPPLIER (склад
   и оптовый каталог), COURIER (активные доставки), SUPPORT (тикеты).
3. **Волна 4 (P2):** геймификация CUSTOMER, документооборот CORPORATE_CLIENT,
   SLA/комиссия хранения PICKUP_POINT, SimpleX-каналы.

## 4. История версий

- **v1.0 (2026-12-01):** реестр 30 ролей + DashboardShell + 3 кабинета
  (покупатель, кондитер, админ) + хаб расширенных ролей + admin API +
  баннер верификации + демо-аккаунты SUPPORT/COURIER.
