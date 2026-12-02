# Спецификация карточки рецепта — маркетплейс рецептов Conditera

| | |
|---|---|
| **Статус** | Источник истины (проектный документ) |
| **Область** | Маркетплейс рецептов: карточка рецепта, покупка, отзывы, анти-пиратство, аналитика автора |
| **Связанные документы** | `docs/domain/financial-model.md`, `prisma/schema.prisma`, `src/lib/finance/config.ts`, `src/lib/finance/commission.ts`, `src/lib/finance/examples.ts`, `src/lib/ledger.ts` |
| **Соглашение** | Все суммы — целые числа в копейках, валюта RUB. Пометка **«факт»** = уже существует в коде/схеме; **«цель»** = проектируется, модели предложены в разделе «Gaps» |

Маркетплейс рецептов — отдельная вертикаль Conditera: авторы публикуют рецепты (бесплатные и платные), покупатели покупают доступ навсегда, платформа берёт плоскую комиссию. Финансовые константы и расчёт уже реализованы и покрыты юнит-тестами (`src/lib/finance/finance.test.ts`, `bunx vitest run src/lib/finance` — 39 тестов зелёные). Модели данных — **Gap**: в `prisma/schema.prisma` модели `Recipe` нет.

---

## 1. Роли участников

| Роль | Назначение | Статус |
|---|---|---|
| `User.role = "CONFECTIONER"` | **Факт**: единственная роль автора в текущей схеме (`prisma/schema.prisma`, поле `role String`, комментарий `BUYER \| CONFECTIONER \| ADMIN`) | факт |
| `RECIPE_DEVELOPER` | **Цель**: отдельная роль «разработчик рецептов» (публикует рецепты, не продаёт изделия). Реализация — расширение `role` (поле `String`, поэтому расширение не требует миграции enum) или переиспользование `CONFECTIONER` | цель |
| Покупатель | Любой `User`, включая авторов | факт |
| `ADMIN` | Модерация карточек, решение по спорам/возвратам | факт |

Проверка «может публиковать рецепты» (**цель**): `role ∈ {CONFECTIONER, RECIPE_DEVELOPER}` либо наличие `ConfectionerProfile` — финальное решение в разделе «Открытые вопросы».

---

## 2. Поля карточки рецепта

Вся карточка — **цель** (модели нет, см. Gaps); фактические константы финансовой части помечены отдельно.

