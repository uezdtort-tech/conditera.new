import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'

// Восстановление после потери ответа checkout (волна надёжности PM):
// клиент сохраняет ключ операции ДО подтверждённого результата и после
// перезагрузки спрашивает этот роут. Сервер находит СУЩЕСТВУЮЩИЙ заказ
// по ключу операции (paymentId) или по активной позиции Personal Moments
// и возвращает его с актуальной ссылкой на оплату — НОВУЮ покупку не запускает.

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const key = request.nextUrl.searchParams.get('key')?.trim()
    const momentId = request.nextUrl.searchParams.get('momentId')?.trim()

    if (!key && !momentId) throw new ApiError(400, 'Укажите key операции или momentId')

    let order = null as null | { id: string }

    if (key) {
      order = await db.order.findFirst({
        where: { paymentId: key, buyerId: user.id },
        select: { id: true },
      })
    }

    if (!order && momentId) {
      // активная позиция момента: связь принадлежит владельцу события
      const moment = await db.personalMoment.findUnique({ where: { id: momentId } })
      if (!moment) throw new ApiError(404, 'Событие не найдено')
      if (moment.userId !== user.id) throw new ApiError(403, 'Это событие принадлежит другому пользователю')
      const link = await db.personalMomentOrderLink.findFirst({
        where: { momentId, status: 'ACTIVE', order: { buyerId: user.id } },
        orderBy: { createdAt: 'desc' },
        select: { orderId: true },
      })
      if (link) order = { id: link.orderId }
    }

    if (!order) throw new ApiError(404, 'Активный заказ по ключу операции не найден')

    const full = await db.order.findUnique({
      where: { id: order.id },
      select: {
        id: true,
        number: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        paymentId: true,
        totalKopecks: true,
        createdAt: true,
        items: { select: { titleSnapshot: true, qty: true, priceKopecks: true } },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true, confirmationUrl: true, providerPaymentId: true },
        },
        momentLinks: { select: { momentId: true, status: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    })
    if (!full) throw new ApiError(404, 'Заказ не найден')

    const payment = full.payments[0] ?? null
    return NextResponse.json({
      recovered: true,
      order: {
        id: full.id,
        number: full.number,
        status: full.status,
        paymentStatus: full.paymentStatus,
        paymentMethod: full.paymentMethod,
        totalKopecks: full.totalKopecks,
        items: full.items,
        createdAt: full.createdAt,
      },
      personalMoment: full.momentLinks[0] ?? null,
      // актуальная ссылка на оплату последней попытки (если есть)
      payment: payment
        ? { status: payment.status, confirmationUrl: payment.confirmationUrl, providerPaymentId: payment.providerPaymentId }
        : null,
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
