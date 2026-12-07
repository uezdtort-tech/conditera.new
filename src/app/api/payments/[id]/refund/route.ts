// ============================================================================
// Возврат платформенного платежа покупателю — только ADMIN.
// Поддерживает ПОЛНЫЙ и ЧАСТИЧНЫЙ возврат (amountKopecks, по умолчанию —
// весь остаток). Порядок:
//  1) верификация состояния платежа в YooKassa (live: re-GET) и refundable;
//  2) реальный возврат у провайдера (Idempotence-Key фиксирует попытку);
//  3) в одной транзакции: claim факта возврата (дедуп по providerRefundId —
//     домен PM), денежные компенсации (домен Payment: CAS, эскроу, проводка),
//     журнал Personal Moments (order_partially_refunded / order_fully_refunded
//     с суммой и накоплением; позиции освобождает ТОЛЬКО полный возврат).
// Если провайдер недоступен — 502 и НИКАКИХ локальных изменений.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { randomUUID } from 'crypto'
import { db } from '@/lib/db'
import { requireRole, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'
import { paymentsMode, yookassaCredsOrThrow } from '@/lib/payments/config'
import { YooKassaClient } from '@/lib/payments/yookassa'
import {
  platformRefundAppliesToOrder,
  type LedgerEntryLike,
} from '@/lib/payments/order-payment'
import {
  applyRefundFinancials,
} from '@/lib/payments/server'
import { claimProviderRefund, succeededRefundsTotal, recordRefundJournal } from '@/lib/pm/moment-events'

interface LedgerEntryRow {
  accountCode: string
  direction: 'debit' | 'credit'
  amountKopecks: number
}

const refundSchema = z.object({
  amountKopecks: z.number().int().min(1).optional(),
  reason: z.string().max(500).optional(),
  // идемпотентность возврата: клиент передаёт СТАБИЛЬНЫЙ id намерения
  // (генерируется до отправки и сохраняется до подтверждённого результата).
  // Повтор после потери ответа вернёт тот же refund провайдера и локальный
  // дедуп по providerRefundId не создаст второй компенсации.
  intentId: z.string().min(8).max(64).optional(),
})

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole('ADMIN')
    const { id } = await params
    const body = refundSchema.parse(await request.json().catch(() => ({})))

    const payment = await db.payment.findUnique({ where: { id }, include: { order: true } })
    if (!payment) throw new ApiError(404, 'Платёж не найден')
    const order = payment.order
    if (!platformRefundAppliesToOrder(order as never)) {
      throw new ApiError(409, 'Заказ нельзя вернуть автоматически (завершён/отменён/не платформенный) — используйте спор')
    }

    const prior = await succeededRefundsTotal(db, payment.id)
    const remaining = payment.amountKopecks - prior
    if (remaining <= 0) throw new ApiError(409, 'Возврат уже выполнен полностью')

    const amountKopecks = Math.min(body.amountKopecks ?? remaining, remaining)
    if (amountKopecks <= 0 || amountKopecks > remaining) {
      throw new ApiError(400, `Сумма возврата должна быть от 1 до ${remaining} копеек`)
    }

    const mode = paymentsMode()
    if (mode === 'disabled') throw new ApiError(503, 'Платёжный контур отключён')

    // ---- 1-2. реальный возврат у провайдера ДО локальных изменений ----
    // Idempotence-Key = id НАМЕРЕНИЯ (стабилен при retry): потерянный ответ
    // не приводит ко второму возврату — провайдер вернёт ту же операцию
    const intentId = body.intentId ?? randomUUID()
    let providerRefundId: string
    if (mode === 'live') {
      const client = new YooKassaClient(yookassaCredsOrThrow())
      const authoritative = await client.getPayment(payment.providerPaymentId as string)
      if (authoritative.status !== 'succeeded' || !authoritative.refundable) {
        throw new ApiError(409, 'Провайдер не разрешает возврат этого платежа')
      }
      const refund = await client.createRefund(authoritative, amountKopecks, `pay-refund:${intentId}`)
      providerRefundId = refund.id
    } else {
      // sandbox: детерминированный ID операции (для тестов дедупа)
      providerRefundId = `sbx-refund:${intentId}`
    }

    // исходная проводка ORDER_PAYMENT — база зеркала (полного и пропорционального)
    const originalTx = await db.financialTransaction.findFirst({
      where: { businessType: 'ORDER_PAYMENT', businessId: order.id },
      include: { entries: { select: { accountCode: true, direction: true, amountKopecks: true } } },
    })
    if (!originalTx || originalTx.entries.length === 0) {
      throw new ApiError(500, 'Исходная проводка ORDER_PAYMENT не найдена — возврат прерван')
    }
    const originalEntries = originalTx.entries as LedgerEntryRow[] as LedgerEntryLike[]

    // ---- 3. одна транзакция: claim → деньги → журнал PM ----
    const outcome = await db.$transaction(async (tx) => {
      // claim факта возврата: дедуп по providerRefundId; проигравший конкурент
      // (повторная delivery/повторный клик) получает duplicate — компенсации не идут
      const claim = await claimProviderRefund(tx, {
        paymentId: payment.id,
        providerRefundId,
        amountKopecks,
        reason: body.reason,
        actorId: admin.id,
      })
      if (!claim.created) return { duplicate: true as const }

      const financials = await applyRefundFinancials(tx, {
        paymentId: payment.id,
        order: order as never,
        amountKopecks,
        providerRefundId,
        priorSucceededKopecks: prior,
        originalPaymentEntries: originalEntries,
        actorId: admin.id,
      })

      const journal = await recordRefundJournal(tx, {
        orderId: order.id,
        paidKopecks: payment.amountKopecks,
        priorSucceededKopecks: prior,
        providerRefundId,
        refundAmountKopecks: amountKopecks,
        reason: body.reason,
      })
      return { duplicate: false as const, financials, journal }
    })

    if (outcome.duplicate) {
      return NextResponse.json({ ok: true, duplicate: true, providerRefundId })
    }

    const isFull = outcome.journal.state.isFull
    if (isFull) {
      await notify(
        order.buyerId,
        'Возврат выполнен',
        `Оплата заказа ${order.number} возвращена полностью (${(amountKopecks / 100).toFixed(2)} ₽).`,
        `/orders/${order.id}`
      )
      await notify(
        order.confectionerId,
        'Заказ отменён с возвратом',
        `Заказ ${order.number} отменён администратором, средства покупателю возвращены полностью.`,
        `/orders/${order.id}`
      )
    } else {
      await notify(
        order.buyerId,
        'Частичный возврат выполнен',
        `По заказу ${order.number} возвращено ${(amountKopecks / 100).toFixed(2)} ₽ (всего возвращено ${(outcome.journal.state.accumulatedKopecks / 100).toFixed(2)} ₽).`,
        `/orders/${order.id}`
      )
    }

    return NextResponse.json({
      ok: true,
      sandbox: mode === 'sandbox',
      refund: {
        providerRefundId,
        amountKopecks,
        accumulatedKopecks: outcome.journal.state.accumulatedKopecks,
        isFull,
      },
      personalMoment: {
        positionsReleased: outcome.journal.positionsReleased,
        linkReleased: outcome.journal.linkReleased,
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Сумма возврата должна быть положительным целым в копейках' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
