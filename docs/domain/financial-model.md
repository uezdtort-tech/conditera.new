# Финансовая модель Conditera

> Документ уровня «источник истины». Версия 2.0.
> Все формулы реализованы как чистые функции `src/lib/finance/*.ts` и покрыты
> юнит-тестами: `bunx vitest run src/lib/finance` (63 теста). Числовые примеры
> этого раздела — те же тест-кейсы: документ и код не могут разойтись.
> Валюта RUB; все суммы в копейках (целые числа); округление `Math.round` (half-up).
>
> Обозначения: **[факт]** — реализовано; **[цель]** — требуется решение/миграция.
> Значения ставок по умолчанию — проектные; финальные суммы утверждает владелец
> (раздел «Открытые вопросы владельцу»).
>
> **v2.0 (2026-12-01):** интегрирован внешний финансовый план (§13–§16):
> реестр линий монетизации, юнит-экономика и бизнес-план 24 месяцев как
> исполняемый код `src/lib/finance/plan.ts`, метрики раннего предупреждения.
> Тарифная сетка канона подтверждена: **BASIC/ADVANCED/TOP** — внешняя сетка
> START/PROFI/PREMIUM/BUSINESS ссылалась на модули, отсутствующие в репозитории
> (вопрос 1a закрыт). Числовой план: `docs/domain/financial-plan.md`.

---

## 1. Принципы

1. **Копейки.** Любая сумма — целое число копеек (`src/lib/money.ts`) [факт].
2. **Неизменяемый ledger.** `FinancialTransaction` + `FinancialLedgerEntry` — двойная
   запись; исправления только компенсирующими транзакциями; баланс пользователя —
   производное значение [факт, комментарий в схеме].
3. **Двойная запись.** Внутри транзакции `sum(debit) == sum(credit)`;
   проверка `assertBalanced()` до записи [факт, `src/lib/ledger.ts`].
4. **Идемпотентность.** Каждое денежное движение — `idempotencyKey @unique`;
   повторный вызов `recordLedger()` не создаёт дубль [факт].
5. **Чистые функции.** Все расчёты — без БД/времени/побочных эффектов;
   импотентны к вызову; тестируемы [факт, `src/lib/finance`].

### План счетов (`LedgerAccount`) [факт]

| Код | Назначение |
|---|---|
| `BUYER_PAID` | деньги, внесённые покупателем (нетто-позиция входящих платежей минус возвраты) |
| `MASTER_ESCROW` | обеспеченные средства сделки у кондитера |
| `MASTER_BALANCE` | доступно к выплате кондитеру |
| `PLATFORM_COMMISSION` | комиссия платформы |
| `SERVICE_FEE` | сервисный сбор покупателя |
| `EXTERNAL_PAYOUT` | выплачено вовне (карта получателя) |
| `PLATFORM_PROMO_COMPENSATION` | компенсация платформой своей доли промо-скидки (2025-Q4) |
| `LOYALTY_LIABILITY` | обязательство по баллам лояльности (2025-Q4) |
| `GIFT_CERT_LIABILITY` | обязательство по подарочным сертификатам (2025-Q4) |
| `AUTHOR_ESCROW` | эскроу автора рецепта, маркетплейс рецептов (2025-Q4) |

Поле `FinancialLedgerEntry.accountCode` — `String` в БД: новые коды не требуют
миграции, только расширения union-типа в `src/lib/ledger.ts` [факт].

---

## 2. Комиссия платформы

Реализация: `calcCommission()` в `src/lib/finance/commission.ts`; константы —
`src/lib/finance/config.ts`.

### 2.1. Сетка по тарифу (`Tariff`)

| Тариф | Ставка | Абонплата/мес | Дополнительно (цель) |
|---|---|---|---|
| BASIC | 12% | 0 ₽ | — |
| ADVANCED | 10% | 990 ₽ | аналитика, приоритет в каталоге |
| TOP | 8% | 2 990 ₽ | + баннерные слоты со скидкой, продвинутые отчёты |

Абонплата — доход платформы вне ledger сделок (отдельная транзакция `SUBSCRIPTION`,
цель). Факт: `TARIFF_RATES`, `TARIFF_MONTHLY_FEE_KOPECKS` [config.ts].

### 2.2. Множители категории (`CategoryKey`)

| Категория | Множитель | Комментарий |
|---|---|---|
| CAKE | 1.00 | базовый кейс, высокая себестоимость |
| BENTO | 0.95 | массовый сегмент |
| DESSERTS | 0.90 | низкий чек, высокая оборачиваемость |
| SETS | 0.95 | наборы |
| SWEET_TABLE | 0.85 | крупные B2C/B2B сделки, мотивация объёма |
| OTHER | 1.00 | новые вертикали по умолчанию (точка расширения) |

### 2.3. B2B-сегмент

Ставка снижается на **2 п.п.**; минимальная комиссия **300 ₽** (B2C — 50 ₽).

### 2.4. Формула итоговой комиссии

```
rate        = TARIFF_RATES[tariff] × CATEGORY_MULTIPLIER[category] − (B2B ? 2п.п. : 0)
payable     = itemsTotal − discount            // скидка промокода уменьшает базу
commission  = max(floor, round(payable × rate))
floor       = B2B ? 300 ₽ : 50 ₽               // MIN_COMMISSION_KOPECKS [факт money.ts]
serviceFee  = max(minFee, round(payable × feeRate))   // B2C: 3%/30₽; B2B: 1%/200₽
platformShare  = min(round(discount × PLATFORM_PROMO_SHARE), commission)  // 50%
confectionerShare = discount − platformShare
masterPayout   = payable − commission + platformShare
```