| # | Поле | Тип / лимиты | Правила | Статус |
|---|---|---|---|---|
| 1 | Автор (`authorId → User`) | обязательный | Отображается `ConfectionerProfile.displayName` или `User.name` | цель (связь на факт-модель) |
| 2 | Заголовок | String, 5–120 символов | Уникальность не требуется, индекс по заголовку для поиска — опционально | цель |
| 3 | Описание | String, ≤ 5 000 символов | Что внутри, для кого, чем отличается | цель |
| 4 | Категория | Ссылка на существующий `Category` (факт-модель) | Переиспользуем каталог `CAKE / BENTO / DESSERTS / SETS / SWEET_TABLE / OTHER` (ключи из `config.ts`) | цель (связь на факт-модель) |
| 5 | Теги | String[] (JSON в `tagsJson`), ≤ 10 тегов, ≤ 30 символов каждый | Свободные ключевые слова: «без глютена», «детский», «веган» | цель |
| 6 | Сложность | `EASY \| MEDIUM \| HARD` | Отображается бейджем | цель |
| 7 | Время: подготовка / приготовление | `prepMinutes Int`, `cookMinutes Int`, ≥ 0 | Итоговое время = сумма, показывается покупателю | цель |
| 8 | Порции / выход | `servings Int` (кол-во порций) и/или `yieldG Int` (вес выхода, г) | | цель |
| 9 | Ингредиенты | Список `RecipeIngredient`: количество (`amount Float` > 0), единица измерения (`unit`: G / ML / PCS / TSP / TBSP / PINCH…), `nameSnapshot`, опциональная связь с `Ingredient` | Связь с `Ingredient` нужна для кнопки **«купить ингредиенты»** → будущие `SupplierProfile` / `InventoryItem` (целевые модели поставщиков, вне скоупа этого документа). Если связи нет — строка без кнопки | цель; `SupplierProfile`/`InventoryItem` — цель (другой документ) |
| 10 | Пошаговые инструкции | Список шагов: `seq`, текст ≤ 2 000 символов, ≤ 50 шагов, ≤ 1 фото на шаг | Порядок обязателен и неизменяем после публикации (нумерация в snapshot у покупателя) | цель |
| 11 | Фото готового результата | Обязательно ≥ 1, галерея ≤ 8 | MIME: `image/jpeg`, `image/png`, `image/webp`; размер файла ≤ 5 МБ; min 800×600 px, max 4 096 px по стороне; рекомендация 4:3 | цель |
| 12 | БЖУ на 100 г или на порцию | `kcalPerServing`, `proteinG`, `fatG`, `carbsG` (Float, ≥ 0) | Заполняет автор, платформа не верифицирует (дисклеймер) | цель |
| 13 | Аллергены | Список из фиксированного справочника: глютен, молоко, яйца, орехи (по видам), арахис, соя, кунжут, рыба, моллюски, сульфиты | Отображается отдельным блоком; пустое значение ≠ «нет аллергенов», только явный выбор «не содержит» | цель |
| 14 | Оборудование | Список строк ≤ 15 («кольцо 18 см», «кондитерский мешок», «аэрогриль») | | цель |
| 15 | Цена | `priceKopecks Int ≥ 0`; `0` = бесплатный; платный ≥ 1 000 коп. (10 ₽), потолок 99 900 ₽ | Валюта RUB, копейки — соглашение платформы. Бесплатный рецепт доступен после «оформления» за 0 ₽ (создаётся запись доступа, см. §4.1) | цель |
| 16 | Лицензия использования | `PERSONAL \| COMMERCIAL`, см. §4.5 | По умолчанию `PERSONAL` | цель (enum `RecipeLicense` в Gaps) |
| 17 | Статус | `DRAFT / PENDING / PUBLISHED / REJECTED / ARCHIVED`, см. §3 | | цель (enum `RecipeStatus` в Gaps) |
| 18 | Комиссия и выплата | **Факт**: `RECIPE_COMMISSION_RATE = 0.2`, `RECIPE_MIN_COMMISSION_KOPECKS = 2_000`, `RECIPE_PAYOUT_HOLD_HOURS = 72` (`src/lib/finance/config.ts`), расчёт `calcRecipeCommission()` (`src/lib/finance/commission.ts`) | См. §4.2–4.4 | факт |

---

## 3. Lifecycle карточки рецепта

Статусы — **цель** (enum `RecipeStatus`).

```mermaid
stateDiagram-v2
    [*] --> DRAFT : автор создаёт карточку
    DRAFT --> PENDING : автор — «отправить на модерацию»
    DRAFT --> ARCHIVED : автор — «удалить»
    PENDING --> PUBLISHED : ADMIN одобрил
    PENDING --> REJECTED : ADMIN отклонил (с причиной)
    REJECTED --> DRAFT : автор — вернуть в черновик
    REJECTED --> PENDING : автор исправил и подал повторно
    PUBLISHED --> PENDING : автор существенно изменил карточку (повторная модерация)
    PUBLISHED --> ARCHIVED : автор или ADMIN снял с публикации
    ARCHIVED --> DRAFT : автор восстановил черновик
    ARCHIVED --> [*]
```

### Права переходов

| Переход | Кто | Условия |
|---|---|---|
| DRAFT → PENDING | Автор | Карточка валидна: заголовок, ≥ 1 фото результата, ≥ 1 шаг, ингредиенты, цена/лицензия заданы |
| PENDING → PUBLISHED | ADMIN | Модерация: фото — авторские, аллергены заполнены, нет запрещённого контента |
| PENDING → REJECTED | ADMIN | Обязательна причина (показывается автору) |
| REJECTED → PENDING | Автор | После правок; счётчик попыток не ограничен |
| REJECTED → DRAFT | Автор | Всегда |
| PUBLISHED → PENDING | Автор | Существенное редактирование (цена, лицензия, состав, шаги) — повторная модерация; купившие сохраняют доступ к купленной версии snapshot'а |
| PUBLISHED → ARCHIVED | Автор / ADMIN | Автор — в любой момент; ADMIN — при нарушении. Уже проданные доступы сохраняются |
| ARCHIVED → DRAFT | Автор | Восстановление |

