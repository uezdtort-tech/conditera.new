// ============================================================================
// Серверные помощники платёжного контура (используются API-роутами).
// Ключевой инвариант: успешное зачисление платформенного платежа идемпотентно
// на ТРЁХ уровнях — переход статуса Payment (atomic updateMany), переход
// статуса заказа (atomic updateMany) и idempotencyKey проводки ledger.
// ============================================================================

import { Prisma } from '@prisma/client'
import { db as prisma } from '@/lib/db'
import { recordLedger, paymentLines } from '@/lib/ledger'
import { platformPaidAppliesToOrder } from './order-payment'

type Tx = Prisma.TransactionClient | typeof prisma

/** Гарантирует наличие singleton-строки настроек и возвращает её */
export async function getPlatformSettings(client: Tx = prisma) {
  return client.platformSettings.upsert({
    where: { id: 'default' },
    create: { id: 'default' },
    update: {},
  })
}

export interface OrderForPayment {
  id: string
  number: string
  buyerId: string
  confectionerId: string
  status: string
  paymentMethod: string
  paymentStatus: string
  totalKopecks: number
  masterPayoutKopecks: number
}

export type ApplyResult = { applied: true } | { applied: false; duplicate: boolean; reason?: string }

/**
 * Успешное зачисление платформенного платежа: эскроу кондитера + проводка
 * ORDER_PAYMENT + статус заказа PAID. Вызывается из webhook'а YooKassa и
 * из sandbox-подтверждения. Прямые маршруты сюда не попадают никогда.
 */
export async function applyPlatformPaymentSuccess(
  tx: Tx,
  order: OrderForPayment & { items?: unknown[] },
  paymentId: string,
  actorId: string | null,
  via: 'webhook' | 'sandbox'
): Promise<ApplyResult> {
  if (!platformPaidAppliesToOrder(order as never as Parameters<typeof platformPaidAppliesToOrder>[0])) {
    return { applied: false, duplicate: order.paymentStatus === 'PAID', reason: 'Заказ уже оплачен или не платформенный' }
  }

  // 1) атомарный переход статуса платежа PENDING → SUCCEEDED
  const paymentClaimed = await tx.payment.updateMany({
    where: { id: paymentId, status: 'PENDING' },
    data: { status: 'SUCCEEDED', processedAt: new Date(), updatedAt: new Date() },
  })
  if (paymentClaimed.count === 0) return { applied: false, duplicate: true, reason: 'Платёж уже обработан' }

  // 2) атомарный переход заказа AWAITING_PAYMENT/UNPAID → PAID/PAID
  const orderClaimed = await tx.order.updateMany({
    where: { id: order.id, status: 'AWAITING_PAYMENT', paymentStatus: 'UNPAID' },
    data: { status: 'PAID', paymentStatus: 'PAID', paidAt: new Date(), updatedAt: new Date() },
  })
  if (orderClaimed.count === 0) {
    // откат попытки платежа: деньги пришли за уже оплаченный заказ — фиксируем и НЕ зачисляем
    await tx.payment.updateMany({
      where: { id: paymentId, status: 'SUCCEEDED' },
      data: { status: 'FAILED', processedAt: new Date(), metadataJson: JSON.stringify({ race: 'order-already-paid' }) },
    })
    return { applied: false, duplicate: true, reason: 'Заказ уже оплачен другим способом' }
  }

  // 3) эскроу + проводка двойной записи (idempotencyKey совпадает с ручной оплатой)
  await tx.confectionerProfile.update({
    where: { userId: order.confectionerId },
    data: { escrowKopecks: { increment: order.masterPayoutKopecks } },
  })
  await recordLedger(tx as never, {
    businessType: 'ORDER_PAYMENT',
    businessId: order.id,
    idempotencyKey: `order-paid:${order.id}`,
    actorId: actorId ?? undefined,
    metadata: { orderNumber: order.number, via, paymentId },
    lines: paymentLines(order as never),
  })

  return { applied: true }
}

/** Отмена попытки платежа (провайдер canceled / sandbox) — без финансовых переходов заказа */
export async function applyPaymentCanceled(
  tx: Tx,
  paymentId: string
): Promise<ApplyResult> {
  const claimed = await tx.payment.updateMany({
    where: { id: paymentId, status: 'PENDING' },
    data: { status: 'CANCELED', processedAt: new Date(), updatedAt: new Date() },
  })
  return claimed.count > 0 ? { applied: true } : { applied: false, duplicate: true, reason: 'Платёж уже обработан' }
}

// ============================================================================
// Возвраты провайдера (полный и частичный): денежные компенсации — ДОМЕН
// PAYMENT. Факт возврата (claim по providerRefundId) и журнал Personal
// Moments — домен PM (lib/pm). Оркестрация вызовов — в роуте/webhook'е.
// ============================================================================

import {
  mirrorLedgerLines,
  scaleLedgerLinesForPartialRefund,
  masterPayoutShareKopecks,
  type LedgerEntryLike,
} from './order-payment'

export interface RefundFinancialsInput {
  paymentId: string
  order: OrderForPayment
  /** сумма КОНКРЕТНОГО возврата, копейки */
  amountKopecks: number
  providerRefundId: string
  /** Σ ранее подтверждённых возвратов платежа */
  priorSucceededKopecks: number
  /** исходная проводка ORDER_PAYMENT (для зеркала), из БД */
  originalPaymentEntries: LedgerEntryLike[]
  actorId?: string
}