**Кто платит за скидку.** Промо-скидка делится 50/50: доля платформы возвращается
кондитеру компенсацией из комиссии (`PROMO_COMPENSATION`), доля кондитера —
его часть (база комиссии считается от суммы после скидки). Платформа никогда
не уходит в минус: компенсация capped комиссией.

**Защита маржи платформы:** floor 50 ₽/300 ₽ не зависит от скидок; компенсация
промо не превышает комиссию; сервисный сбор всегда остаётся у платформы при
частичном возврате после начала производства.

Совместимость с кодом: `money.ts` (`COMMISSION_RATE=0.12, MIN_COMMISSION_KOPECKS=5000,
SERVICE_FEE_RATE=0.03, MIN_SERVICE_FEE_KOPECKS=3000`) — частный случай сетки
(BASIC × CAKE × B2C). Расхождение по базе сервисного сбора — Gap F1.

### 2.5. Рецепты (отдельная сетка)

`calcRecipeCommission(price)`: ставка **20%**, floor **20 ₽**; автору — остаток
[факт config.ts]. Холд автору — 72 ч (§4.3).

---

## 3. Эскроу

Схема: `payment → hold → release | partial-refund | full-refund` [факт частично].

```mermaid
flowchart TD
    P["Оплата: ORDER_PAYMENT"] --> H["Держим: MASTER_ESCROW (payable − комиссия + доставка)"]
    H -->|"HANDED_OVER → COMPLETED (покупатель)"| REL["RELEASE: ORDER_COMPLETION, эскроу → MASTER_BALANCE"]
    H -->|"автоподтверждение через 48ч (SYSTEM)"| REL
    H -->|"спор решён в пользу сделки (SYSTEM)"| REL
    H -->|"спор: частичный возврат"| PR["PARTIAL: DISPUTE_REFUND (см. §6)"]
    H -->|"полный возврат"| FR["FULL: ORDER_REFUND / DISPUTE_REFUND"]
    REL --> HOLD["Холд выплаты 24ч"] --> PW["Окно выплат пн/чт 10:00 UTC"]
```

**Состав эскроу.** При оплате в `MASTER_ESCROW` попадает `payable − commission +
deliveryFee`: доставка исполняется кондитером и держится в эскроу; комиссия и
сервисный сбор — сразу на счетах платформы [факт, `paymentLines()`].

**События разблокировки** [факт, `escrowTimeline()`]:
- покупатель подтвердил передачу (`HANDED_OVER → COMPLETED`, роль BUYER);
- автоподтверждение через **48 ч** после `HANDED_OVER` (`isAutoConfirmDue`, роль SYSTEM);
- спор решён в пользу сделки (`DISPUTED → COMPLETED`, SYSTEM).

**Таймауты:** автоподтверждение 48 ч; окно претензии по качеству 24 ч
(`QUALITY_CLAIM_WINDOW_HOURS`); холд выплаты 24 ч; минимальная выплата 1 000 ₽.

**Споры:** `Dispute` фиксирует `amountAtRiskKopecks`; пока статус `OPEN`,
эскроу заморожен (никаких проводок); решение — `DISPUTE_REFUND` (покупателю,
частично/полностью) или `DISPUTE_RELEASE` (кондитеру) [факт, businessType].

---

## 4. Выплаты кондитерам

### 4.1. Расписание и ограничения [факт, `payouts.ts`]

- Окна обработки: **пн/чт 10:00 UTC** (`nextPayoutWindow`).
- Минимальная сумма: **1 000 ₽** (`MIN_PAYOUT_KOPECKS`).
- Холд после `COMPLETED`: **24 ч** (`holdReleaseDate`).
- Баланс в эскроу не выплачивается, пока заказ не завершён или спор не решён.

### 4.2. Ledger-модель выплаты [факт]

`Payout` (REQUESTED → APPROVED → PROCESSING → PAID | FAILED | CANCELLED,
`idempotencyKey @unique`) → транзакция `PAYOUT`:
`debit MASTER_BALANCE / credit EXTERNAL_PAYOUT`. Отмена выплаты — `PAYOUT_CANCEL`
(обратная проводка, баланс восстанавливается).

### 4.3. Выплаты авторам рецептов [факт частично, модель — цель]

Покупка: `RECIPE_SALE`: `debit BUYER_PAID / credit AUTHOR_ESCROW + PLATFORM_COMMISSION`;
через 72 ч — `debit AUTHOR_ESCROW / credit MASTER_BALANCE`; далее общий конвейер выплат.
Минимальная выплата та же — 1 000 ₽.

### 4.4. Типы денежных движений (`MoneyTxType` ↔ `businessType`)

Владелец ТЗ запросил enum `MoneyTxType`. В фактической схеме роль типа выполняет
`FinancialTransaction.businessType` (String). Маппинг целевого `MoneyTxType`:

| MoneyTxType (цель) | businessType (факт/цель) | Счёта | Статус |
|---|---|---|---|
| payment | `ORDER_PAYMENT` | BUYER_PAID → эскроу/комиссия/сбор | факт |
| commission | часть `ORDER_PAYMENT` / `RECIPE_SALE` | PLATFORM_COMMISSION | факт |
| payout | `PAYOUT` / `PAYOUT_CANCEL` | MASTER_BALANCE ↔ EXTERNAL_PAYOUT | факт |
| refund | `ORDER_REFUND` / `DISPUTE_REFUND` | эскроу/комиссия/сбор → BUYER_PAID | факт |
| promo | `PROMO_COMPENSATION` | PLATFORM_COMMISSION → MASTER_ESCROW | факт (2025-Q4) |
| referral_bonus | `REFERRAL_BONUS` (цель) | PLATFORM_COMMISSION → MASTER_BALANCE | цель |
| certificate | продажа/погашение сертификата | GIFT_CERT_LIABILITY | цель |
| loyalty | начисление/списание баллов | LOYALTY_LIABILITY | цель |
| adjustment | `ADJUSTMENT` (цель) | произвольный, требует роли ADMIN + причины в metadata | цель |

SQLite не поддерживает enum — `MoneyTxType` вводится как String-константы в
`finance/config.ts` при переходе на PostgreSQL 17 (Gap F2).

---

## 5. Налоговые режимы (`TaxMode`)

Факт: `ConfectionerProfile.activityType = INDIVIDUAL | SELF_EMPLOYED | IP | STUDIO`.
Целевой enum `TaxMode` (SELF_EMPLOYED / IP_USN / OOO) — при переходе на Postgres 17.
Налоги НЕ проходят по ledger платформы (платформа не налоговый агент), но чековые
данные хранятся в `FinancialTransaction.metadata` (цель).

| Режим | Налог | Кто выставляет чек/документ | Проводки |
|---|---|---|---|
| Самозанятый (НПД) | 4% физлицам / 6% юрлицам | кондитер через «Мой налог» (чек на полную сумму покупателя, вкл. комиссию и сбор); платформа передаёт данные API при подключении [цель] | ledger без изменений; в metadata: чекНПД receiptId, дата |
| ИП (УСН 6%) | УСН 6% | кондитер: чек ККТ / УПД на сумму покупателя; платформа выставляет кондитеру счёт на комиссию (акт агентских услуг) | ledger без изменений; metadata: счётНаКомиссию № |
| ООО/Студия (УСН/ОСНО) | по системе ООО | ООО-кондитер: счёт+акт/УПД; платформа — счёт на комиссию; при ОСНО — НДС в рамках агентского договора [юридическая схема подлежит проверке юристом] | ledger без изменений; metadata |

Правило: комиссия платформы считается от суммы после скидки, **включая** доставку
исключительно как исполняемую кондитером (не облагается отдельной комиссией).
Чек покупателю всегда на итоговую оплаченную сумму (`totalKopecks`).

---

## 6. Возвраты и отмены: матрица

Реализация: `resolveRefundPolicy(status, reason, initiator)` + `calcRefundAmounts()`
[факт, `src/lib/finance/refunds.ts`]. Каждая комбинация заполнена явно; незнакомые —
строгий deny.

| Статус × Причина × Инициатор | Полный | Частичный | Сервисный сбор | Доставка | Комиссия |
|---|---|---|---|---|---|
| AWAITING_PAYMENT × любая | — (денег нет) | — | — | — | — |
| PAID / ACCEPTED × CONFECTIONER_FAULT, NOT_DELIVERED | ✓ (BUYER/MASTER) | ✓ | возврат | возврат | FULL_RETURN |
| PAID / ACCEPTED × BUYER_CHANGE_OF_MIND | ✓ | ✓ | возврат | возврат | FULL_RETURN |
| IN_PRODUCTION…HANDOVER_PENDING × CONFECTIONER_FAULT, NOT_DELIVERED | ✓ | ✓ | возврат | возврат | FULL_RETURN |
| IN_PRODUCTION…HANDOVER_PENDING × QUALITY_DEFECT × BUYER | — | ✓ по решению спора | удержан | удержана | RECALC |
| IN_PRODUCTION…HANDOVER_PENDING × QUALITY_DEFECT × ADMIN | ✓ | ✓ | удержан | удержана | RECALC/FULL_RETURN |
| IN_PRODUCTION…HANDOVER_PENDING × BUYER_CHANGE_OF_MIND | — | ✓ | удержан | удержана | RETAIN |
| HANDED_OVER / COMPLETED × QUALITY_DEFECT × ADMIN | ✓ | ✓ | удержан | удержана (COMPLETED) | RECALC/FULL_RETURN |
| HANDED_OVER / COMPLETED × CONFECTIONER_FAULT, NOT_DELIVERED | ✓ (ADMIN) | ✓ | возврат | возврат | FULL_RETURN |
| HANDED_OVER / COMPLETED × прочее | — | — | — | — | — |
| CANCELLED / DISPUTED × прямые возвраты | — (движение только по результатам процедуры) | | | | |

Формулы сумм:

```
Полный возврат:
  buyerRefund  = payable + serviceFee + deliveryFee
  fromEscrow   = payable − commission + deliveryFee   // фактическое содержимое эскроу
  возвраты     = commission (FULL_RETURN), serviceFee, deliveryFee

Частичный возврат (RECALC):
  refundItems      = решение спора (≤ payable)
  commissionAfter  = max(floor, round((payable − refundItems) × rate))
  commissionRefund = commission − commissionAfter
  buyerRefund      = refundItems + commissionRefund
  fromEscrow       = refundItems
```