Прямая публикация без модерации не предусмотрена. Покупка возможна только из `PUBLISHED`.

---

## 4. Покупка рецепта

### 4.1 Поток и модель доступа

1. Пользователь открывает карточку (`PUBLISHED`). Платный рецепт показывает цену; полные шаги скрыты (§6).
2. Оплата (платный) или «получить бесплатно» (price = 0).
3. Создаётся запись **`RecipePurchase`** (цель, Gaps): `userId`, `recipeId`, `priceKopecks`, `idempotencyKey @unique` — защита от двойного списания при ретрае.
4. **Доступ навсегда**: привязан к `User`, не истекает, не передаётся. Уникальность `(userId, recipeId)` — повторная покупка того же рецепта невозможна (кнопка меняется на «открыть»).

Ledger-проводка оплаты: `businessType = RECIPE_SALE` (**факт** — код добавлен в `src/lib/ledger.ts`), `businessId = purchaseId`, `idempotencyKey` вида `recipe_sale:<purchaseId>`.

Бесплатный рецепт: покупка со `priceKopecks = 0`, **ledger-проводки нет** (сумма 0 не проходит `assertBalanced`).

### 4.2 Комиссия платформы

**Факт** (`src/lib/finance/commission.ts`, `calcRecipeCommission`):

```
commissionKopecks   = max(RECIPE_MIN_COMMISSION_KOPECKS, round(price × RECIPE_COMMISSION_RATE))
authorPayoutKopecks = price − commissionKopecks
```

| Константа | Значение | Источник |
|---|---|---|
| `RECIPE_COMMISSION_RATE` | 0.2 (плоская 20%, без тарифов и категорий — в отличие от комиссии кондитера) | `src/lib/finance/config.ts` — факт |
| `RECIPE_MIN_COMMISSION_KOPECKS` | 2 000 (20 ₽) | `src/lib/finance/config.ts` — факт |

Пример срабатывания минимума: рецепт 80 ₽ (8 000 коп.) → 20% = 1 600 коп. < 2 000 → комиссия 20 ₽, автору 60 ₽.

### 4.3 Проводки покупки (факт — сценарий `scenarioRecipeSale`)

Рецепт 599 ₽ = 59 900 коп. → комиссия 20% = 11 980 коп. (**119,80 ₽**), автору 47 920 коп. (**479,20 ₽**).

| Транзакция | Счёт (`FinancialLedgerEntry.accountCode`) | Направление | Копейки | ₽ |
|---|---|---|---:|---:|
| T1 Покупка рецепта | `BUYER_PAID` | debit | 59 900 | 599,00 |
| T1 Покупка рецепта | `AUTHOR_ESCROW` | credit | 47 920 | 479,20 |
| T1 Покупка рецепта | `PLATFORM_COMMISSION` | credit | 11 980 | 119,80 |
| T2 Разблокировка автору (после холда 72ч) | `AUTHOR_ESCROW` | debit | 47 920 | 479,20 |
| T2 Разблокировка автору (после холда 72ч) | `MASTER_BALANCE` | credit | 47 920 | 479,20 |

Таблица сбалансирована (debit = credit внутри каждой транзакции), числа покрыты `finance.test.ts`. Коды `AUTHOR_ESCROW` и `GIFT_CERT_LIABILITY`, `businessType RECIPE_SALE` — **факт** (`src/lib/ledger.ts`). Средства автора попадают на общий счёт `MASTER_BALANCE` и выводятся существующим механизмом `Payout` (**факт-модель**, поле `confectionerId` — автор является `User`).

### 4.4 Выплата автору

| Параметр | Значение | Источник |
|---|---|---|
| Холд до разблокировки | 72 часа с момента покупки (`RECIPE_PAYOUT_HOLD_HOURS`) | факт, `config.ts` |
| Минимальная сумма выплаты | 1 000 ₽ (`MIN_PAYOUT_KOPECKS = 100_000`) | факт, `config.ts` |
| Механизм | `AUTHOR_ESCROW → MASTER_BALANCE` (T2), затем вывод через `Payout` с `idempotencyKey` | факт |

