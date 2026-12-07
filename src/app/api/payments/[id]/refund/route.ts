// ============================================================================
// Возврат платформенного платежа покупателю — только ADMIN.
// Порядок: 1) верификация состояния платежа в YooKassa (re-GET) и refundable;
// 2) реальный возврат у провайдера (Idempotence-Key фиксирован за платёж);
// 3) локальные компенсации в той же транзакции: Payment SUCCEEDED→REFUNDED,
//    заказ paymentStatus REFUNDED + status CANCELLED, эскроу уменьшается,
//    проводка ORDER_REFUND — ТОЧНОЕ зеркальное отражение исходной ORDER_PAYMENT
//    (строятся из фактических проводок БД, не по формуле).
// Если провайдер недоступен — 502 и НИКАКИХ локальных изменений.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, handleApiError, ApiError } from '@/lib/auth'
import { recordLedger } from '@/lib/ledger'
import { notify } from '@/lib/notify'
import { paymentsMode, yookassaCredsOrThrow } from '@/lib/payments/config'
import { YooKassaClient } from '@/lib/payments/yookassa'
import { mirrorLedgerLines, platformRefundAppliesToOrder } from '@/lib/payments/order-payment'

interface LedgerEntryRow {
  accountCode: string
  direction: 'debit' | 'credit'
  amountKopecks: number
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params

    const payment = await db.payment.findUnique({
      where: { id },
      include: { order: true },
    })
    if (!payment) throw new ApiError(404, 'Платёж не найден')
    const order = payment.order
    if (payment.status !== 'SUCCEEDED') {
      throw new ApiError(409, 'Возврат возможен только для успешного платежа')
    }
    if (!platformRefundAppliesToOrder(order as never)) {
      throw new ApiError(409, 'Заказ нельзя вернуть автоматически (завершён/отменён/не платформенный) — используйте спор')
    }

    const mode = paymentsMode()
    if (mode === 'disabled') throw new ApiError(503, 'Платёжный контур отключён')

    // ---- 1-2. реальный возврат у провайдера ДО локальных изменений ----
    if (mode === 'live') {
      const client = new YooKassaClient(yookassaCredsOrThrow())
      const authoritative = await client.getPayment(payment.providerPaymentId as string)
      if (authoritative.status !== 'succeeded' || !authoritative.refundable) {
        throw new ApiError(409, 'Провайдер не разрешает возврат этого платежа')
      }
      await client.createFullRefund(authoritative, `pay-refund:${payment.id}`)
    }

    // ---- 3. локальные компенсации в одной транзакции ----
    const originalTx = await db.financialTransaction.findFirst({
      where: { businessType: 'ORDER_PAYMENT', businessId: order.id },
      include: { entries: { select: { accountCode: true, direction: true, amountKopecks: true } } },
    })
    if (!originalTx || originalTx.entries.length === 0) {
      throw new ApiError(500, 'Исходная проводка ORDER_PAYMENT не найдена — возврат прерван')
    }
    const refundLines = mirrorLedgerLines(originalTx.entries as LedgerEntryRow[])

    await db.$transaction(async (tx) => {
      // атомарный переход Payment SUCCEEDED → REFUNDED
      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: 'SUCCEEDED' },
        data: { status: 'REFUNDED', processedAt: new Date() },
      })
      if (claimed.count === 0) throw new ApiError(409, 'Возврат уже выполнен')

      // заказ: статус оплаты REFUNDED, жизненный цикл останавливается
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'REFUNDED', status: 'CANCELLED' },
      })

      // эскроу кондитера уменьшается на сумму к кондитеру
      await tx.confectionerProfile.update({
        where: { userId: order.confectionerId },
        data: { escrowKopecks: { decrement: order.masterPayoutKopecks } },
      })

      // проводка возврата: зеркальное отражение, идемпотентная
      await recordLedger(tx, {
        businessType: 'ORDER_REFUND',
        businessId: order.id,
        idempotencyKey: `order-refund:${order.id}`,
        actorId: admin.id,
        metadata: { paymentId: payment.id, mirroredFrom: originalTx.id, mode },
        lines: refundLines as never,
      })
    })

    await notify(
      order.buyerId,
      'Возврат выполнен',
      `Оплата заказа ${order.number} возвращена на ваш способ оплаты.`,
      `/orders/${order.id}`
    )
    await notify(
      order.confectionerId,
      'Заказ отменён с возвратом',
      `Заказ ${order.number} отменён администратором, средства покупателю возвращены.`,
      `/orders/${order.id}`
    )
    return NextResponse.json({ ok: true, sandbox: mode === 'sandbox' })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
