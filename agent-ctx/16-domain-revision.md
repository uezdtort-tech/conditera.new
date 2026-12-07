# 16. Ревизия доменов: реестр обращений, реквизиты, адрес, PM-жизненный цикл

Дата: 2026-12-07 · main (фиксы) + db-canon-revision (§11–§14).

## Направление 1 — реестр фактических обращений
scripts/gen-access-registry.mjs → docs/domain/access-registry.md: 68 маршрутов,
модели:операции (R/C/U/D), счётчик $transaction. Не ER по названиям, а трассировка кода.
Именование legacy (seller_onboarding, delivery, identity) отображено на фактические
модули репозитория в §11 канонической модели.

## Направление 2 — реквизиты (фикс)
profiles.legal_info / confectioners.legalInfo / organization_verifications в этой БД
отсутствуют — единый владелец фактов: ConfectionerProfile (inn, legalForm,
innVerifiedAt, bankDetails, paymentInstruction, accept*).
ДЕФЕКТ: innVerifiedAt выставлялся по флагу innVerified ОТ КЛИЕНТА (любой мог
объявить себя проверенным). ФИКС: клиентский флаг удалён, сервер проверяет
контрольное число ИНН (isValidInn, тестовое покрытие есть) — битый ИНН → 400,
валидный + legalForm → innVerifiedAt = now. Живая проверка DaData party —
следующий шаг (роуты dadata/party|bank|address существуют, UI не подключён).

## Направление 3 — адресная модель (безопасный переход)
Трасса: ввод (checkout/заявка) → Order.address | CakeRequest.address (строки) →
доставка (deliveryType/date/slot, deliveryFee) → получение (handoverCode) →
админка (admin/overview читает заказы). Переход: Order.addressJson (additive,
nullable) — структурный снимок value/city/street/house/fias; серверная валидация
sanitizeStructuredAddress (lib/address + тесты); битая структура → только строка,
PICKUP не пишет addressJson; СТАРЫЕ ЗАКАЗЫ НЕ ТРОНУТЫ. Нормализация подсказок —
normalizeAddress (live|fallback) уже в lib/dadata. Смок: 3 кейса зелёные.

## Направление 4 — PM жизненный цикл (фикс)
Согласование (request/offer) → актуальная цена (снимки OrderItem/offer) →
доступность (OrderExecutor + ResourceReservation) → подтверждение
(attachMomentToOrder → ORDER_CREATED; webhook → PAYMENT_CONFIRMED) → платёж →
отмена/возврат → освобождение позиции.
ДЕФЕКТ: отмена до оплаты оставляла линк ACTIVE — позиция плана была занята
фантомным заказом навсегда. ФИКС: releaseMomentLinkOnCancel в транзакции отмены
(только paymentStatus UNPAID): линк ACTIVE→RELEASED, позиции isActive=true,
событие ORDER_CANCELLED (дедуп по momentId+type+orderId). После оплаты пути не
менялись: частичный возврат не освобождает, полный — RELEASED + LINK_RESTORED/
ORDER_FULLY_REFUNDED (recordRefundJournal). Смок: линк RELEASED, событие=1,
повторная отмена 409.
