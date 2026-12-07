# 12. Волна 7 — услуги/бронирования, исполнители единого заказа, закупки с резервами

Дата: 2026-12-07 · Статус: реализовано и проверено (смок 46/46, vitest 149/149, build ✓)
Спецификация восстановлена по уцелевшему e2e-wave7-smoke.sh (исходные коммиты волны
1c5f08c…876317c погибли при перезапуске песочницы и в GitHub отсутствовали).

## Услуги и бронирования (двойные слоты)
- Модели Service / ServiceBooking (ACTIVE | CANCELLED).
- GET /api/services — публичный каталог (kind: ANIMATOR_PROGRAM, VENUE, ...).
- POST /api/services — поставщики (SUPPLIER, VENUE_OWNER, ANIMATOR_AGENCY,
  CONFECTIONER, ADMIN) создают услуги.
- POST /api/services/bookings: пересечение активных слотов → 409 «Слот уже занят»,
  смежные «вплотную» разрешены (строгие неравенства), слот в прошлом → 400,
  владелец услуги не бронирует свою (400). PATCH .../[id] cancel — только автор брони,
  отменённый слот снова доступен. Уведомление владельцу услуги.
- SQLite: пересечения проверяются приложением (lib/booking-slots.ts, чистые функции
  + тесты); на PostgreSQL-проде — EXCLUSION-констрейнт в миграции (TODO миграции).

## Единый заказ: исполнители и независимые отмены
- Модели OrderExecutor (PENDING → ACCEPTED → IN_PROGRESS → DONE / CANCELLED),
  OrderExecutorEvent (аудит), ResourceReservation (ACTIVE | RELEASED, @unique executor).
- Order.executionState — агрегат: PLANNED | IN_PROGRESS | COMPLETED (lib/execution.ts,
  чистая функция + тесты). Появление обязательства → IN_PROGRESS (независимо от оплаты);
  отмена некритичного обязательства НЕ проваливает заказ; все завершены с DONE → COMPLETED.
- POST /api/orders/[id]/executors (покупатель или кондитер заказа): назначение
  исполнителя (User), dueAt, опциональный резерв ресурса {resourceKind, resourceRef,
  qty, окно}. Конфликт активного резерва того же ресурса → 409 «уже занят».
- PATCH .../executors/[eid]: accept/start/done — ТОЛЬКО назначенный исполнитель
  (агентство-поставщик услуг не обязано быть участником заказа), идемпотентно;
  cancel — покупатель или кондитер заказа, резерв освобождается (RELEASED).

## Закупки: резервы остатков
- Модели SupplierItem (stockQty/reservedQty), PurchaseOrder (RESERVED →
  SUPPLIER_CONFIRMED → DELIVERED | CANCELLED), PurchaseRow (снапшот цены),
  StockJournal (RESERVE | RELEASE | CONSUME; по одному суммарному RELEASE/CONSUME
  на действие).
- POST /api/purchases (кондитер; покупатель → 403): дубль товара в строках →
  «DUPLICATE_ROW», qty > stockQty − reservedQty → 409 «Недостаточно остатка»;
  резерв атомарно в транзакции.
- PATCH /api/purchases/[id]: cancel — только закупщик (освобождение резерва,
  1 запись RELEASE); supplier_confirm — ТОЛЬКО поставщик; confirm_delivery —
  ТОЛЬКО поставщик (списание склада, 1 запись CONSUME; повторная доставка →
  409 «BAD_STATUS»). RBAC ошибок поставщика за кондитера — 403.

## Сид
- Аккаунты: animators@conditera.ru / animators12345 (ANIMATOR_AGENCY),
  venue@conditera.ru / venue12345 (SUPPLIER).
- Услуги: «Анимационная программа» (ANIMATOR_PROGRAM), «Лофт» (VENUE);
  товары поставщика (сливки, мука) для закупок.
- Фикс сида: профиль кондитера теперь upsert (update тоже) — добавленные волной
  поля (bankDetails и др.) применяются к существующим демо-мастерам.

## Проверки
- e2e-wave7-smoke.sh: 46/46 (после фиксов смока: updatedAt в INSERT SupplierItem,
  очистка ResourceReservation svc-x между прогонами; и после RBAC-фикса исполнителя).
- vitest 149/149 (+lib/execution.test.ts: слоты, агрегат, переходы, RBAC).
- bun run build ✓.

## Известные ограничения
- EXCLUSION-констрейнт слотов — только на проде (PostgreSQL); в sandbox — приложение.
- Визуальный UI обязательств/закупок в кабинетах — план (API и инварианты готовы).