---

## 7. Промо-механика

### 7.1. Источники средств и порядок применения (стек) [факт, `promos.ts`]

Порядок жёсткий (иначе расчёты не детерминированы):

1. **Промокод** (`PromoCode` — модель отсутствует в схеме, цель; в расчётах —
   `promoPercent`/`promoFixedKopecks`) — скидка на товар, уменьшает комиссионную
   базу; делится 50/50 (§2.4).
2. **Баллы лояльности** (`LoyaltyTransaction`) — обязательство платформы
   (`LOYALTY_LIABILITY`), списываются вторыми, комиссионную базу НЕ уменьшают;
   лимит — 30% суммы после промокода.
3. **Подарочный сертификат** (`GiftCertificate` — модель отсутствует, цель;
   `GIFT_CERT_LIABILITY`) — платёжное средство, покрывает остаток, базу НЕ уменьшает.

### 7.2. Сроки сгорания [цель]

| Механика | Начисление | Сгорание |
|---|---|---|
| Баллы лояльности | 5% от суммы заказа (проектное значение) | 12 месяцев с начисления |
| Сертификат | покупка/подарок | 12 месяцев с активации; остаток не возвращается деньгами |
| Реферальный бонус | 300 ₽ рефереру + 300 ₽ новому (проектное) | баллом, сгорает через 12 мес |
| Промокод | выдача кампанией | срок действия кампании |

Требуемые поля (`expiresAt`) — Gap F3. Сгорание = компенсирующая транзакция
`LOYALTY_EXPIRE` / `GIFT_CERT_EXPIRE` (цель) с нулевым влиянием на деньги платформы.

### 7.3. Рефералки

Бонус начисляется после **первого завершённого** заказа реферала (COMPLETED),
с холдом 24 ч наравне с обычной выплатой; источник — `PLATFORM_COMMISSION`
заказанного заказа (бонус не может превышать комиссию заказа; цель).

---

## 8. Реклама и продвижение [факт, `ads.ts`]

| Размещение | Модель | Цена |
|---|---|---|
| CATALOG_TOP (закреп в каталоге города) | фикс/день | 1 500 ₽/день |
| CATEGORY_BANNER | фикс/неделя | 2 500 ₽/нед |
| HOMEPAGE_BANNER | фикс/неделя | 8 000 ₽/нед |
| CPM_SLOT (показы в каталоге) | CPM | 50 ₽ / 1000 показов (округление вверх до блока 1000) |

```
cost(CPM)  = ceil(impressions / 1000) × ADS_CPM_KOPECKS
cost(FIX)  = units × price(placement)
```

Биллинг: кампания списывается с баланса рекламодателя (`SUPPLIER` — свои кампании;
кондитер — своё продвижение) транзакцией `ADS_BILLING` (цель): debit MASTER_BALANCE
/ credit PLATFORM_COMMISSION. Отказ в размещении (модерация) → полный refund кампании.
Единая сетка для поставщиков и кондитеров.

---

## 9. Сквозные числовые примеры

Каждый пример — функция `src/lib/finance/examples.ts`, покрытая тестами
(`finance.test.ts`). Таблица «вход → проводки → баланс» ниже воспроизводит
результаты функций 1:1. Запуск сверки: `bunx vitest run src/lib/finance`.

### Пример 1. Торт 5 000 ₽ с промокодом 500 ₽ (B2C, BASIC, CAKE)

Вход: items 5 000 ₽; promo 500 ₽; доставка 300 ₽.
Расчёт: payable 4 500; ставка 12%; комиссия **540 ₽**; сбор 3% → **135 ₽**;
сплит промо: платформа **250 ₽**, кондитер **250 ₽**; masterPayout (товар)
**4 210 ₽**; покупатель платит **4 935 ₽** (4 500 + 135 + 300).

| Транзакция | Счёт | Debit | Credit |
|---|---|---|---|
| T1 Оплата | BUYER_PAID | 4 935 ₽ | |
| T1 Оплата | MASTER_ESCROW | | 4 260 ₽ |
| T1 Оплата | PLATFORM_COMMISSION | | 540 ₽ |
| T1 Оплата | SERVICE_FEE | | 135 ₽ |
| T2 Компенсация промо | PLATFORM_COMMISSION | 250 ₽ | |
| T2 Компенсация промо | MASTER_ESCROW | | 250 ₽ |
| T3 Завершение | MASTER_ESCROW | 4 510 ₽ | |
| T3 Завершение | MASTER_BALANCE | | 4 510 ₽ |
| T4 Выплата | MASTER_BALANCE | 4 510 ₽ | |
| T4 Выплата | EXTERNAL_PAYOUT | | 4 510 ₽ |

Баланс: платформа чистыми **290 ₽** (540 − 250) + сбор 135 ₽; кондитер **4 510 ₽**
(4 210 + 300 доставка); покупатель 4 935 ₽ = 4 510 + 290 + 135 ✓ (тест: зелёный).

### Пример 2. B2B-заказ 50 000 ₽ (WHOLESALER, ADVANCED, SETS)

Расчёт: ставка 10% × 0.95 − 2 п.п. = **7.5%**; комиссия **3 750 ₽**; сбор 1% →
**500 ₽**; доставка 300 ₽; покупатель платит **50 800 ₽**; эскроу **46 550 ₽**.

