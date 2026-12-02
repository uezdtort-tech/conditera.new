# Структура маркетплейса Conditera

> «Уездный кондитер — маркетплейс: всё сладкое для вашего праздника»
> Документ уровня «источник истины». Версия 1.0.
> Синхронизирован с фактическим кодом: `prisma/schema.prisma` (25 моделей),
> `src/lib/order-machine.ts`, `src/lib/ledger.ts`, `src/lib/finance/config.ts`.
>
> Обозначения: **[факт]** — уже реализовано в коде; **[цель]** — целевое состояние,
> требуется миграция (см. раздел «Gaps»). Миграции НЕ выполнялись: только `prisma validate`.

---

## 1. Доменная карта сущностей

### 1.1. Карта связей [факт]

Все сущности ниже существуют в `prisma/schema.prisma`. Имена — реальные.

```mermaid
erDiagram
    User ||--o| ConfectionerProfile : "профиль кондитера"
    User ||--o{ Session : "сессии"
    User ||--o{ Product : "confectionerId"
    User ||--o{ Order : "BuyerOrders"
    User ||--o{ Order : "MasterOrders"
    User ||--o{ CartItem : "корзина"
    User ||--o{ CakeRequest : "заявки"
    User ||--o{ Review : "отзывы"
    User ||--o{ Message : "чат"
    User ||--o{ Payout : "выплаты"
    User ||--o{ FinancialTransaction : "actorId"
    Category ||--o{ Product : "каталог"
    Product ||--o{ OrderItem : "позиции"
    Product ||--o{ CartItem : ""
    Product ||--o{ Review : ""
    Product ||--o{ Favorite : ""
    Order ||--|{ OrderItem : "items"
    Order ||--o{ OrderEvent : "журнал статусов"
    Order ||--o{ ProductionStage : "этапы производства"
    Order ||--o| Review : "отзыв (1:1)"
    Order ||--o{ Message : "переписка"
    Order ||--o{ OrderMedia : "фотофиксация"
    Order ||--o| Dispute : "спор (1:1)"
    CakeRequest ||--o{ RequestOffer : "предложения"
    CakeRequest ||--o{ Message : "переговоры"
    RequestOffer }o--|| User : "confectionerId"
    Dispute ||--o{ DisputeEvent : "таймлайн"
    FinancialTransaction ||--|{ FinancialLedgerEntry : "двойная запись"
    User ||--o{ Notification : "уведомления"
```

### 1.2. Денежный поток (payment → escrow → payout) [факт]

```mermaid
flowchart LR
    B["Покупатель (BUYER)"] -->|"оплата totalKopecks"| P["Платёж (paymentId, идемпотентность)"]
    P -->|"paymentLines()"| E["MASTER_ESCROW (эскроу сделки)"]
    P -->|"commissionKopecks"| C["PLATFORM_COMMISSION (комиссия платформы)"]
    P -->|"serviceFeeKopecks"| S["SERVICE_FEE (сервисный сбор)"]
    E -->|"completionLines(): COMPLETED"| MB["MASTER_BALANCE (баланс кондитера)"]
    MB -->|"payoutLines(): Payout.status=PAID"| X["EXTERNAL_PAYOUT (выплата вовне)"]
    E -.->|"refundLines(): CANCELLED / спор"| R["Возврат покупателю"]
    C -.->|"PROMO_COMPENSATION: доля платформы"| E
```

Счета — коды `LedgerAccount` из `src/lib/ledger.ts` [факт]:
`BUYER_PAID`, `MASTER_ESCROW`, `MASTER_BALANCE`, `PLATFORM_COMMISSION`,
`SERVICE_FEE`, `EXTERNAL_PAYOUT`; расширение 2025-Q4: `PLATFORM_PROMO_COMPENSATION`,
`LOYALTY_LIABILITY`, `GIFT_CERT_LIABILITY`, `AUTHOR_ESCROW` (маркетплейс рецептов).

Каждое движение денег — транзакция `FinancialTransaction` (businessType, idempotencyKey
@unique) с balanced-проводками `FinancialLedgerEntry` (direction debit/credit).
Правило: `sum(debit) == sum(credit)` внутри транзакции — проверяется
`assertBalanced()` до записи в БД [факт].

### 1.3. Целевые сущности (маркетплейс рецептов, роли, каталог v2) [цель]

- `Recipe`, `RecipePurchase`, `RecipeReview`, `RecipeViewEvent`, `RecipeIngredient`,
  `Ingredient` — см. `docs/domain/recipe-card-spec.md` (раздел Gaps).