Холд 72ч — окно на возврат и жалобу («рецепт не открывается», «контент испорчен») до того, как деньги уйдут из эскроу.

### 4.5 Политика возвратов (цифровой товар)

| Условие | Решение |
|---|---|
| Техническая невозможность доступа (битый PDF, файл не отдаётся, контент не соответствует опубликованному описанию — обрыв шагов) | Возврат 100% в течение **24 часов** с покупки. Комиссия платформы возвращается вместе с ценой |
| «Не понравилось», «сложнее, чем думал», «нет нужного оборудования» | Без возврата (цифровой товар скопируем/просматриваем) |
| После 24ч | Только по решению ADMIN (исключительные случаи) |

Проводка возврата (**цель**): до T2 — `AUTHOR_ESCROW` debit + `PLATFORM_COMMISSION` debit → `BUYER_PAID` credit; после T2 — источники `MASTER_BALANCE` + `PLATFORM_COMMISSION`. Реализация — в `src/lib/finance/refunds.ts` (цель), с `idempotencyKey` вида `recipe_refund:<purchaseId>`.

### 4.6 Лицензии использования

| Лицензия | Что разрешено покупателю | Что запрещено |
|---|---|---|
| `PERSONAL` (личное) | Печать/приготовление для себя, семьи, близких; скачивание PDF | Продажа изделий, приготовление на продажу, передача/перепродажа самого рецепта |
| `COMMERCIAL` (коммерческое) | Всё из `PERSONAL` + изготовление и продажа изделий по рецепту в своём кондитерском деле | Перепродажа, публикация, передача текста/PDF рецепта третьим лицам как продукта |

Бесплатные рецепты публикуются с `PERSONAL` по умолчанию. Смена лицензии после публикации = повторная модерация; у купивших сохраняется лицензия на момент покупки (snapshot в `RecipePurchase`).

---

## 5. Отзывы, рейтинг и связь с заказами

### 5.1 Отзывы — модель `RecipeReview` (цель, Gaps)

| Правило | Значение |
|---|---|
| Кто может оставить | Только владелец `RecipePurchase` (проверка по `(userId, recipeId)`) |
| Один отзыв на пользователя | `@@unique([recipeId, userId])` |
| Оценка | 1..5; доп. флаги «испёк по рецепту» (`isBaked`), фото результата (опционально, та же валидация MIME/размера, что §2.11) |
| Агрегаты | `Recipe.ratingAvg`, `Recipe.ratingCount` — счётчики, обновляются при создании/удалении отзыва (**цель**; паттерн как у факт-модели `Product.ratingAvg/ratingCount`) |
| Модерация | Жалоба на отзыв → скрытие ADMIN'ом; отзыв не удаляет права доступа |

### 5.2 Связь рецепта с заказом «испекли по этому рецепту»

**Цель**: добавить в факт-модель `OrderItem` опциональное поле `recipeId String?` + связь `recipe Recipe?`. Тогда:

- покупатель может указать при заказе или после — «испекли по этому рецепту» (штучная атрибуция, `isCustom` остаётся без изменений);
- автор рецепта видит статистику «сколько заказов сделано по рецепту» (метрика раздела 7);
- поле заполняется вручную покупателем, не влияет на расчёт комиссии заказа (комиссия рецепта уже уплачена при покупке доступа).

---

## 6. Анти-пиратство

| Мера | Описание | Статус |
|---|---|---|
| Watermark PDF | При каждом скачивании PDF генерируется персонально: на каждой странице диагональный полупрозрачный watermark с именем покупателя, e-mail и id покупки (`Watermark: Ivan P. • ivan@mail.ru • purchase:abc123`) | цель |
| Запрет предпросмотра полных шагов | Для платных рецептов API отдаёт публично: заголовок, описание, фото результата, перечень ингредиентов без количеств, первые 2 шага без точных граммовок. Полные шаги/количества — только по факту покупки (`RecipePurchase` в бэкенде, не по флагу на клиенте) | цель |
| Rate limit на скачивание | ≤ 10 скачиваний PDF в час на пользователя на рецепт (лимитер на download-эндпоинте; при превышении — 429) | цель |
| Скрытие количеств в метаданных | Ингредиенты без количеств не отдаются в публичном API вообще, не «прячутся» на фронте | цель |

