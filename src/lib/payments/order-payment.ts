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
  paymentStatus: 'UNPAID' | 'PAID' | 'PARTIAL_REFUNDED' | 'REFUNDED'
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

/** Заказ, к которому применим возврат платформенного платежа (полный или частичный) */
export function platformRefundAppliesToOrder(
  order: OrderPaymentLike & { completedAt?: Date | null }
): boolean {
  if (order.paymentMethod !== 'PLATFORM') return false
  if (order.paymentStatus !== 'PAID' && order.paymentStatus !== 'PARTIAL_REFUNDED') return false
  // возврат возможен до завершения заказа; после COMPLETED — только через спор
  return order.status !== 'COMPLETED' && order.status !== 'CANCELLED'
}

/**
 * Пропорциональное зеркальное отражение проводки для ЧАСТИЧНОГО возврата.
 * Каждая строка масштабируется по доле refund/total с распределением остатка
 * (копейки floor → остаток к крупнейшим строкам), Σ линий = refund ровно,
 * баланс debit=credit сохраняется.
 */
export function scaleLedgerLinesForPartialRefund(
  entries: LedgerEntryLike[],
  refundAmountKopecks: number,
  paidTotalKopecks: number
): LedgerLineLike[] {
  if (refundAmountKopecks <= 0) throw new Error('scale: сумма возврата должна быть положительной')
  if (paidTotalKopecks <= 0) throw new Error('scale: оплаченная сумма должна быть положительной')
  if (refundAmountKopecks > paidTotalKopecks) throw new Error('scale: возврат превышает оплаченную сумму')
  // масштабируем каждую строку пропорционально; после отражения направления
  // сумма дебетовых и сумма кредитовых линий должна быть равна возврату —
  // остаток от целочисленного деления распределяем ВНУТРИ каждого направления
  const scaled = entries.map((e) => {
    if (e.amountKopecks <= 0) throw new Error(`scale: некорректная сумма проводки ${e.accountCode}`)
    return {
      accountCode: e.accountCode,
      direction: (e.direction === 'debit' ? 'credit' : 'debit') as 'debit' | 'credit',
      amountKopecks: Math.floor((e.amountKopecks * refundAmountKopecks) / paidTotalKopecks),
      original: e.amountKopecks,
    }
  })
  for (const dir of ['debit', 'credit'] as const) {
    const rows = scaled.filter((l) => l.direction === dir)
    let remainder = refundAmountKopecks - rows.reduce((s, l) => s + l.amountKopecks, 0)
    if (remainder < 0) throw new Error('scale: сумма линий превышает возврат')
    rows.sort((a, b) => b.original - a.original)
    for (let i = 0; remainder > 0; i = (i + 1) % rows.length) {
      rows[i].amountKopecks += 1
      remainder -= 1
    }
  }
  const lines: LedgerLineLike[] = scaled.map((l) => ({
    accountCode: l.accountCode,
    direction: l.direction,
    amountKopecks: l.amountKopecks,
  }))
  let debits = 0
  let credits = 0
  for (const l of lines) {
    if (l.direction === 'debit') debits += l.amountKopecks
    else credits += l.amountKopecks
  }
  if (debits !== credits || debits !== refundAmountKopecks) {
    throw new Error(`scale: проводка не сбалансирована (${debits} ≠ ${credits}, ожидалось ${refundAmountKopecks})`)
  }
  return lines
}

/** Доля мастера в частичном возврате (эскроу списывается пропорционально). */
export function masterPayoutShareKopecks(
  masterPayoutKopecks: number,
  refundAmountKopecks: number,
  paidTotalKopecks: number
): number {
  if (paidTotalKopecks <= 0) return 0
  const share = Math.floor((masterPayoutKopecks * refundAmountKopecks) / paidTotalKopecks)
  return Math.max(0, Math.min(masterPayoutKopecks, share))
}
