// ============================================================================
// Маршрут А: оплата через Conditera (YooKassa).
// POST /api/payments — создать платёж для СВОЕГО заказа (покупатель).
//   live    → вызов YooKassa POST /v3/payments, возврат confirmation_url
//   sandbox → локальная попытка PENDING (только dev; NODE_ENV≠production)
//   disabled→ 503, без имитаций
// GET  /api/payments — последние попытки оплаты покупателя.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { YooKassaClient } from '@/lib/payments/yookassa'
import { paymentsMode, appBaseUrl, yookassaCredsOrThrow } from '@/lib/payments/config'
import { getPlatformSettings } from '@/lib/payments/server'
import { randomUUID } from 'crypto'

const createSchema = z.object({
  orderId: z.string().min(1),
  idempotencyKey: z.string().min(8).max(100),
})

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const { orderId, idempotencyKey } = createSchema.parse(await request.json())
    const mode = paymentsMode()
    if (mode === 'disabled') {
      throw new ApiError(503, 'Оплата через платформу сейчас недоступна. Выберите прямой перевод кондитеру.')
    }

    // идемпотентность: повторный запрос той же попытки возвращает её же
    const existing = await db.payment.findUnique({ where: { idempotencyKey } })
    if (existing) {
      if (existing.orderId !== orderId) throw new ApiError(409, 'IdempotencyKey уже использован другим платежом')
      return NextResponse.json({ payment: existing, idempotent: true, sandbox: mode === 'sandbox' })
    }

    const order = await db.order.findUnique({ where: { id: orderId } })
    if (!order || order.buyerId !== user.id) throw new ApiError(404, 'Заказ не найден')
    if (order.paymentMethod !== 'PLATFORM') {
      throw new ApiError(409, 'Заказ создан для другого способа оплаты')
    }
    if (order.status !== 'AWAITING_PAYMENT' || order.paymentStatus !== 'UNPAID') {
      throw new ApiError(409, 'Заказ уже оплачен или отменён')
    }
    // админ мог отключить маршрут после создания заказа: новые попытки запрещены
    const settings = await getPlatformSettings()
    if (!settings.platformPaymentsEnabled) {
      throw new ApiError(409, 'Оплата через платформу отключена администратором')
    }

    const created = await db.payment.create({
      data: {
        orderId: order.id,
        provider: 'YOOKASSA',
        idempotencyKey,
        amountKopecks: order.totalKopecks,
        status: 'PENDING',
        metadataJson: JSON.stringify({ orderId: order.id, number: order.number }),
      },
    })

    if (mode === 'sandbox') {
      // SANDBOX (dev-only): провайдера нет, попытка ждёт ручного подтверждения
      // на /api/payments/[id]/sandbox-confirm. Никогда не активен в production.
      const updated = await db.payment.update({
        where: { id: created.id },
        data: {
          providerPaymentId: `sandbox_${created.id}`,
          confirmationUrl: `/orders/${order.id}?sandboxPayment=${created.id}`,
          rawJson: JSON.stringify({ sandbox: true, note: 'PAYMENTS_MODE=sandbox — платёж не отправлялся в провайдера' }),
        },
      })
      return NextResponse.json({ payment: updated, sandbox: true })
    }

    // LIVE: реальный вызов YooKassa
    const client = new YooKassaClient(yookassaCredsOrThrow())
    const providerPayment = await client.createPayment({
      amountKopecks: order.totalKopecks,
      orderId: order.id,
      orderNumber: order.number,
      returnUrl: `${appBaseUrl()}/orders/${order.id}`,
      idempotencyKey: randomUUID(),
      description: `Заказ ${order.number}`,
    })

    const updated = await db.payment.update({
      where: { id: created.id },
      data: {
        providerPaymentId: providerPayment.id,
        status: providerPayment.status === 'succeeded' ? 'SUCCEEDED' : 'PENDING',
        confirmationUrl:
          providerPayment.confirmation && 'confirmation_url' in providerPayment.confirmation
            ? providerPayment.confirmation.confirmation_url
            : null,
        rawJson: JSON.stringify(providerPayment),
      },
    })

    // редкий случай: провайдер вернул succeeded сразу — применяем зачисление
    if (providerPayment.status === 'succeeded') {
      const { applyPlatformPaymentSuccess } = await import('@/lib/payments/server')
      await db.$transaction((tx) =>
        applyPlatformPaymentSuccess(tx, order, created.id, user.id, 'webhook')
      )
    }

    return NextResponse.json({ payment: updated, confirmationUrl: updated.confirmationUrl, sandbox: false })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректный запрос платежа' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function GET() {
  try {
    const user = await requireUser()
    const payments = await db.payment.findMany({
      where: { order: { buyerId: user.id } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true, orderId: true, amountKopecks: true, status: true,
        confirmationUrl: true, createdAt: true, processedAt: true,
        order: { select: { number: true, status: true, paymentMethod: true } },
      },
    })
    return NextResponse.json({ payments })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
