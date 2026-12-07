# Реестр фактических обращений к БД (трассировка кода)

Сгенерирован scripts/gen-access-registry.mjs по src/app/api/**/route.ts.
Операции: R=чтение, C=создание, U=изменение, D=удаление; «tx:N» — число $transaction.
Реестр показывает, кто РЕАЛЬНО читает и пишет каждую модель, а не названия таблиц.

Всего маршрутов: 68. Модели, не встречающиеся ни в одном маршруте, обслуживаются
только через lib-модули (например FinancialLedgerEntry — через lib/finance) или сидом.

## /admin (5 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/admin/disputes | GET | dispute:R |  |
| /api/admin/ledger | GET | financialLedgerEntry:R, financialTransaction:R |  |
| /api/admin/overview | GET | confectionerProfile:R/R, dispute:R, order:R/R/R, payout:R, product:R, user:R |  |
| /api/admin/settings | GET,PATCH | platformSettings:C/U/U, settingAuditLog:R/C | 1 |
| /api/admin/users | GET,PATCH | confectionerProfile:C/U, notification:C, user:R/R/U | 1 |

## /api (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api | GET | — |  |

## /assistant (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/assistant/ask | POST | cakeRequest:R, message:C |  |

## /auth (9 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/auth/email/confirm | POST | emailActionToken:R/U, user:U | 1 |
| /api/auth/email/request-confirm | POST | emailActionToken:C, user:R |  |
| /api/auth/email/request-reset | POST | emailActionToken:C, user:R |  |
| /api/auth/email/reset | POST | emailActionToken:R/U, user:U | 1 |
| /api/auth/login | POST | user:R |  |
| /api/auth/logout | POST | — |  |
| /api/auth/me | GET | notification:R |  |
| /api/auth/register | POST | user:R/C |  |
| /api/auth/social | POST | user:R/C |  |

## /cart (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/cart | GET,POST,PATCH,DELETE | cartItem:R/R/U/C/D, product:R |  |

## /catalog (3 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/catalog | GET | product:R |  |
| /api/catalog/categories | GET | category:R |  |
| /api/catalog/products/[id] | GET | product:R |  |

## /checkout (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/checkout/payment-methods | GET | confectionerProfile:R |  |

## /confectioner (5 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/confectioner/payment-settings | GET,PUT | confectionerProfile:R/U |  |
| /api/confectioner/products | GET,POST,PATCH,DELETE | orderItem:R, product:R/C/R/U/D |  |
| /api/confectioner/profile | GET,PUT | confectionerProfile:R/C/U |  |
| /api/confectioner/stats | GET | confectionerProfile:R, order:R |  |
| /api/confectioner/upload | POST | — |  |

## /cron (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/cron/[job] | POST,GET | — |  |

## /dadata (3 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/dadata/address | GET | — |  |
| /api/dadata/bank | GET | — |  |
| /api/dadata/party | GET | — |  |

## /favorites (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/favorites | GET,POST | favorite:R/R/D/C, product:R |  |

## /fillings (2 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/fillings | GET | — |  |
| /api/fillings/[id] | GET | filling:R |  |

## /health (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/health | GET | — |  |

## /masters (2 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/masters | GET | user:R |  |
| /api/masters/[id] | GET | product:R, review:R, user:R |  |

## /messages (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/messages | GET,POST,PATCH | cakeRequest:R, message:R/C/U, order:R |  |

## /notifications (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/notifications | GET,PATCH | notification:R/R/U/R/U |  |

## /orders (9 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/orders | POST,GET | cakeRequest:U, cartItem:R/D, confectionerProfile:R, order:R/C/R, platformSettings:C/U, product:U, requestOffer:R/U, user:R | 1 |
| /api/orders/[id] | GET,PATCH | confectionerProfile:U, directPaymentLog:C, order:R/U/U, productionStage:R/C | 3 |
| /api/orders/[id]/dispute | GET,POST,PATCH | confectionerProfile:U, dispute:C/U, disputeEvent:C, order:R/U | 2 |
| /api/orders/[id]/executors | GET,POST | order:R/U, orderExecutor:R/C, resourceReservation:R, user:R |  |
| /api/orders/[id]/executors/[eid] | PATCH | order:R/U, orderExecutor:R/R/U, orderExecutorEvent:C, resourceReservation:U | 2 |
| /api/orders/[id]/media | GET,POST | order:R, orderMedia:R/C |  |
| /api/orders/[id]/review | POST | confectionerProfile:U, order:R, product:U, review:R/C/R | 1 |
| /api/orders/[id]/stages | POST | order:R/U, productionStage:R/U/R | 1 |
| /api/orders/checkout-state | GET | order:R/R, personalMoment:R, personalMomentOrderLink:R |  |

## /payments (4 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/payments | POST,GET | order:R, payment:R/C/U/R | 1 |
| /api/payments/[id]/refund | POST | financialTransaction:R, payment:R | 1 |
| /api/payments/[id]/sandbox-confirm | POST | payment:R | 2 |
| /api/payments/webhook | POST | financialTransaction:R, payment:R | 3 |

## /payouts (1 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/payouts | GET,POST,PATCH | confectionerProfile:R/U, payout:R/R/C/U | 2 |

## /personal-moments (3 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/personal-moments | GET,POST | personalMoment:R/C |  |
| /api/personal-moments/[id]/positions | POST | personalMoment:R, personalMomentPosition:C |  |
| /api/personal-moments/reconcile | POST | — |  |

## /purchases (2 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/purchases | GET,POST | purchaseOrder:R/C/R, purchaseRow:C, stockJournal:C, supplierItem:R/U, user:R | 1 |
| /api/purchases/[id] | PATCH | purchaseOrder:R/U, stockJournal:C, supplierItem:U | 2 |

## /requests (3 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/requests | POST,GET | cakeRequest:C/R, requestOffer:C, user:R | 1 |
| /api/requests/[id] | GET,PATCH | cakeRequest:R/U |  |
| /api/requests/[id]/offers | POST,PATCH | cakeRequest:R/U, requestOffer:R/U/C |  |

## /services (3 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/services | GET,POST | service:R/C |  |
| /api/services/bookings | POST,GET | service:R, serviceBooking:R/C |  |
| /api/services/bookings/[id] | PATCH | serviceBooking:R/U |  |

## /social-posts (3 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/social-posts | GET,POST | socialPost:R/C, user:R |  |
| /api/social-posts/[id]/publish | POST | socialPost:R/U |  |
| /api/social-posts/[id]/review | POST | socialPost:R/U |  |

## /telegram (2 маршрутов)

| Маршрут | Handlers | Модели:операции | tx |
| --- | --- | --- | --- |
| /api/telegram/link | POST,GET | telegramLinkCode:C/D |  |
| /api/telegram/webhook | POST | order:R, telegramLinkCode:R/U, user:R/U | 1 |

