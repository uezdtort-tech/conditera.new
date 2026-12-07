// ============================================================================
// Чистая логика статусов платежей и защиты от двойных зачислений.
// Жизненный цикл Payment (маршрут А): PENDING → SUCCEEDED | CANCELED | FAILED;
// SUCCEEDED → REFUNDED (возврат покупателю).
// Статус оплаты заказа (paymentStatus) отделён от статуса заказа (status):
// платформенную оплату подтверждает webhook, прямую — кондитер.
// ============================================================================

import { isDirectMethod, type PaymentMethod } from './methods'

export type PaymentLifecycle = 'PENDING' | 'SUCCEEDED' | 'CANCELED' | 'FAILED' | 'REFUNDED'

export type OrderStatusLike =
  | 'AWAITING_PAYMENT'
  | 'PAID'
  | 'ACCEPTED'
  | 'IN_PRODUCTION'
  | 'QUALITY_CHECK'
  | 'READY'
  | 'HANDOVER_PENDING'
  | 'HANDED_OVER'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED'

export interface OrderPaymentLike {
  status: OrderStatusLike
  paymentMethod: string
  paymentStatus: 'UNPAID' | 'PAID' | 'REFUNDED'
}

// ---------- матрица переходов платежа YooKassa ----------

const PAYMENT_TRANSITIONS: Record<PaymentLifecycle, PaymentLifecycle[]> = {
  PENDING: ['SUCCEEDED', 'CANCELED', 'FAILED'],
  SUCCEEDED: ['REFUNDED'],
  CANCELED: [],
  FAILED: [],
  REFUNDED: [],
}

export function canTransitionPayment(from: PaymentLifecycle, to: PaymentLifecycle): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to)
}

export function isFinalPaymentStatus(status: PaymentLifecycle): boolean {
  return PAYMENT_TRANSITIONS[status].length === 0
}

// ---------- применение платформенной оплаты к заказу ----------

/**
 * Успешный платёж YooKassa применим к заказу только когда:
 *  - заказ ещё ждёт оплату (status AWAITING_PAYMENT, paymentStatus UNPAID);
 *  - заказ создан именно под платформенный маршрут.
 * Повторное зачисление (paymentStatus уже PAID, заказ уже PAID) — запрещено.
 * Прямые платежи сюда не попадают никогда.
 */
export function platformPaidAppliesToOrder(order: OrderPaymentLike): boolean {
  return (
    order.paymentMethod === 'PLATFORM' &&
    order.status === 'AWAITING_PAYMENT' &&
    order.paymentStatus === 'UNPAID'
  )
}

/**
 * Отмена платежа провайдером не трогает финансовые статусы заказа:
 * покупатель может создать новую попытку оплаты.
 */
export function platformCanceledAppliesToPaymentOnly(
  order: OrderPaymentLike
): boolean {
  return order.paymentMethod === 'PLATFORM' && order.paymentStatus === 'UNPAID'
}

// ---------- прямые платежи (маршрут Б) ----------

/**
 * Подтверждение кондитером применимо, когда заказ ждёт оплату по прямому
 * маршруту. Защита от повторного подтверждения — paymentStatus UNPAID +
 * отсутствие записи в DirectPaymentLog (проверяется в транзакции роута).
 * Прямое подтверждение НИКОГДА не применяется к платформенным заказам.
 */
export function directConfirmAppliesToOrder(order: OrderPaymentLike): boolean {
  return (
    isDirectMethod(order.paymentMethod as PaymentMethod) &&
    order.status === 'AWAITING_PAYMENT' &&
    order.paymentStatus === 'UNPAID'
  )
}

// ---------- возврат: зеркалирование исходных проводок ----------

export interface LedgerEntryLike {
  accountCode: string
  direction: 'debit' | 'credit'
  amountKopecks: number
}

export interface LedgerLineLike {
  accountCode: string
  direction: 'debit' | 'credit'
  amountKopecks: number
}

/**
 * Возврат строится как ТОЧНОЕ зеркальное отражение исходной проводки
 * ORDER_PAYMENT, прочитанной из БД, — не по формуле. Это гарантирует
 * сходимость двойной записи независимо от состава исходной транзакции
 * (доставка, промо-компенсации и т.п.).
 */
export function mirrorLedgerLines(entries: LedgerEntryLike[]): LedgerLineLike[] {
  const lines: LedgerLineLike[] = []
  let debits = 0
  let credits = 0
  for (const e of entries) {
    if (e.amountKopecks <= 0) {
      throw new Error(`mirror: некорректная сумма проводки ${e.accountCode}`)
    }
    const line = {
      accountCode: e.accountCode,
      direction: (e.direction === 'debit' ? 'credit' : 'debit') as 'debit' | 'credit',
      amountKopecks: e.amountKopecks,
    }
    if (line.direction === 'debit') debits += line.amountKopecks
    else credits += line.amountKopecks
    lines.push(line)
  }
  if (debits !== credits) {
    throw new Error(`mirror: исходная транзакция не сбалансирована (${debits} ≠ ${credits})`)
  }
  return lines
}

/** Заказ, к которому применим полный возврат платформенного платежа */
export function platformRefundAppliesToOrder(
  order: OrderPaymentLike & { completedAt?: Date | null }
): boolean {
  if (order.paymentMethod !== 'PLATFORM') return false
  if (order.paymentStatus !== 'PAID') return false
  // возврат возможен до завершения заказа; после COMPLETED — только через спор
  return order.status !== 'COMPLETED' && order.status !== 'CANCELLED'
}