| Транзакция | Счёт | Debit | Credit |
|---|---|---|---|
| T1 Оплата | BUYER_PAID | 50 800 ₽ | |
| T1 Оплата | MASTER_ESCROW | | 46 550 ₽ |
| T1 Оплата | PLATFORM_COMMISSION | | 3 750 ₽ |
| T1 Оплата | SERVICE_FEE | | 500 ₽ |
| T3 Завершение | MASTER_ESCROW | 46 550 ₽ | |
| T3 Завершение | MASTER_BALANCE | | 46 550 ₽ |

Баланс: 46 550 + 3 750 + 500 = 50 800 ✓ (тест: зелёный).

### Пример 3. Возврат после начала производства (спор, скидка покупателю 40%)

Вход: база примера 1 без промо: комиссия 600 ₽, сбор 150 ₽, доставка 300 ₽,
оплачено 5 450 ₽, эскроу 4 700 ₽. Спор на `IN_PRODUCTION` (QUALITY_DEFECT, BUYER)
→ RECALC, решение: вернуть 40% товара = **2 000 ₽**.
Расчёт: commissionAfter = max(50, round(3 000 × 12%) = 360) → возврат комиссии
**240 ₽**; покупателю **2 240 ₽**; из эскроу 2 000 ₽.

| Транзакция | Счёт | Debit | Credit |
|---|---|---|---|
| T1 Оплата | BUYER_PAID | 5 450 ₽ | |
| T1 Оплата | MASTER_ESCROW | | 4 700 ₽ |
| T1 Оплата | PLATFORM_COMMISSION | | 600 ₽ |
| T1 Оплата | SERVICE_FEE | | 150 ₽ |
| T2 Частичный возврат | MASTER_ESCROW | 2 000 ₽ | |
| T2 Частичный возврат | PLATFORM_COMMISSION | 240 ₽ | |
| T2 Частичный возврат | BUYER_PAID | | 2 240 ₽ |
| T3 Завершение | MASTER_ESCROW | 2 700 ₽ | |
| T3 Завершение | MASTER_BALANCE | | 2 700 ₽ |

Баланс: кондитер 2 700 ₽; платформа комиссия 360 ₽ + сбор 150 ₽ (удержан);
покупатель нетто 3 210 ₽ = 2 700 + 360 + 150 ✓ (тест: зелёный).

### Пример 4. Сертификат + промокод + баллы (стек)

Вход: items 5 000 ₽; промокод 10% (500 ₽); баллы 450 ₽; сертификат 1 000 ₽;
доставка 300 ₽.
Расчёт: стек (§7.1): промо 500 → payable 4 500; баллы 450 (лимит 30% = 1 350 ✓);
сертификат 1 000; кэш товара 3 050. Комиссия от базы 4 500 → **540 ₽**; сбор 135 ₽.
Кэш покупателя **3 485 ₽** (3 050 + 135 + 300). Проводка T1 также гасит обязательства,
сформированные при продаже сертификата и начислении баллов (вне примера).

| Транзакция | Счёт | Debit | Credit |
|---|---|---|---|
| T1 Оплата | BUYER_PAID | 3 485 ₽ | |
| T1 Оплата | LOYALTY_LIABILITY | 450 ₽ | |
| T1 Оплата | GIFT_CERT_LIABILITY | 1 000 ₽ | |
| T1 Оплата | MASTER_ESCROW | | 4 260 ₽ |
| T1 Оплата | PLATFORM_COMMISSION | | 540 ₽ |
| T1 Оплата | SERVICE_FEE | | 135 ₽ |
| T2 Компенсация промо | PLATFORM_COMMISSION | 250 ₽ | |
| T2 Компенсация промо | MASTER_ESCROW | | 250 ₽ |
| T3 Завершение | MASTER_ESCROW | 4 510 ₽ | |
| T3 Завершение | MASTER_BALANCE | | 4 510 ₽ |

Баланс: дебет 3 485 + 450 + 1 000 = кредит 4 260 + 540 + 135 = 4 935 ✓;
кондитер 4 510 ₽; платформа 290 + 135 ✓ (тест: зелёный).

### Пример 5. Полный возврат после передачи (вина кондитера, решение ADMIN)

Вход: как в примере 3. Матрица: HANDED_OVER × CONFECTIONER_FAULT → полный возврат,
сбор возвращается.
Расчёт: покупателю **5 450 ₽** (товар + сбор + доставка); эскроу 4 700 ₽ +
комиссия 600 ₽ + сбор 150 ₽.

| Транзакция | Счёт | Debit | Credit |
|---|---|---|---|
| T1 Оплата | BUYER_PAID | 5 450 ₽ | |
| T1 Оплата | MASTER_ESCROW | | 4 700 ₽ |
| T1 Оплата | PLATFORM_COMMISSION | | 600 ₽ |
| T1 Оплата | SERVICE_FEE | | 150 ₽ |
| T2 Полный возврат | MASTER_ESCROW | 4 700 ₽ | |
| T2 Полный возврат | PLATFORM_COMMISSION | 600 ₽ | |
| T2 Полный возврат | SERVICE_FEE | 150 ₽ | |
| T2 Полный возврат | BUYER_PAID | | 5 450 ₽ |

Баланс: все счета обнулены ✓ (тест: зелёный).

### Пример 6. Покупка платного рецепта 599 ₽ (бонусный кейс)

