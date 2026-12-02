# Роли: профили и дашборды — сверка аудита владельца (v2.0) с пакетом «источник истины»

> Дополнение к `docs/domain/rbac-matrix.md`. Версия 1.0.
> Источник: файл владельца `upload/РОЛИ_ПРОФИЛИ_ДАШБОРДЫ_ПОЛНОЕ_ОПИСАНИЕ (1).md`
> (аудит целевой ветки v2.0, датирован 16.08.2026).
> Задача сверки: проверить файл, добавить недостающее, зафиксировать расхождения.

---

## 1. Вердикт по файлу владельца

| Проверка | Результат |
|---|---|
| Кодовая база `src/components/dashboard/` (customer-dashboard 771 строк, confectioner-dashboard 1204 и т.д.) | **В текущем репозитории отсутствует** (`src/components/` содержит только views/ui). Файл описывает целевую ветку v2.0 (Supabase), а не текущий MVP-код |
| Заявленные баги (несуществующий `ProfileSettings`, `@ts-nocheck` ×48, MOCK-данные, `demoRole`) | В текущем репозитории **непроверяемы** — целевых файлов нет. Приняты как вход для плана v2.0 |
| Список ролей | Файл: «26 ролей», в таблице фактически **27 строк** (включая внутреннего INSPECTOR). **Отсутствуют 3 роли** из реестра RBAC-матрицы: `LOYALTY_PARTNER`, `RECIPE_DEVELOPER`, `AI_ASSISTANT` — добавлены ниже (§4) |
| Противоречие «31 роль» (вопрос Q1 RBAC-матрицы) | **Снят.** Объединение перечня ТЗ и аудита владельца = ровно **30 именованных ролей**; отдельной 31-й роли не существует. Фактический `BUYER` (User.role в текущем коде) — legacy-алиас `CUSTOMER` |
| Группировка | 5 базовых + 3 модерации (включая GUEST) + 10 расширенных + 8 нишевых = 26; после добавления 3 ролей — **29 + GUEST = 30** |

```mermaid
flowchart LR
    U["User (user_roles[])"] --> P["Профиль роли (таблица *_profiles)"]
    U --> R["UserRoleAssignment (primary + доп.)"]
    R --> D["Дашборд dashboardViewByRole"]
    P --> D
    D --> T["Tabs (lazy loading, next/dynamic)"]
```

---

## 2. Единый реестр «роль → профиль → дашборд» (30 ролей)

Статусы — из аудита владельца (ветка v2.0). «—» = нет отдельного профиля/дашборда (с обоснованием в колонке «Примечание»).

