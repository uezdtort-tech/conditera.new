# 14. Надёжность связки Order ↔ Personal Moments

Дата: 2026-12-07 · Статус: реализовано и проверено (pm-smoke 46/46, vitest 362/362,
payments-регресс 43/43, build ✓).

ВАЖНО: Personal Moments отсутствовал в репозитории (погиб с волной до GitHub).
Подсистема создана по контракту надёжности: каноническая связь, журнал событий
с дедупом, частичные возвраты, сверка и восстановление чекаута.

## Границы владения фактами (главное архитектурное решение)
- Момент, позиции, история событий — домен PM (lib/pm/moment-events.ts).
- Деньги, статусы платежей, эскроу, проводки — домен Payment
  (lib/payments/server.ts: applyRefundFinancials / claimPaymentForFullRefund /
  applyRefundFinancialsFull). Проводка частичного возврата — пропорциональное
  зеркало ORDER_PAYMENT (scaleLedgerLinesForPartialRefund, Σ линий = сумма,
  баланс debit=credit; доля мастера — masterPayoutShareKopecks).
- Связь заказа с моментом: канонический факт — PersonalMomentOrderLink
  (уникальная пара momentId+orderId); metadata.personal_moment в Order —
  ПРОЕКЦИЯ-снимок для восстановления (не источник истины).
- Факт возврата — PaymentRefund (уникальный providerRefundId); claim до
  денежных компенсаций (claimProviderRefund) — повторная доставка webhook
  и конкурентные вызовы не удваивают списания.

## Схема
PersonalMoment / PersonalMomentPosition (isActive снимает только полный
подтверждённый возврат) / PersonalMomentEvent (@@unique(momentId, type,
providerOperationId) — дедуп истории по ID операции провайдера) /
PersonalMomentOrderLink (ACTIVE|RELEASED) / PaymentRefund; Order.metadata
(проекция) + paymentStatus PARTIAL_REFUNDED.

## Сценарии надёжности
1. Частичный возврат (ADMIN, amountKopecks): событие order_partially_refunded
   с refundAmountKopecks + refundedTotalKopecks (накопление = Σ SUCCEEDED),
   дедуп по ID возврата; is_active позиций сохраняется; только полный
   подтверждённый возврат → order_fully_refunded + RELEASED + isActive=false.
2. Webhook: сохранена сверка с YooKassa (re-GET) и CAS; refund.succeeded
   обрабатывается с re-GET refund и тем же оркестром; PAYMENT_CONFIRMED пишется
   в той же транзакции, что зачисление, с дедупом по providerPaymentId —
   повторная доставка ×3 создаёт одно событие; конкурентные webhook безопасны
   (уникальные индексы + claim до компенсаций).
3. Сверка (POST /api/personal-moments/reconcile, ADMIN): находит заказы с
   проекцией, проверяет владельца (moment.userId === buyerId) и снимок,
   восстанавливает связь + order_created (дедуп), НЕ создаёт второй заказ;
   без позиций — восстановление из серверного снимка или флаг
   reconciliationRequired (без «притворства полной оформления»). Идемпотентна.
4. Потерянный ответ checkout: клиент сохраняет ключ операции в localStorage
   ДО результата (lib/pm/checkout-key.ts, checkout-view), восстановление
   после перезагрузки — баннер с продолжением оплаты; сервер
   GET /api/orders/checkout-state?key=|momentId= возвращает СУЩЕСТВУЮЩИЙ
   заказ + актуальную confirmationUrl; идемпотентность чекаута перенесена
   ДО чтения корзины (баг: повтор с тем же ключом падал «Корзина пуста»).

## Исправленные баги надёжности (найдены смоком)
- Ключ возврата включал накопленную сумму → retry после потери ответа
  создавал ВТОРОЙ возврат у провайдера. Теперь Idempotence-Key = id намерения
  (intentId, стабилен при retry).
- Повторная отправка чекаута с тем же ключом после очистки корзины падала
  400 «Корзина пуста» вместо возврата существующего заказа.