- `UserRoleAssignment`, расширенная `Session` — см. `docs/domain/rbac-matrix.md` (G1–G10).
- `Product.status` модерации, `ProductModerationEvent` — см. `docs/domain/product-card-spec.md` (Gaps).

---

## 2. Жизненные циклы

### 2.1. Жизненный цикл заказа [факт]

Реализация: `src/lib/order-machine.ts` — `canTransition(current, next, role)`.
Переходы проверяются ТОЛЬКО на сервере; роль актора фиксируется в `OrderEvent.actorRole`
(`BUYER | MASTER | SYSTEM`). Данные клиента не доверяются.

```mermaid
stateDiagram-v2
    [*] --> AWAITING_PAYMENT : покупатель оформил
    AWAITING_PAYMENT --> PAID : оплата (BUYER/SYSTEM)
    AWAITING_PAYMENT --> CANCELLED : отмена до оплаты (BUYER/MASTER)
    PAID --> ACCEPTED : кондитер принял (MASTER)
    PAID --> CANCELLED : отмена, старт возврата (BUYER/MASTER)
    ACCEPTED --> IN_PRODUCTION : производство началось (MASTER)
    ACCEPTED --> CANCELLED : отмена, старт возврата (BUYER/MASTER)
    IN_PRODUCTION --> QUALITY_CHECK : изделие готово (MASTER)
    IN_PRODUCTION --> DISPUTED : спор (BUYER)
    QUALITY_CHECK --> READY : проверка пройдена (MASTER)
    QUALITY_CHECK --> IN_PRODUCTION : доработка (MASTER)
    QUALITY_CHECK --> DISPUTED : спор (BUYER)
    READY --> HANDOVER_PENDING : передача назначена (MASTER)
    READY --> DISPUTED : спор (BUYER)
    HANDOVER_PENDING --> HANDED_OVER : изделие передано (MASTER)
    HANDOVER_PENDING --> DISPUTED : спор (BUYER)
    HANDED_OVER --> COMPLETED : подтверждение (BUYER) / автоподтверждение 48ч (SYSTEM)
    HANDED_OVER --> DISPUTED : спор (BUYER)
    DISPUTED --> HANDED_OVER : спор решён в пользу сделки (SYSTEM)
    DISPUTED --> COMPLETED : спор решён, заказ завершён (SYSTEM)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Таблица прав на переходы (источник — `TRANSITIONS` в `order-machine.ts`) [факт]:

| Из → В | BUYER | MASTER | SYSTEM | Финансовое следствие |
|---|---|---|---|---|
| AWAITING_PAYMENT → PAID | ✓ | — | ✓ | запись `ORDER_PAYMENT` в ledger |
| AWAITING_PAYMENT → CANCELLED | ✓ | ✓ | — | денег на площадке нет |
| PAID → ACCEPTED | — | ✓ | — | — |
| PAID → CANCELLED | ✓ | ✓ | — | `ORDER_REFUND` (полный, см. financial-model §6) |
| ACCEPTED → IN_PRODUCTION | — | ✓ | — | — |
| ACCEPTED → CANCELLED | ✓ | ✓ | — | `ORDER_REFUND` (полный) |
| IN_PRODUCTION → QUALITY_CHECK | — | ✓ | — | — |
| IN_PRODUCTION → DISPUTED | ✓ | — | — | эскроу замораживается (`Dispute.amountAtRiskKopecks`) |
| QUALITY_CHECK → READY | — | ✓ | — | — |
| QUALITY_CHECK → IN_PRODUCTION | — | ✓ | — | — |
| QUALITY_CHECK → DISPUTED | ✓ | — | — | эскроу замораживается |
| READY → HANDOVER_PENDING | — | ✓ | — | — |
| READY → DISPUTED | ✓ | — | — | эскроу замораживается |
| HANDOVER_PENDING → HANDED_OVER | — | ✓ | — | фиксируется `handoverCode` |
| HANDOVER_PENDING → DISPUTED | ✓ | — | — | эскроу замораживается |
| HANDED_OVER → COMPLETED | ✓ | — | ✓ (48ч) | `ORDER_COMPLETION`: эскроу → баланс |
| HANDED_OVER → DISPUTED | ✓ | — | — | эскроу замораживается |
| DISPUTED → HANDED_OVER | — | — | ✓ | решён в пользу сделки |
| DISPUTED → COMPLETED | — | — | ✓ | решён, расчёты завершены |

Производственные этапы `ProductionStage` (10 этапов, `PENDING → DONE`): принят в работу,
резерв ингредиентов, подготовка, выпечка, охлаждение, сборка, декор, проверка качества,
упаковка, готово [факт].

### 2.2. Жизненный цикл платежа [цель; частично факт]

Факт: `Order.paymentId` (идемпотентный идентификатор) + ledger-транзакции
(`ORDER_PAYMENT`, `ORDER_REFUND`, `ORDER_COMPLETION`, `PAYOUT`, `PAYOUT_CANCEL`,
`DISPUTE_REFUND`, `DISPUTE_RELEASE`) — отдельного статуса платежа в схеме нет.

Целевой lifecycle `PaymentStatus` (требуется при переходе на PostgreSQL 17 —
см. Gaps; на SQLite enum недоступен, хранить как String с теми же значениями):

```mermaid
stateDiagram-v2
    [*] --> PENDING : создан платёж
    PENDING --> HELD : funds captured, эскроу открыт
    PENDING --> FAILED : отказ платёжной системы
    HELD --> RELEASED : заказ завершён
    HELD --> PARTIALLY_REFUNDED : спор/соглашение
    HELD --> REFUNDED : полный возврат
    PARTIALLY_REFUNDED --> RELEASED : завершение сделки
    RELEASED --> [*]
    REFUNDED --> [*]
    FAILED --> [*]