| # | Роль | Профиль (таблица v2.0) | Дашборд | Tabs | Статус v2.0 | Примечание |
|---|---|---|---|---|---|---|
| 1 | CUSTOMER | `customer_profiles` | CustomerDashboard | 8 | ✅ | заказы, избранное, адреса, бонусы, переговоры, чаты, сертификаты, рефералы |
| 2 | CONFECTIONER | `confectioners` | ConfectionerDashboard | 16 | ✅ | incl. каталог, финансы, налоги, ателье, мастер-классы, дегустации, канал, рецепты, 3D-разрезы, промо |
| 3 | COURIER | `courier_profiles` | CourierDashboard | 6 | ✅ | активные доставки, история, заработок |
| 4 | SUPPLIER | `supplier_profiles` | SupplierDashboard | 8 | ✅ | B2B-заказы, склад (InventoryItem/StockMovement), anti-fraud, CRM кондитеров |
| 5 | ADMIN | — (расширение `profiles` правами) | AdminDashboard | 20+ | ✅ | самый большой кабинет; SUPER_ADMIN отличается только SiteSetting и управлением админами |
| 6 | SUPER_ADMIN | — (через ADMIN) | AdminDashboard | 20+ | ✅ | см. №5 |
| 7 | MODERATOR | `moderator_profiles` | ModeratorDashboard | 7 | ✅ | очереди, жалобы, правила, чёрный список, эскалации |
| 8 | SUPPORT | `operator_profiles` | SupportDashboard (OperatorDashboard) | 5 | ✅ | тикеты Kanban, эскалации, шаблоны; переименование Operator→Support — в плане v2.0 |
| 9 | GUEST | — | — (AuthModal) | — | ✅ | каталог/рецепты читает, действия — через AuthModal; обоснование «—»: неавторизован |
| 10 | STUDIO | `studio_profiles` | VenueOwnerDashboard (общая логика) | 6 | ⚠️ заглушка | залы, бронирования; инлайн с VENUE_OWNER |
| 11 | BLOGGER | `blogger_profiles` | BloggerDashboard | 7 | ✅ | промокоды с повышенным кэшбэком, обзоры, рефералы |
| 12 | TASTER | `taster_profiles` | TasterDashboard | 7 | ✅ | платные дегустации, сертифицированные отзывы |
| 13 | FRANCHISEE | `franchisee_profiles` | FranchiseeDashboard | 7 | ✅ | территория, роялти, кондитеры сети |
| 14 | NUTRITIONIST | `nutritionist_profiles` | NutritionistDashboard | 7 | ✅ | верификация БЖУ, справочник аллергенов |
| 15 | CORPORATE_CLIENT | `corporate_client_profiles` | CorporateClientDashboard | 9 | ✅ | подписки (CakeSubscription), тендеры, счета, сотрудники |
| 16 | COPYWRITER | `copywriter_profiles` | CopywriterDashboard | 8 | ✅ | задачи (TeamTask), CMS-контент, email, SEO |
| 17 | FOOD_SERVICE | `food_service_profiles` | FoodServiceDashboard | 6 | ✅ | оптовые закупки, поставщики, HoReCa-сертификаты |
| 18 | EVENT_ORGANIZER | `event_organizer_profiles` | EventOrganizerDashboard | 7 | ✅ | события, подрядчики, пакеты услуг |
| 19 | PICKUP_POINT | `pickup_point_profiles` | PickupPointDashboard | 6 | ✅ | выдача, хранение (СВЕЖИЕ 24ч / ЗАМОРОЗКА 48ч), комиссия за хранение |
| 20 | WHOLESALER | `wholesaler_profiles` | WholesalerDashboard | 6 | ✅ | оптовые прайсы, контракты, RecurringOrder |
| 21 | QUALITY_INSPECTOR | `quality_inspector_profiles` | QualityInspectorDashboard | 7 | ✅ | выездные проверки, сертификаты, нарушения |
| 22 | CERTIFICATION_AGENT | `certification_agent_profiles` | CertificationAgentDashboard | 6 | ✅ | Халяль/Кошер/Organic/HACCP/ISO 22000 |
| 23 | VENUE_OWNER | `venue_owner_profiles` (= studio_profiles) | VenueOwnerDashboard | 6 | ✅ (807 строк) | площадки, брони, финансы |
| 24 | ANIMATOR_AGENCY | `animator_agency_profiles` (new) | AnimatorAgencyDashboard (new) | 7 | ❌ | рекомендация владельца: на базе VenueOwnerDashboard |
| 25 | RECREATION_CENTER | `recreation_center_profiles` (new) | RecreationCenterDashboard (new) | 6 | ❌ | venueType BOWLING/BILLIARDS/KIDS_AREA/ARCADE, cakeFee за пронос |
| 26 | KIDS_CLUB | `kids_club_profiles` (new) | KidsClubDashboard (new) | 7 | ❌ | ageGroups, дни рождения, кондитеры-партнёры |
| 27 | INSPECTOR | `inspector_profiles` (new) | InspectorDashboard (new) | 5 | ❌ | FinancialAuditLog, OrderFraudLog, AuditLog, TaxReport, аудит выплат |
| 28 | **LOYALTY_PARTNER** | `loyalty_partner_profiles` (new — добавлено) | LoyaltyPartnerDashboard (new — добавлено) | 7 | ❌ | добавлено настоящим документом (§4.1) |
| 29 | **RECIPE_DEVELOPER** | `recipe_developer_profiles` (new — добавлено) | RecipeDeveloperDashboard (new — добавлено) | 8 | ❌ | добавлено настоящим документом (§4.2) |
| 30 | **AI_ASSISTANT** | — (сервисная учётная запись, не пользователь) | — (нет UI-кабинета) | — | ❌ | обоснование «—»: технический актор; см. Q11 RBAC-матрицы (§4.3) |