**Честная оговорка о пределах защиты.** Полностью предотвратить копирование цифрового контента невозможно: скриншоты, съёмка экрана, OCR, шаринг аккаунта, повторная раздача PDF. Watermark и лимиты — средство **удержания** (de-deterrent): снижают удобство перепродажи, делают источник утечки трассируемым и дают основание для блокировки аккаунта по правилам платформы. Дополнительные меры (DRM, запатентованный плеер) не применяются — они ломают UX печати PDF, а ожидаемый эффект не окупается.

---

## 7. Аналитика автора

**Цель**: событийная модель `RecipeViewEvent` (каждый просмотр карточки) + агрегаты-счётчики на `Recipe` (читаются быстро, пересчитываются из событий при необходимости).

| Метрика | Что пишется | Куда |
|---|---|---|
| Просмотры карточки | Событие при открытии карточки: `recipeId`, `userId?` (null для анонимов), `source` (`SEARCH \| CATALOG \| LINK \| ADS`), `createdAt` | `RecipeViewEvent` (событие) + счётчик `Recipe.viewCount` (агрегат) |
| Уникальные просмотры | `count(distinct userId/анонимный id)` за период | Производная по `RecipeViewEvent`, не хранится |
| Покупки | Строки `RecipePurchase` (`priceKopecks`) | `RecipePurchase` (факт записи) + счётчик `Recipe.purchaseCount` |
| Конверсия в покупку | `purchaseCount / uniqueViews` за период | Производная, считается на чтении; не хранится |
| Доход автора | Сумма `authorPayoutKopecks` по покупкам рецепта | Счётчик `Recipe.authorEarningsKopecks` (агрегат) + истина в ledger (`AUTHOR_ESCROW`/`MASTER_BALANCE`) |
| Скачивания PDF | Успешные download-ответы | Счётчик `Recipe.downloadCount` |
| «Испекли по рецепту» | Заказы, у которых `OrderItem.recipeId` заполнен | Производная по `OrderItem` |

Принцип: **агрегаты — для дашборда автора (быстро), события/ledger — истина для пересчёта**. Счётчики допускают расхождение после сбоев; периодический пересчёт из `RecipeViewEvent` и `FinancialLedgerEntry` — задача обслуживания.

---

## 8. Gaps: расхождения документ ↔ schema.prisma

**Факт**: моделей рецептов в `prisma/schema.prisma` нет (`User.role`, `Product`, `ConfectionerProfile`, `FinancialTransaction`/`FinancialLedgerEntry`, `Payout`, `Session` — есть; `Recipe` — нет). Ниже — **аддитивные** диффы (ничего из существующего не удаляется и не переименовывается), совместимые с SQLite / Prisma 6.

> ⚠️ Примечание про enum: текущая схема под SQLite использует `String`-поля со значениями в комментарии (паттерн `User.role`, `Order.status`). Если установленная версия Prisma не принимает `enum` на SQLite-провайдере — используйте fallback: удалить `enum`-блоки из диффа, а поля объявить как `String` с комментарием значений (как в остальной схеме). Миграции **не выполняются** в рамках этого документа.

### 8.1 Enums `RecipeStatus` и `RecipeLicense`

```diff
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@
 // ============ УВЕДОМЛЕНИЯ (outbox-подобная очередь) ============
 // ... (существующий блок Notification остаётся без изменений) ...

+// ============ МАРКЕТПЛЕЙС РЕЦЕПТОВ ============
+
+enum RecipeStatus {
+  DRAFT
+  PENDING
+  PUBLISHED
+  REJECTED
+  ARCHIVED
+}
+
+enum RecipeLicense {
+  PERSONAL
+  COMMERCIAL
+}
```

### 8.2 Модель `Recipe`

