import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'

// Отзыв привязан к подтверждённому заказу (COMPLETED) и оценивает конкретные критерии
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const data = z
      .object({
        taste: z.number().int().min(1).max(5),
        look: z.number().int().min(1).max(5),
        accuracy: z.number().int().min(1).max(5),
        communication: z.number().int().min(1).max(5),
        timing: z.number().int().min(1).max(5),
        deliveryScore: z.number().int().min(1).max(5),
        comment: z.string().min(5, 'Расскажите подробнее о заказе').max(2000),
      })
      .parse(await request.json())

    const order = await db.order.findUnique({ where: { id }, include: { items: true } })
    if (!order) throw new ApiError(404, 'Заказ не найден')
    if (order.buyerId !== user.id) throw new ApiError(403, 'Оставить отзыв может только покупатель')
    if (order.status !== 'COMPLETED') throw new ApiError(409, 'Отзыв можно оставить только после завершения заказа')
    const existing = await db.review.findUnique({ where: { orderId: id } })
    if (existing) throw new ApiError(409, 'Отзыв на этот заказ уже оставлен')

    const firstItem = order.items[0]

    const review = await db.$transaction(async (tx) => {
      const r = await tx.review.create({
        data: {
          orderId: id,
          productId: firstItem?.productId ?? null,
          confectionerId: order.confectionerId,
          buyerId: user.id,
          ...data,
        },
        include: { buyer: { select: { name: true } } },
      })
      // пересчёт агрегированных рейтингов (только подтверждённые заказы)
      const masterAgg = await tx.review.aggregate({
        where: { confectionerId: order.confectionerId },
        _avg: { taste: true, look: true, accuracy: true, communication: true, timing: true, deliveryScore: true },
        _count: true,
      })
      const a = masterAgg._avg
      const avg =
        (a.taste! + a.look! + a.accuracy! + a.communication! + a.timing! + a.deliveryScore!) / 6
      await tx.confectionerProfile.update({
        where: { userId: order.confectionerId },
        data: { ratingAvg: Number(avg.toFixed(2)), ratingCount: masterAgg._count },
      })
      if (firstItem?.productId) {
        const productAgg = await tx.review.aggregate({
          where: { productId: firstItem.productId },
          _avg: { look: true, taste: true },
          _count: true,
        })
        const pavg = (productAgg._avg.look! + productAgg._avg.taste!) / 2
        await tx.product.update({
          where: { id: firstItem.productId },
          data: { ratingAvg: Number(pavg.toFixed(2)), ratingCount: productAgg._count },
        })
      }
      return r
    })

    return NextResponse.json({ review })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? 'Некорректный отзыв' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
