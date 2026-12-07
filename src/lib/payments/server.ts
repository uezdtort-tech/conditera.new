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