Расчёт: комиссия 20% = **119,80 ₽** (≥ floor 20 ₽); автору **479,20 ₽**; холд 72 ч.

| Транзакция | Счёт | Debit | Credit |
|---|---|---|---|
| T1 Покупка | BUYER_PAID | 599,00 ₽ | |
| T1 Покупка | AUTHOR_ESCROW | | 479,20 ₽ |
| T1 Покупка | PLATFORM_COMMISSION | | 119,80 ₽ |
| T2 Разблокировка (72ч) | AUTHOR_ESCROW | 479,20 ₽ | |
| T2 Разблокировка (72ч) | MASTER_BALANCE | | 479,20 ₽ |

Баланс: платформа 119,80 ₽; автор 479,20 ₽ ✓ (тест: зелёный).

### Служебные примеры (эскроу/выплата/реклама)

- Эскроу-таймлайн: оплата 01.06 10:00, передача 04.06 10:00 → автоподтверждение
  06.06 10:00 (48 ч), окно претензии 05.06 10:00 (24 ч) [тест: зелёный].
- Выплата: баланс 1 500 ₽, из них 470 ₽ вышли из холда → доступно 1 030 ₽,
  разрешено; после выхода холда — 1 500 ₽ [тест: зелёный].
- Реклама: CPM 15 400 показов = 16 блоков × 50 ₽ = **800 ₽** [тест: зелёный].

---

## 10. Идемпотентность платежей

**Контракт `Idempotency-Key`** [факт]:

- Модель опирается на `FinancialTransaction.idempotencyKey @unique` и
  `Payout.idempotencyKey @unique`; `recordLedger()` при повторном ключе возвращает
  `{ created: false }` — дубль невозможен на уровне БД.
- Клиент/интеграция передаёт `Idempotency-Key` в заголовке; сервер формирует ключи:
  оплата — `paymentId` (уже идемпотентен, `Order.paymentId`);
  завершение — `order:{id}:completion`; возврат — `order:{id}:refund:{seq}`;
  выплата — `Payout.idempotencyKey`; промо-компенсация — `order:{id}:promo:{seq}`.
- Ключ + результат сохраняются в транзакции: повтор запроса возвращает существующий
  результат, а не повторяет движение денег.
- Gap F4: упомянутый владельцем `checkout-idempotency.ts` в репозитории отсутствует;
  механизм реализован в `src/lib/ledger.ts` (recordLedger) — см. Gaps.

---

## 11. Gaps: расхождения документ ↔ код

| ID | Расхождение | Предложение |
|---|---|---|
| F1 | `money.ts.calcServiceFee` считает сбор от `itemsTotal`; модель считает от `payable` (после скидки) | **ПРИМЕНЕНО (v2.1):** `/api/orders` использует `calcCommission()` из `finance/`; добавлен маппинг `categoryKeyFromSlug()` в `finance/config.ts`; тариф кондитера — поле `ConfectionerProfile.tariff` (BASIC/ADVANCED/TOP); `money.ts` — legacy-алиасы |
| F2 | ~~SQLite не поддерживает enum~~ → **обновлено по ТЗ v2.0:** целевая БД — PostgreSQL 15.6 (Supabase self-hosted), enum и RLS доступны; доступ через supabase-js + PostgREST, Prisma удаляется | `Tariff`, `Segment`, `MoneyTxType`, `TaxMode` → Postgres enums в `0001_init.sql`; таблицы ledger (`FinancialTransaction`/`FinancialLedgerEntry`) → SQL-таблицы той же семантики. До конвертации — String-константы в `finance/config.ts` (сделано). Гибридная миграция истории — postgres_fdw (ТЗ §8.5). Детали: `tz-v2.0-reconciliation.md` |
| F2a | **TZ-3 (новое):** ТЗ v2.0 не описывает эскроу/споры/холды — только `orders/payments` + admin payouts | Эскроу реализуется поверх ТЗ-таблиц: счёта `MASTER_ESCROW/AUTHOR_ESCROW` и проводки пакета — таблицы ledger в `0001_init.sql`. Вопрос владельцу: в scope ли 14-дневной реконструкции (tz-v2.0-reconciliation.md §5.3) |
| F3 | Модели `PromoCode`, `GiftCertificate`, `Referral`, `LoyaltyTransaction` отсутствуют в схеме | **ПРИМЕНЕНО (v2.1):** `PromoCode`, `GiftCertificate`, `Referral` добавлены в `prisma/schema.prisma` (+ `Order.segment`, `Order.promoDiscountKopecks`, `Order.promoPlatformShareKopecks`, `ConfectionerProfile.tariff`) и применены `db push`; `LoyaltyTransaction` — следующая волна (R2-баллы) |
| F4 | `checkout-idempotency.ts` отсутствует | контракт реализован в `ledger.ts`; при необходимости — тонкая обёртка checkout-роута |
| F5 | `Order.commissionKopecks` фиксируется при оплате; пересчёт при частичном возврате меняет комиссию | компенсирующая проводка (реализовано в `calcRefundAmounts`) — изменений схемы не требуется |
| F6 | Сервисный сбор при частичном возврате удерживается — правило не зафиксировано в коде заказа | поле/комментарий в политике; фиксировать в `Order.comment` события OrderEvent |
| F7 | Аудит владельца (v2.0) использует тарифы `START/BASIC/PREMIUM/BUSINESS` (4 тарифа); модель — `BASIC/ADVANCED/TOP` (3) | **вопрос F-1a владельцу**: какая сетка финальная; расчётная сетка модели не меняется до решения. Детали — `roles-profiles-dashboards.md` §5 (RD-2) |
| F8 | Аудит владельца фиксирует справочники `TrustLevel` (NEW/VERIFIED/MASTER/EXPERT) и `LoyaltyLevel` (BRONZE/SILVER/GOLD/PLATINUM), отсутствующие в модели | зафиксированы в `roles-profiles-dashboards.md` §3; Prisma-диффы — после PostgreSQL 17; влияние TrustLevel на холды — вопрос владельцу |