```diff
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@
+model Recipe {
+  id              String        @id @default(cuid())
+  authorId        String
+  author          User          @relation("RecipeAuthor", fields: [authorId], references: [id], onDelete: Cascade)
+  categoryId      String
+  category        Category      @relation(fields: [categoryId], references: [id])
+  title           String        // 5..120 символов (валидация в приложении)
+  description     String        @default("") // <= 5000 символов
+  tagsJson        String?       // JSON массив тегов, <= 10
+  difficulty      String        @default("MEDIUM") // EASY | MEDIUM | HARD
+  prepMinutes     Int           @default(0)
+  cookMinutes     Int           @default(0)
+  servings        Int?
+  yieldG          Int?
+  stepsJson       String        // JSON: [{ seq, text, photoUrl? }], <= 50 шагов
+  coverImageUrl   String        // фото готового результата, обязательное
+  galleryJson     String?       // JSON массив URL, <= 8
+  kcalPerServing  Float?
+  proteinG        Float?
+  fatG            Float?
+  carbsG          Float?
+  allergensJson   String        // JSON массив из справочника аллергенов
+  equipmentJson   String?       // JSON массив строк, <= 15
+  priceKopecks    Int           @default(0) // 0 = бесплатный; платный >= 1000
+  license         RecipeLicense @default(PERSONAL)
+  status          RecipeStatus  @default(DRAFT)
+  rejectionReason String?
+  // агрегаты-счётчики аналитики (истина — RecipeViewEvent / ledger, см. §7)
+  viewCount       Int           @default(0)
+  purchaseCount   Int           @default(0)
+  downloadCount   Int           @default(0)
+  authorEarningsKopecks Int     @default(0)
+  ratingAvg       Float         @default(0)
+  ratingCount     Int           @default(0)
+  createdAt       DateTime      @default(now())
+  updatedAt       DateTime      @updatedAt
+
+  ingredients RecipeIngredient[]
+  purchases   RecipePurchase[]
+  reviews     RecipeReview[]
+  views       RecipeViewEvent[]
+  orderItems  OrderItem[]
+
+  @@index([authorId])
+  @@index([status, categoryId])
+}
```

### 8.3 Модели `Ingredient` и `RecipeIngredient` (кнопка «купить ингредиенты»)

```diff
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@
+model Ingredient {
+  id        String @id @default(cuid())
+  name      String @unique // «мука пшеничная в/с», «желатин листовой»
+  baseUnit  String @default("G") // G | ML | PCS | TSP | TBSP
+  createdAt DateTime @default(now())
+
+  recipeIngredients RecipeIngredient[]
+}
+
+model RecipeIngredient {
+  id              String  @id @default(cuid())
+  recipeId        String
+  recipe          Recipe  @relation(fields: [recipeId], references: [id], onDelete: Cascade)
+  ingredientId    String? // заполнено → кнопка «купить ингредиенты» (будущие SupplierProfile/InventoryItem)
+  ingredient      Ingredient? @relation(fields: [ingredientId], references: [id])
+  nameSnapshot    String  // текст строки, даже без связи с Ingredient
+  amount          Float   // количество, > 0
+  unit            String  // G | ML | PCS | TSP | TBSP | PINCH | ...
+  note            String? // «просеять», «комнатной температуры»
+  sortOrder       Int     @default(0)
+
+  @@index([recipeId])
+}
```

### 8.4 Модель `RecipePurchase` (доступ навсегда, идемпотентность)

```diff
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@
+model RecipePurchase {
+  id             String   @id @default(cuid())
+  userId         String
+  user           User     @relation(fields: [userId], references: [id], onDelete: Cascade)
+  recipeId       String
+  recipe         Recipe   @relation(fields: [recipeId], references: [id], onDelete: Cascade)
+  priceKopecks   Int      // snapshot цены на момент покупки; 0 = бесплатный
+  license        RecipeLicense // snapshot лицензии на момент покупки
+  idempotencyKey String   @unique // защита от двойного списания
+  createdAt      DateTime @default(now())
+
+  @@unique([userId, recipeId]) // доступ навсегда, повторная покупка невозможна
+  @@index([recipeId])
+}
```

### 8.5 Модель `RecipeReview`

