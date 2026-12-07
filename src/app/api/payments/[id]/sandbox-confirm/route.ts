// ============================================================================
// SANDBOX-подтверждение попытки оплаты (только dev/тесты).
// Доступен исключительно при PAYMENTS_MODE=sandbox И NODE_ENV≠production —
// в production маршрут отвечает 404 и имитация оплаты невозможна.
// Прогоняет ТОТ ЖЕ код зачисления, что и боевой webhook.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { paymentsMode } from '@/lib/payments/config'
import { applyPlatformPaymentSuccess, applyPaymentCanceled } from '@/lib/payments/server'
import { notify } from '@/lib/notify'
import { canTransitionPayment } from '@/lib/payments/order-payment'

const bodySchema = z.object({
  outcome: z.enum(['succeeded', 'canceled']),
})

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // жёсткая защита: в production этот маршрут не существует
  if (paymentsMode() !== 'sandbox') {
    return NextResponse.json({ error: 'Not Found' }, { status: 404 })
  }
  try {
    const user = await requireUser()
    const { id } = await params
    const { outcome } = bodySchema.parse(await request.json())

    const payment = await db.payment.findUnique({
      where: { id },
      include: { order: { include: { items: true } } },
    })
    if (!payment || payment.order.buyerId !== user.id) throw new ApiError(404, 'Платёж не найден')
    if (payment.status !== 'PENDING') throw new ApiError(409, 'Платёж уже обработан')

    if (outcome === 'succeeded') {
      if (!canTransitionPayment('PENDING', 'SUCCEEDED')) throw new ApiError(409, 'Переход недоступен')
      const result = await db.$transaction((tx) =>
        applyPlatformPaymentSuccess(tx, payment.order as never, payment.id, user.id, 'sandbox')
      )
      if (!result.applied) throw new ApiError(409, result.reason ?? 'Зачисление не применено')
      await notify(
        payment.order.confectionerId,
        'Заказ оплачен покупателем',
        `Заказ ${payment.order.number} оплачен (sandbox-проверка). Средства в эскроу.`,
        `/orders/${payment.order.id}`
      )
      return NextResponse.json({ ok: true, sandbox: true, applied: true, orderStatus: 'PAID' })
    }

    const result = await db.$transaction((tx) => applyPaymentCanceled(tx, payment.id))
    return NextResponse.json({ ok: true, sandbox: true, applied: result.applied })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректный исход платежа' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