---

## 3. Целевые справочники, зафиксированные аудитом владельца

Эти значения присутствуют в файле владельца и **отсутствовали** в пакете «источник
истины» — теперь зафиксированы (в коде их нет; SQLite-схема хранит как String-константы):

| Справочник | Значения из аудита владельца | Где затрагивает пакет |
|---|---|---|
| `TrustLevel` (кондитер) | `NEW / VERIFIED / MASTER / EXPERT` | product-card-spec (бейдж доверия), financial-model (не влияет на комиссию — решение владельцу) |
| `LoyaltyLevel` (покупатель) | `BRONZE / SILVER / GOLD / PLATINUM` | financial-model §7 (программа лояльности) |
| Тариф кондитера | `START / BASIC / PREMIUM / BUSINESS` (4 тарифа) | **конфликт** с сеткой financial-model: `BASIC 12% / ADVANCED 10% / TOP 8%` (3 тарифа) — см. §5 и вопрос F-1a |
| Статусы заказа (v2.0) | `PENDING → COMPLETED`, производство `PREPARING → READY → IN_DELIVERY` | **конфликт** с фактической машиной `order-machine.ts` (11 статусов, эскроу-семантика) — текущая модель богаче; v2.0-наименования — слои UI |
| Статусы доставки курьера | `PICKED_UP → ON_THE_WAY → DELIVERED` | целевой подс-статус внутри `HANDOVER_PENDING → HANDED_OVER` |

---

## 4. Недостающие роли — полные спецификации (добавлено)

### 4.1. LOYALTY_PARTNER (Партнёр программы лояльности)

**Назначение (RBAC-матрица, приоритет 22):** внешний бизнес (кофейни, цветочные
магазины, детских центры), начисляющий и принимающий баллы лояльности Conditera;
партнёрский канал привлечения покупателей.

**Профиль `loyalty_partner_profiles` (new):**
- `partnerName`, `legalInfo` (ИНН, ОГРН), `category` (CAFE / FLORIST / KIDS / OTHER)
- `pointsIssuedKopecks`, `pointsAcceptedKopecks` (лимиты партнёрского контура)
- `commissionRate` (вознаграждение за приведённых клиентов), `settlementPeriod` (WEEKLY/MONTHLY)
- `contractPdf`, `verified`, `rating`, `addresses[]` (точки приёма баллов)

**Дашборд `LoyaltyPartnerDashboard` (new), 7 табов:**
1. Обзор — начислено/принято баллов, приведённые клиенты, вознаграждение
2. Начисления — выдача баллов покупателю за покупку у партнёра (конфигурируемый курс)
3. Приём баллов — оплата частью баллами в точке партнёра (QR, лимиты)
4. Клиенты — CRM приведённых покупателей и их заказы на маркетплейсе
5. Финансы — settlements по `MoneyTxType=loyalty` (ledger: `LOYALTY_LIABILITY` ↔ расчёты с партнёром), холд-периоды
6. Кампании — совместные акции с маркетплейсом (стек промо — по правилам financial-model §7.1)
7. Профиль/настройки

**Права (уточнение к матрице):** `Order` — RO (только заказы, в которых участвуют его
начисленные баллы); `Payment/Финансы` — RO-own settlement'ы; `LoyaltyTransaction` —
create в рамках лимита контракта; Аналитика — RO-own. Права на изменение баланса
покупателя — только через серверный API с лимитами; прямых проводок нет.