```diff
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@
+model RecipeReview {
+  id        String  @id @default(cuid())
+  recipeId  String
+  recipe    Recipe  @relation(fields: [recipeId], references: [id], onDelete: Cascade)
+  userId    String
+  user      User    @relation(fields: [userId], references: [id], onDelete: Cascade)
+  rating    Int     // 1..5, валидация в приложении
+  isBaked   Boolean @default(false) // «испёк по этому рецепту»
+  photoUrl  String? // фото результата (та же валидация MIME/размера, что у карточки)
+  comment   String  @default("")
+  hidden    Boolean @default(false) // скрыт модератором
+  createdAt DateTime @default(now())
+
+  @@unique([recipeId, userId]) // один отзыв на пользователя
+  @@index([recipeId])
+}
```

### 8.6 Модель `RecipeViewEvent` (аналитика)

```diff
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@
+model RecipeViewEvent {
+  id         String   @id @default(cuid())
+  recipeId   String
+  recipe     Recipe   @relation(fields: [recipeId], references: [id], onDelete: Cascade)
+  userId     String?  // null для анонимных просмотров
+  source     String   @default("CATALOG") // SEARCH | CATALOG | LINK | ADS
+  createdAt  DateTime @default(now())
+
+  @@index([recipeId, createdAt])
+}
```

### 8.7 Аддитивные правки существующих моделей

```diff
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@
 model User {
   ...
   orderMedia     OrderMedia[]
   ledgerActor    FinancialTransaction[]
+  recipes        Recipe[]         @relation("RecipeAuthor")
+  recipePurchases RecipePurchase[]
+  recipeReviews  RecipeReview[]
+  recipeViews    RecipeViewEvent[]
 
   @@index([role])
 }
@@
 model Category {
   ...
   products Product[]
+  recipes  Recipe[]
 }
@@
 model OrderItem {
   ...
   titleSnapshot String
   qty           Int
   priceKopecks  Int
   isCustom      Boolean @default(false)
+  recipeId      String?   // «испекли по этому рецепту» (заполняет покупатель, см. §5.2)
+  recipe        Recipe?   @relation(fields: [recipeId], references: [id])
 }
```

Все правки аддитивны: существующие поля, модели и связи не удаляются и не переименовываются; `onDelete: Cascade` у новых связей не влияет на существующие данные. Миграции НЕ выполнять — модель данных в этом разделе утверждается как целевая.

---

## 9. Открытые вопросы владельцу

| # | Вопрос | Контекст |
|---|---|---|
| 1 | **Утвердить ставку комиссии рецептов 20% (плоская) и минимум 20 ₽** | `RECIPE_COMMISSION_RATE = 0.2`, `RECIPE_MIN_COMMISSION_KOPECKS = 2_000` — проектные значения в `config.ts`, покрыты тестами. Для сравнения: комиссия кондитера — тарифная сетка 8–12% |
| 2 | **Утвердить холд выплаты автору 72 часа** | `RECIPE_PAYOUT_HOLD_HOURS = 72` (у кондитера — 24ч). Длиннее холда заказов: у цифрового товара нет эскроу-события «передача», холд — единственное окно на возврат/жалобу |
| 3 | **Политика возвратов цифрового товара** | Возврат только при технической невозможности доступа, окно 24ч. Достаточно ли? Включать ли «не соответствует описанию» как основание? Кто платит за возврат после T2 (деньги уже в `MASTER_BALANCE` автора) |
| 4 | **Лицензии** | Достаточно ли двух вариантов (`PERSONAL` / `COMMERCIAL`)? Нужен ли промежуточный «коммерческий с лимитом N изделий в месяц» и отличающаяся цена |
| 5 | **Пределы анти-пиратства** | Согласовать watermark (имя+email покупателя на каждой странице), запрет полного предпросмотра, rate limit 10 скачиваний/час и юридические последствия репоста (блокировка аккаунта). Подтвердить, что DRM не требуется |
| 6 | **Роль автора** | Вводить ли `RECIPE_DEVELOPER` как отдельную роль или авторами рецептов остаются `CONFECTIONER` (и покупатели) |
| 7 | **Модерация** | Ручная модерация ADMIN перед публикацией — достаточно на старте или нужен автопроверочный чеклист (фото, аллергены, запрещённый контент) |
| 8 | **Кнопка «купить ингредиенты»** | Приоритет связи с будущими `SupplierProfile`/`InventoryItem`: запускать маркетплейс рецептов без неё (строки ингредиентов без количеств в предпросмотре) или отложить |