```

События разблокировки эскроу [факт — `escrowTimeline()` в `src/lib/finance/escrow.ts`]:
- подтверждение покупателем (`HANDED_OVER → COMPLETED`);
- автоподтверждение через **48 ч** после `HANDED_OVER` (`isAutoConfirmDue`, SYSTEM);
- спор решён в пользу продавца (`DISPUTED → COMPLETED`).
Холд выплаты после `COMPLETED`: **24 ч** (`holdReleaseDate`).

### 2.3. Модерация продукта и кондитера [цель; частично факт]

Факт: `Product.isActive Boolean`, `ConfectionerProfile.verified Boolean`.
Цель (детальная спецификация — `docs/domain/product-card-spec.md` §15):

```mermaid
stateDiagram-v2
    [*] --> DRAFT : кондитер создал
    DRAFT --> PENDING : отправил на модерацию
    PENDING --> APPROVED : MODERATOR/ADMIN одобрил
    PENDING --> REJECTED : MODERATOR/ADMIN отклонил (с reason)
    REJECTED --> PENDING : доработка и повторная отправка
    APPROVED --> ARCHIVED : снятие с продажи
    DRAFT --> ARCHIVED : отказ от публикации
    ARCHIVED --> PENDING : возврат в работу
```

Права переходов: `DRAFT→PENDING` — кондитер (владелец карточки); `PENDING→APPROVED/
REJECTED` — MODERATOR или ADMIN; `APPROVED→ARCHIVED` — кондитер или ADMIN;
повторная публикация после `REJECTED` — только после устранения замечаний.

### 2.4. Верификация организации [цель]

В ТЗ владельца модель `OrganizationVerification` названа существующей — **в фактической
схеме её нет** (Gap G-MS3). Целевой lifecycle: `SUBMITTED → IN_REVIEW → VERIFIED /
REJECTED → EXPIRED`. Роль проверки: INSPECTOR / CERTIFICATION_AGENT (цель), факт —
флаг `ConfectionerProfile.verified` без процесса.

---

## 3. Каталог и география

### 3.1. Категории → продукты [факт + цель]

- Факт: `Category` — плоский справочник (`slug`, `name`, `emoji`, `sortOrder`);
  `Product.categoryId` — ровно одна категория. Подкатегорий нет.
- Цель: иерархия `Category.parentId` (G-MS1). Отображение на `CategoryKey`
  финансовой модели (`CAKE, BENTO, DESSERTS, SETS, SWEET_TABLE, OTHER`) —
  через slug-маппинг в `src/lib/finance/config.ts`.

### 3.2. Города и зоны [факт + цель]

- Факт: `Product.city String` (одно значение), `ConfectionerProfile.city String`,
  `ConfectionerProfile.deliveryRadiusKm Int @default(10)`, `Order.deliveryType
  DELIVERY | PICKUP`.
- Цель: справочник городов + зоны доставки (`DeliveryZone`) и мультигородность
  товара (`Product.citiesJson`) — G-MS2. Каталог фильтруется по городу покупателя.

### 3.3. Самовывоз и выезд кондитера

- **Самовывоз [факт]:** `Order.deliveryType = PICKUP` — доставка не тарифицируется
  (`DELIVERY_FEE_KOPECKS` не применяется), покупатель получает код передачи
  `Order.handoverCode`. Цель: сеть точек `PICKUP_POINT` (роль в RBAC-матрице) —
  выдача по коду, `Order.pickupPointId` (G-MS4).
- **Выезд кондитера [цель]:** сценарии VENUE_OWNER / EVENT_ORGANIZER /
  ANIMATOR_AGENCY / RECREATION_CENTER / KIDS_CLUB — работа на площадке
  (sweet-table «под ключ»). Требуются поля выезда (`Product.travelServiceJson`,
  выездная доставка с тарифом за км) и календарь занятости. Комиссия — по сетке
  `SWEET_TABLE` (0.85 к базовой ставке). Спецификация — `product-card-spec.md` §12.

---

## 4. Заказ B2C и B2B

Модель `Order` едина [факт]; сегмент — свойство сделки, определяющее тарификацию
(`Segment = B2C | B2B` в `src/lib/finance/config.ts`) и поток согласования.

| Аспект | B2C (CUSTOMER) | B2B (CORPORATE_CLIENT, WHOLESALER, FOOD_SERVICE) |
|---|---|---|
| Источник заказа | каталог / конструктор торта / CakeRequest | индивидуальная заявка (CakeRequest → RequestOffer) или договорная поставка |
| Согласование | не требуется | офер с ценой и условиями (`RequestOffer.terms`, `validUntil`) → acceptance |
| Комиссия | тариф × категория, floor 50 ₽ | −2 п.п. от ставки, floor 300 ₽ (`MIN_COMMISSION_B2B_KOPECKS`) |
| Сервисный сбор | 3%, min 30 ₽ | 1%, min 200 ₽ |
| Оплата | разовая, эскроу | возможна частями/по счёту [цель: PaymentPlan, G-MS5] |
| Документы | чек НПД/УСН по режиму кондитера | счёт + акт/УПД [цель] |
| Повторяемость | разовые | рамочные периодические поставки [цель] |
| Статусы заказа | единая машина `order-machine.ts` | та же машина; `ACCEPTED` обязательно после офер-акцепта |

Поток B2B [факт частично]: `CakeRequest (DRAFT|SENT|OFFER_ACCEPTED|CLOSED)` →
`RequestOffer (SENT|ACCEPTED|DECLINED, priceKopecks, terms)` → принятое офер
становится коммерческим snapshot → создаётся `Order` с `requestId` и `isCustom`
позициями (`OrderItem.titleSnapshot`, `priceKopecks`).

---

## 5. Индивидуальный конструктор и заявки [факт]

- Конструктор торта: `CakeRequest` — тип (`productType`: ТОРТ, БЕНТО, КАПКЕЙКИ,
  НАБОР, СЛАДКИЙ_СТОЛ...), форма/база/начинка/покрытие/палитра/надпись,
  `decorationsJson` — **до 5 декоративных элементов**, бюджет (`budgetMin/MaxKopecks`),
  аллергии, референсы (`referencesJson`).
- Маркет: кондитеры присылают `RequestOffer` (цена, сообщение, условия, срок действия);
  покупатель принимает → заказ. Переговоры в `Message` (по `requestId` или `orderId`).
- Фотофиксация: `OrderMedia` — `REFERENCE` / `PROCESS` / `FINAL_PRODUCT` / `PACKAGING`.
- Споры: `Dispute (OPEN → RESOLVED_FOR_BUYER | RESOLVED_FOR_SELLER | CLOSED)` +
  `DisputeEvent` таймлайн; сумма под риском — `amountAtRiskKopecks`.

---

## 6. Чат и уведомления [факт]

- `Message` привязан к `requestId` и/или `orderId`; системные сообщения
  (`isSystem`) пишет платформа при смене статусов.
- Realtime-канал — socket.io mini-service (порт 3030, через gateway `XTransformPort`).
- `Notification` — outbox-подобная очередь уведомлений (`title`, `text`, `link`, `read`).

---

## 7. Точки расширения: «пекарь», «шоколатье», флорист, декоратор без переписывания ядра

Принцип: **конфигурация вместо кода; код вместо миграции; миграция — крайняя мера.**

| Что нужно новому вертикальному сегменту | Механизм | Уровень |
|---|---|---|
| Категория каталога (например, «Хлеб», «Шоколад») | запись в `Category` (slug) + маппинг на `CategoryKey` (`OTHER` или новый ключ) в `finance/config.ts` | **конфигурация** |
| Множитель комиссии категории | `CATEGORY_MULTIPLIER` в `finance/config.ts` | **конфигурация** |
| Множитель для нового сегмента | расширение `Segment`/`TARIFF_RATES` | **код** (чистая функция + тест) |
| Роль пользователя (например, BAKER) | `UserRoleAssignment` [цель, RBAC Gaps] — строка-справочник, не миграция ядра | **конфигурация + миграция справочника** |
| Кабинет роли | новый dashboard-view, реестр `dashboardViewByRole` | **код** (изолированный view) |
| Дополнительные поля карточки | `optionsJson` / `builderRulesJson` [цель] или JSON-схема категории | **конфигурация** |
| Новый статус производства | `PRODUCTION_STAGES` в `order-machine.ts` | **код** |
| Новые денежные операции | новый код счёта `LedgerAccount` + businessType + чистая функция в `src/lib/finance` + тесты | **код** |
| Новые сущности (например, цветочный букет как товар) | существующие `Product` + `Category` — без миграции ядра | **без миграции** |

Ядро (`User`, `Order`, ledger, эскроу, машина состояний) при добавлении
вертикали НЕ изменяется. Требование расширяемости проверяется правилом:
новая вертикаль = ≤1 новая категория + ≤1 новый множитель + 0 миграций ядра.

---

## 8. Gaps: расхождения документ ↔ код

| ID | Расхождение | Предложение |
|---|---|---|
| G-MS1 | `Category` плоская, подкатегорий нет [факт] | `Category.parentId String?` + self-relation (diff ниже) |
| G-MS2 | `Product.city` — одна строка; зон доставки нет | `Product.citiesJson String?` + модель `DeliveryZone` (цель) |
| G-MS3 | `OrganizationVerification` отсутствует | новая модель (см. rbac-matrix.md Gaps) |
| G-MS4 | `PICKUP_POINT` как точка выдачи не смоделирована | `Order.pickupPointId` + `PickupPointProfile` (цель) |
| G-MS5 | B2B-оплата частями/по счёту не смоделирована | `PaymentPlan` + `PaymentPlanInstallment` (цель, после Postgres 17) |
| G-MS6 | datasource = SQLite; PostgreSQL из ТЗ отсутствует | **Обновлено по ТЗ v2.0 (16.08.2026):** целевая БД — **PostgreSQL 15.6** (`supabase/postgres:15.6.1`, Supabase self-hosted), доступ через **supabase-js + PostgREST** (Prisma удаляется), enum и RLS доступны. Гибридная миграция исторических данных — postgres_fdw (`schema_legacy`, read-only, ТЗ §8.5). Наши Prisma-диффы → конвертация в `supabase/migrations/0001_init.sql`. Детали: `tz-v2.0-reconciliation.md` |

### Prisma-диффы (предложение, НЕ применены, миграции не выполнялись)

```diff
 model Category {
   id       String    @id @default(cuid())
   slug     String    @unique
   name     String
   emoji    String    @default("🎂")
   sortOrder Int      @default(0)
+  parentId String?
+  parent   Category?  @relation("CategoryTree", fields: [parentId], references: [id])
+  children Category[] @relation("CategoryTree")
+  isActive Boolean   @default(true)
   products Product[]
 }