**Финансовая модель:** в `financial-model.md` §7 баллы — обязательство платформы
(`LOYALTY_LIABILITY`). Партнёрские баллы = субконтур: начисление партнёром списывается
с его депозита (предоплата) или в кредит по контракту; расчёт между платформой и
партнёром — отдельные транзакции `LOYALTY_PARTNER_SETTLEMENT` (цель, MoneyTxType=loyalty).

### 4.2. RECIPE_DEVELOPER (Разработчик рецептов)

**Назначение (приоритет 21):** автор платных/бесплатных рецептов маркетплейса
рецептов; основная роль соответствующего кабинета.

**Профиль `recipe_developer_profiles` (new):**
- `displayName`, `bio`, `avatar`, `specialization[]` (торты, мусс, бенто, здоровые десерты)
- `certificates[]` (кулинарное образование, HACCP-курсы)
- `recipesCount`, `salesCount`, `ratingAvg`, `ratingCount`
- `authorBalanceKopecks` (производное от `AUTHOR_ESCROW`/`MASTER_BALANCE` — не самостоятельная истина)
- `payoutMethod`, `minPayoutAck` (подтверждение условий: холд 72ч, min 1000 ₽)

**Дашборд `RecipeDeveloperDashboard` (new), 8 табов** (спецификация полей —
`recipe-card-spec.md`; финансы — `financial-model.md` §2.5, §9 пример 6):
1. Обзор — продажи, просмотры, конверсия, доход (30/90/365 дней)
2. Мои рецепты — CRUD карточек: DRAFT → PENDING → PUBLISHED / REJECTED → ARCHIVED (модерация обязательна)
3. Конструктор рецепта — ингредиенты (связь `RecipeIngredient`/`Ingredient`), шаги + фото (≤50), БЖУ, аллергены, оборудование, лицензия PERSONAL/COMMERCIAL
4. Продажи — список покупок (`RecipePurchase`), доступ покупателя навсегда, возвраты (24ч, только технический сбой)
5. Финансы — комиссия 20% (floor 20 ₽), AUTHOR_ESCROW → MASTER_BALANCE после холда 72ч, выплаты (пн/чт, min 1000 ₽)
6. Аналитика — просмотры (`RecipeViewEvent`), конверсия в покупку, доход по рецептам
7. Отзывы — `RecipeReview`, ответы автора, «испекли по этому рецепту» (связь с OrderItem.recipeId)
8. Профиль/настройки

**Права (уточнение к матрице):** `Recipe` — C/UO (своих), RO-all опубликованных;
`RecipePurchase` — RO-own; Аналитика — RO-own; Выплаты — RO + create Payout-запроса.
Мультироль: CONFECTIONER + RECIPE_DEVELOPER поддерживается (обе роли контентные,
кабинет по primary).

### 4.3. AI_ASSISTANT (Техническая роль)

**Назначение:** серверный актор для авто-модерации, генерации описаний, ответов в
чате поддержки 1-й линии. Не имеет профиля и UI-кабинета — обоснование «—» в реестре.

- Аутентификация: сервисный токен (service account), не пользовательская сессия —
  развивает вопрос Q11 RBAC-матрицы. В ledger его действия фиксируются
  `actorId` = сервисная учётная запись (фактически — отдельная строка в User с
  `primaryRole=AI_ASSISTANT` и запретом логина).
- Права: контент — create/update-own (черновики текстов), чат — create (системные
  сообщения `Message.isSystem=true`), `ModerationQueue` — create предзаявок (решение
  принимает MODERATOR/ADMIN). Персональные данные — только через PII-минимизирующие
  запросы; экспорт запрещён.
- Журналирование: каждое действие AI_ASSISTANT — запись в AuditLog с меткой модели
  (цель, Gap RBAC).