### Prisma-диффы (ПРИМЕНЕНЫ v2.1 через `prisma db push`; миграции не выполнялись — прямая синхронизация схемы)

```diff
 model Order {
   // ... существующие поля без изменений ...
+  segment        String   @default("B2C") // B2C | B2B [цель]
+  promoDiscountKopecks Int @default(0)
+  promoPlatformShareKopecks Int @default(0) // компенсация платформы [цель]
 }
```

```diff
+ model PromoCode {
+   id             String   @id @default(cuid())
+   code           String   @unique
+   discountType   String   // PERCENT | FIXED
+   discountValue  Int      // проценты (1..100) или копейки
+   maxUses        Int      @default(0) // 0 = без лимита
+   usedCount      Int      @default(0)
+   startsAt       DateTime?
+   expiresAt      DateTime?
+   platformShare  Float    @default(0.5)
+   isActive       Boolean  @default(true)
+   createdAt      DateTime @default(now())
+ }
+
+ model GiftCertificate {
+   id             String   @id @default(cuid())
+   code           String   @unique
+   nominalKopecks Int
+   balanceKopecks Int
+   purchasedById  String?
+   activatedAt    DateTime?
+   expiresAt      DateTime?
+   createdAt      DateTime @default(now())
+ }
+
+ model Referral {
+   id           String   @id @default(cuid())
+   referrerId   String
+   refereeId    String   @unique
+   bonusKopecks Int      @default(0)
+   status       String   @default("PENDING") // PENDING | PAID | CANCELLED
+   createdAt    DateTime @default(now())
+ }
```

Валидация diff-ов: `bunx prisma validate` на временной копии схемы —
см. `docs/domain/owner-summary.md`, раздел «Верификация».

---

## 12. Открытые вопросы владельцу

1. **Тарифная сетка:** подтвердить ставки 12/10/8%, абонплату 990/2 990 ₽,
   множители категорий и 50% сплит промо. Какой тариф доступен при онбординге?
   **1a (новое, из аудита v2.0):** переход на 4 тарифа `START/BASIC/PREMIUM/BUSINESS`?
   Нужны ставки START и BUSINESS — до решения расчётная сетка (3 тарифа) не меняется.
2. **Комиссия рецептов:** 20% с floor 20 ₽ — финальная ставка? Отдельный тариф
   для RECIPE_DEVELOPER?
3. **Холд-периоды:** 24 ч после завершения заказа и 72 ч для рецептов — достаточно
   ли при текущем окне претензии 24 ч? Автоподтверждение 48 ч?
4. **Минимальная выплата 1 000 ₽** и окна пн/чт 10:00 UTC — утвердить.
5. **Промо-сплит 50/50** и лимит баллов 30% — утвердить; сроки сгорания
   (12 мес) — утвердить.
6. **Реферальные суммы** (300/300 ₽) и источник выплаты из комиссии.
7. **Прайс рекламы** (1 500 ₽/день; 2 500/8 000 ₽ в неделю; CPM 50 ₽) — утвердить.
8. **B2B floor 300 ₽** и скидка 2 п.п. — утвердить; нужны ли индивидуальные
   договорные комиссии для крупных WHOLESALER?
9. **Агентская схема документов** для НПД/ИП/ООО — проверить юристом (§5).
10. **PostgreSQL 17** — дата миграции (блокер enum-ов и RLS).

---

## 13. Реестр линий монетизации (R1–R12) [v2.0]

Полный реестр направлений монетизации. **Ни одно перспективное направление
не удалено** — каждое либо реализовано, либо имеет план внедрения.

№ | Линия | Формула выручки | Канон в коде | Статус
--|---|---|---|---
R1 | Комиссия заказов | `payable × effectiveCommissionRate` | `finance/commission.ts` | **реализована** (ядро)
R2 | Абонентские тарифы | `Σ monthly(tariff)` по активным | `TARIFF_MONTHLY_FEE_KOPECKS` | константы есть; рекуррентный биллинг — цель
R3 | Маркетплейс рецептов | `price × 20%` (floor 20 ₽) | `calcRecipeCommission` | **реализована** (автору — остаток, эскроу 72 ч)
R4 | Уроки/мастер-классы | `lesson.price × X%` (предлагаем 10%) | — | вопрос владельцу (§12, п. 6)
R5 | Платное продвижение | прайс `ADS_PLACEMENTS` + CPM | `finance/ads.ts` | **реализована** (прайс §8); биллинг кампаний — цель
R6 | Подписка «торт каждый месяц» | `price_per_delivery × скидка` | модель БД — цель | цель (Gap F3)
R7 | B2B/опт | ставка −2 п.п., floor 300 ₽, сбор 1% | `calcCommission(segment)` | **реализована** (расчётная часть)
R8 | Доставка (маржа) | `delivery_cost − выплата курьеру` | — | ставка курьера — вопрос владельцу
R9 | Подарочные сертификаты | float + breakage 20% | `GIFT_CERT_LIABILITY`, промо-стек | частично (модель БД — цель, Gap F3)
R10 | Франшиза | паушальный + роялти от GMV региона | — | цель (§12, п. 6)
R11 | Реклама брендов (ингредиенты, техника) | фикс/CPM — та же сетка §8 | `ADS_PLACEMENTS` | сетка есть; рекламодатели — цель
R12 | API/B2B-доступ | включён в TOP | — | цель (вместе с R10)

