# 11. Волна «Платежи» — два маршрута оплаты (YooKassa + прямые платежи)

Дата: 2026-12-07 · Статус: интегрировано и проверено (vitest 224/224, смок 43/43, build ✓)
Источники: пакет `/download/conditera-payments-wave` (либы/роуты/миграция/инструкции)
+ `scripts/e2e-payments-smoke.sh` (песочница).

Примечание: волна интегрирована после перезапуска песочницы поверх GitHub-main
(волна 9 уже в main: коммит d28593b). Фиксы адаптации пакета к живому репо — ниже.

## Маршрут Б — прямые платежи (деньги мимо платформы)
- Кондитер задаёт реквизиты/инструкцию и тумблеры приёма (Profile-вкладка кабинета).
- Чекаут показывает матрицу способов (пересечение глобальных настроек админа и кондитера).
- Заказ DIRECT_*: кондитер подтверждает получение («Подтвердить перевод/наличными»,
  cabinet orders-таб и order-view) — атомарно через updateMany UNPAID→PAID,
  защита от двойного подтверждения.
- КЛЮЧЕВЫЙ ИНВАРИАНТ: никаких эскроу/ledger/балансовых движений для прямых
  платежей; только DirectPaymentLog + paymentStatus. Проверено смоком:
  эскроу 0, проводок 0, записей журнала 1.

## Маршрут А — платформа (YooKassa)
- POST /api/payments (идемпотентность idempotencyKey), sandbox-режим
  (PAYMENTS_MODE=sandbox в dev без боевых ключей), webhook YooKassa,
  cancel + повторная попытка, refund, sandbox-confirm.
- Успех идемпотентен на трёх уровнях: Payment.status, заказ (atomic updateMany),
  idempotencyKey проводки ledger.
- Эскроу + проводка ORDER_PAYMENT только для маршрута А (проверено смоком:
  эскроу вырос ровно на masterPayout).

## Админ
- Вкладка «Платежи» в admin-dashboard: глобальные тумблеры способов
  (PlatformSettings) + журнал изменений (SettingAuditLog, actor).
- Отключённый админом способ кондитер включить не может (PUT игнорирует,
  UI показывает причины).

## Схема
- Новые модели: PlatformSettings (singleton id="default"), SettingAuditLog,
  Payment, DirectPaymentLog; Order: paymentMethod/paymentStatus/paidAt + relations;
  ConfectionerProfile: bankDetails/paymentInstruction/acceptPlatform/acceptDirectBank/
  acceptDirectCash; User: settingsAudits/directConfirmed/platformSettingsUpdates.
- Prisma-фиксы против пакета: добавлены обратные стороны связей (User↔SettingAuditLog/
  PlatformSettings/DirectPaymentLog — пакет описывал их без opposite-полей),
  relation-имена «SettingAuditActor»/«PlatformSettingsUpdater»/«DirectPaymentConfirmed».
- prisma/migrations/20251206000000_payments_direct_wave: SQL пакета + дополнение paidAt.

## Интеграция-фиксы пакета (живой репо)
- yookassa.ts: env-параметр ослаблен до Record<string, string | undefined>
  (weak-type check против NodeJS.ProcessEnv в этом тулчейне).
- server.ts: `Prisma` импортируется из @prisma/client (в lib/db его нет);
  actorId null→undefined для recordLedger.
- PATCH /api/orders/[id]: `pay` разрешён только для PLATFORM+UNPAID;
  новые действия confirm_direct_payment; финансовые блоки applyTransition
  (PAID/CANCELLED/COMPLETED) выполняют эскроу/ledger ТОЛЬКО для платформенных
  заказов (ordersDone инкремент для всех) — без этого прямой заказ на COMPLETED
  уводил бы эскроу в минус.
- GET /api/orders/[id]: include bankDetails/paymentInstruction (реквизиты покупателю).
- Новый лёгкий роут /api/checkout/payment-methods (по спеке пакета).

## UI
- checkout-view: блок «Способ оплаты» (радио с причинами), отправка paymentMethod,
  кнопка disabled, пока методы не загрузились.
- order-view: статус-бейдж платежа; кнопка «Оплатить через Conditerа» (sandbox
  redirect); карточка реквизитов для DIRECT_BANK; текст для DIRECT_CASH;
  кондитеру — «Подтвердить перевод/наличными».
- cabinet-view: кнопка подтверждения прямого платежа в списке заказов;
  секция «Платёжные настройки» в профиле (реквизиты/инструкция/тумблеры
  с причинами отключения админом).
- admin-dashboard: вкладка «Платежи» (SettingsTab по спеке пакета).

## Сид/инфра
- Фикс prisma/seed.ts: продукт «Сладкий стол "Праздник"» имел slug='sets' без
  категории 'sets' в списке → categoryId undefined → create падал; категория
  добавлена. Пакетный test-script расширен до `vitest run src/lib`.
- .env.example: секция PAYMENTS_MODE/YOOKASSA_*.

## Проверки
- vitest 224/224 (13 файлов: finance + пакет платежей 38 + волна 9).
- e2e-payments-smoke.sh: 43/43 (после фикса CID: смок брал masters[0] — им был
  другой кондитер без реквизитов; теперь анна по email напрямую).
- bun run build ✓ (standalone; шрифтовые сбои при параллельном dev-сервере —
  строить при остановленном dev).
- Seed: демо-данные (7 кондитеров, 45 начинок, buyer/admin/support/courier).

## Ограничения (честно)
- Боевые платежи YooKassa — только при реальных YOOKASSA_SHOP_ID/SECRET_KEY
  (сейчас sandbox-имитация; 'live' включается ключами автоматически).
- Разделение «Прямые платежи за месяц» на вкладке Финансы кабинета — план
  (требует правки stats-роута); инвариант маршрута Б уже защищён тестами.