export interface RefundFinancialsResult {
  isFull: boolean
  accumulatedKopecks: number
  escrowDecrementKopecks: number
}

/**
 * Денежные компенсации возврата в транзакции роута/webhook'а:
 *  - полный: Payment SUCCEEDED→REFUNDED (CAS), заказ REFUNDED+CANCELLED,
 *    эскроу −masterPayout, проводка = ТОЧНОЕ зеркало ORDER_PAYMENT;
 *  - частичный: заказ PAID→PARTIAL_REFUNDED (CAS), эскроу −доля мастера,
 *    проводка = пропорциональное зеркало (Σ линий = сумма возврата).
 * Сам факт возврата сюда НЕ входит: claim делает lib/pm (claimProviderRefund)
 * ДО вызова этой функции — иначе повторная delivery дала бы двойную компенсацию.
 */
export async function applyRefundFinancials(
  tx: Tx,
  input: RefundFinancialsInput
): Promise<RefundFinancialsResult> {
  const paidTotal = input.order.totalKopecks
  const accumulated = input.priorSucceededKopecks + input.amountKopecks
  const isFull = paidTotal > 0 && accumulated >= paidTotal

  if (isFull) {
    // CAS Payment SUCCEEDED → REFUNDED; проигравший конкурент — дубль
    const claimed = await claimPaymentForFullRefund(tx, input.paymentId)
    if (!claimed) throw new Error('refund: платёж уже в состоянии REFUNDED')
    const full = await applyRefundFinancialsFull(tx, {
      order: input.order,
      providerRefundId: input.providerRefundId,
      actorId: input.actorId,
      originalPaymentEntries: input.originalPaymentEntries,
    })
    return { isFull: true, accumulatedKopecks: full.accumulatedKopecks, escrowDecrementKopecks: full.escrowDecrementKopecks }
  }

  // частичный: CAS заказа PAID/PARTIAL_REFUNDED → PARTIAL_REFUNDED
  const orderClaimed = await tx.order.updateMany({
    where: { id: input.order.id, paymentStatus: { in: ['PAID', 'PARTIAL_REFUNDED'] } },
    data: { paymentStatus: 'PARTIAL_REFUNDED', updatedAt: new Date() },
  })
  if (orderClaimed.count === 0) {
    throw new Error('refund: заказ не в состоянии PAID/PARTIAL_REFUNDED')
  }

  const share = masterPayoutShareKopecks(input.order.masterPayoutKopecks, input.amountKopecks, paidTotal)
  if (share > 0) {
    await tx.confectionerProfile.update({
      where: { userId: input.order.confectionerId },
      data: { escrowKopecks: { decrement: share } },
    })
  }

  await recordLedger(tx as never, {
    businessType: 'ORDER_REFUND',
    businessId: input.order.id,
    idempotencyKey: `order-refund-partial:${input.order.id}:${input.providerRefundId}`,
    actorId: input.actorId,
    metadata: { providerRefundId: input.providerRefundId, amountKopecks: input.amountKopecks, mode: 'PARTIAL' },
    lines: scaleLedgerLinesForPartialRefund(input.originalPaymentEntries, input.amountKopecks, paidTotal) as never,
  })

  return { isFull: false, accumulatedKopecks: accumulated, escrowDecrementKopecks: share }
}

/** CAS-захват платежа для полного возврата: SUCCEEDED → REFUNDED. */
export async function claimPaymentForFullRefund(tx: Tx, paymentId: string): Promise<boolean> {
  const claimed = await tx.payment.updateMany({
    where: { id: paymentId, status: 'SUCCEEDED' },
    data: { status: 'REFUNDED', processedAt: new Date(), updatedAt: new Date() },
  })
  return claimed.count > 0
}

/** Финализация ПОЛНОГО возврата: заказ, эскроу, точное зеркало проводки. */
export async function applyRefundFinancialsFull(
  tx: Tx,
  input: {
    order: OrderForPayment
    providerRefundId: string
    actorId?: string
    originalPaymentEntries: LedgerEntryLike[]
  }
): Promise<RefundFinancialsResult> {
  const orderStopped = await tx.order.updateMany({
    where: { id: input.order.id, paymentStatus: { in: ['PAID', 'PARTIAL_REFUNDED'] } },
    data: { paymentStatus: 'REFUNDED', status: 'CANCELLED', updatedAt: new Date() },
  })
  if (orderStopped.count === 0) {
    throw new Error('refund: заказ не в состоянии PAID/PARTIAL_REFUNDED')
  }
  await tx.confectionerProfile.update({
    where: { userId: input.order.confectionerId },
    data: { escrowKopecks: { decrement: input.order.masterPayoutKopecks } },
  })
  await recordLedger(tx as never, {
    businessType: 'ORDER_REFUND',
    businessId: input.order.id,
    idempotencyKey: `order-refund:${input.order.id}`,
    actorId: input.actorId,
    metadata: { providerRefundId: input.providerRefundId, mode: 'FULL' },
    lines: mirrorLedgerLines(input.originalPaymentEntries) as never,
  })
  return {
    isFull: true,
    accumulatedKopecks: input.order.totalKopecks,
    escrowDecrementKopecks: input.order.masterPayoutKopecks,
  }
}