Целевой микс выручки (24 мес, базовый сценарий, `financial-plan.md` §5):
R1 ≈ 63%, сервисный сбор ≈ 19%, R2 ≈ 8%, R8 ≈ 6%, R5/R11 ≈ 4%.
Правило: **R1 — ядро; сервисный сбор — вторая по объёму линия; R2/R5 —
маржинальные ускорители; R8 — сервисная слабоминусовая/нулевая маржа до M12.**

---

## 14. Юнит-экономика и бизнес-план (сводка) [v2.0]

Исполняемая модель: `src/lib/finance/plan.ts` (чистые функции, тесты
`plan.test.ts`). Числовой план: `docs/domain/financial-plan.md`.

| Показатель | Значение | Функция |
|---|---|---|
| Смешанная ставка комиссии | **9.97%** товарной базы | `blendedCommissionRate()` |
| Net revenue с заказа (AOV 3 000) | **377.43 ₽** | `orderUnitEconomics()` |
| Вклад заказа (contribution) | **288.78 ₽** | `orderUnitEconomics()` |
| LTV покупателя | **1 212.88 ₽** | `buyerUnitEconomics()` |
| LTV/CAC | **3.47** (порог ≥ 3 — выполнен) | `buyerUnitEconomics()` |
| Payback CAC | **1.2 заказа** (порог ≤ 2 — выполнен) | `buyerUnitEconomics()` |
| Операционный breakeven | **5 145 заказов/мес ≈ GMV 15.4 млн ₽** | `breakeven()` |
| Breakeven по P&L | **Q5 (M13–15)** | `pnl24()` |
| Накопленный плюс | **Q7 (M19–21)** | `pnl24()` |
| Пик кассового разрыва | **≈ 3.50 млн ₽** → фондировать 4.5–5.0 млн ₽ | `pnl24().peakCashGapKopecks` |
| EBITDA M24 (база) | **+1 724 тыс ₽/мес** | `pnl24()` / `scenarioM24('base')` |

Инвариант: изменение любого допущения `PLAN` / `QUARTERLY_RAMP` в `plan.ts`
требует пересчёта таблиц `financial-plan.md` §5–§8 и обновления тестов —
документ и код не могут разойтись.

---

## 15. Метрики раннего предупреждения [v2.0]

Полная таблица: `financial-plan.md` §10. Критичные пороги:

| Метрика | Порог тревоги | Действие |
|---|---|---|
| LTV/CAC | < 3.0 | заморозка масштабирования спроса |
| Refund rate | > 5% | разбор причин, режим повышенного контроля |
| Доля бесплатного BASIC | > 60% активных | переупаковка ценности ADVANCED |
| Расхождение ledger ↔ банк | > 0.5% | P0-инцидент reconciliation |
| GMV на кондитера (медиана) | < 4 заказа/мес | реактивация / churn предложения |

---

## 16. Журнал изменений

- **v1.0** — исходная модель: принципы, план счетов, комиссия, эскроу, выплаты,
  возвраты, промо, реклама, примеры, идемпотентность, gaps (F1–F8).
- **v2.0 (2026-12-01)** — интеграция внешнего финансового плана:
  - добавлены §13 (реестр R1–R12), §14 (юнит-экономика/бизнес-план), §15 (метрики);
  - создан `docs/domain/financial-plan.md` (v2.1) и модуль `src/lib/finance/plan.ts`
    (+24 теста, всего 63);
  - вопрос 1a закрыт: канон — сетка BASIC 12% / ADVANCED 10% / TOP 8%;
  - оптимизации против внешней версии: добавлена линия «сервисный сбор»
    (+969 тыс ₽/мес на M24), операционная переменная 85.5 ₽/заказ включена
    в P&L, ФОТ = фикс + переменная (канон A-18), пиковый кассовый разрыв
    пересчитан честно (3.50 млн ₽ вместо 1.23 млн ₽);
  - все перспективные направления (R1–R12) сохранены.
- **v2.1 (2026-12-01)** — применение оптимизаций в код (все R1–R12 сохранены):
  - **F1 применён:** `/api/orders` считает комиссию и сервисный сбор через
    `finance/commission.ts` — по тарифу кондитера (`ConfectionerProfile.tariff`,
    BASIC/ADVANCED/TOP) и категории товара (`categoryKeyFromSlug` в `config.ts`);
    `money.ts` — legacy-алиасы;
  - **F3 применён:** модели `PromoCode`, `GiftCertificate`, `Referral` добавлены
    в схему и применены (`db push`); заказ получил поля `segment`,
    `promoDiscountKopecks`, `promoPlatformShareKopecks` — groundwork для R2/R6/R9;
  - хранилище изображений: адаптер `src/lib/storage.ts` (local ⇄ Supabase Storage).