```

```diff
 model Product {
   // ... существующие поля без изменений ...
   city           String
+  citiesJson     String?   // JSON: список городов показа [цель G-MS2]
+  zonesJson      String?   // JSON: зоны доставки [цель G-MS2]
+  pickupAvailable Boolean  @default(true)
 }
```

Валидация diff-ов выполнена на временной копии схемы: `bunx prisma validate` —
см. раздел «Верификация» в `docs/domain/owner-summary.md`.

---

## 9. Открытые вопросы владельцу

1. **PostgreSQL 17** — подтвердить переход с SQLite (блокер для enum, RLS Supabase,
   частичной оплаты B2B). Дата миграции?
2. **Иерархия категорий** — сколько уровней (2 или 3)? Кто управляет справочником —
   ADMIN или MODERATOR?
3. **Города и зоны** — стартовый список городов; тарификация доставки за км или
   зонами (фикс на зону)?
4. **PICKUP_POINT** — своя сеть или партнёрские точки; комиссия платформы с
   самовывоза через точку (сейчас 0% за доставку — остаётся?).
5. **B2B-оплата частями** — нужен ли PaymentPlan в первой фазе или разовая
   оплата по счёту?
6. **Выездные сценарии** — VENUE_OWNER/EVENT_ORGANIZER в первой фазе или после
   стабилизации ядра? Требуется ли календарь занятости площадок?
7. **31-я роль** — в перечне ролей из ТЗ поименовано 30 ролей; подтвердить состав
   (см. rbac-matrix.md, вопрос Q1).