---

## 5. Расхождения аудита ↔ пакет «источник истины» (Gaps сверки)

| ID | Расхождение | Решение |
|---|---|---|
| RD-1 | Файл: «26 ролей» (27 строк) vs реестр 30 | добавлены LOYALTY_PARTNER, RECIPE_DEVELOPER, AI_ASSISTANT (§4); реестр 30 — источник истины |
| RD-2 | Файл: тарифы `START/BASIC/PREMIUM/BUSINESS` (4) vs financial-model: `BASIC/ADVANCED/TOP` (3) | **вопрос владельцу F-1a** (не молча): какая сетка финальная; у аудита ставки не указаны — сетка financial-model остаётся расчётной до решения |
| RD-3 | Файл: статусы v2.0 (`PENDING/PREPARING/...`) vs фактическая машина 11 статусов с эскроу | v2.0-наименования — слой UI; серверная машина `order-machine.ts` — источник истины |
| RD-4 | Код дашбордов v2.0 отсутствует в репозитории | план Этапов A–D аудита переносится в бэклог ветки v2.0; для текущего MVP — не применимо |
| RD-5 | MOCK-данные, `demoRole`, `@ts-nocheck`, сломанный импорт `ProfileSettings` | подтверждены владельцем в целевой ветке; в наш репозиторий не переносится (файлов нет); правило пакета «моки запрещены» остаётся |
| RD-6 | `SupportDashboard` = обёртка `OperatorDashboard` | переименование — в бэклог v2.0; в матрице роль SUPPORT, кабинет `dashboard-support` |
| RD-7 | Аудит не описывает права LOYALTY_PARTNER/RECIPE_DEVELOPER/AI_ASSISTANT | права уточнены в §4 и согласованы с rbac-matrix.md (обе роли уже были в матрице) |
| RD-8 | Аудит вводит справочники TrustLevel/LoyaltyLevel | зафиксированы (§3); Prisma-диффы для Postgres 17 — за решением владельца |
| RD-9 | **ТЗ v2.0 (16.08.2026):** фаза 1 — 5 кабинетов (CUSTOMER, CONFECTIONER, SUPPLIER, COURIER, ADMIN) + права MODERATOR/SUPPORT без кабинетов; `public.user_roles` + RoleSwitcher; auth через GoTrue | фазовый план §2 не меняется — реестр 30 ролей остаётся источником; этот документ — карта фаз 2+. Подробности: `tz-v2.0-reconciliation.md` §3.2 |

---

## 6. Открытые вопросы владельцу

1. **F-1a (блокер расчётов):** финальная тарифная сетка — 3 тарифа (`BASIC/ADVANCED/TOP`, ставки 12/10/8%) или 4 (`START/BASIC/PREMIUM/BUSINESS`)? Нужны ставки для START и BUSINESS.
2. Подтвердить добавленные роли: LOYALTY_PARTNER (§4.1) и RECIPE_DEVELOPER (§4.2) — фаза 1 или фаза 2? AI_ASSISTANT — сервисный токен (§4.3)?
3. Курс конвертации партнёрских баллов (LOYALTY_PARTNER) и лимит начисления на покупателя в месяц?
4. `LoyaltyLevel` BRONZE/SILVER/GOLD/PLATINUM — пороги и привилегии уровней (сейчас в financial-model §7 — плоская программа)?
5. Доверие `TrustLevel` — влияет ли на комиссию/холды (сейчас — нет; MASTER/EXPERT могли бы получить сниженный холд)?
6. Синхронизация веток: аудит описывает v2.0-код, отсутствующий в `/home/z/my-project` — где актуальная ветка v2.0 и когда выполняется слияние с MVP-ядром?
7. Подтвердить приоритеты v2.0 (базовые 5 → модерация 3 → расширенные → нишевые) с учётом добавленных 3 ролей — RECIPE_DEVELOPER предлагается в «расширенные».
