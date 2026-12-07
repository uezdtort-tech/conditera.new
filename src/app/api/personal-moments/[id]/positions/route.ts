import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'

// Позиции события праздника. Снимок товара фиксируется при добавлении;
// isActive снимает ТОЛЬКО подтверждённый полный возврат связанного заказа
// (см. lib/pm — запись позиций вручную не меняет активность).

const positionSchema = z.object({
  title: z.string().min(2).max(200),
  kind: z.enum(['CAKE', 'DESSERT', 'SERVICE', 'DECOR', 'OTHER']).default('DESSERT'),
  targetQty: z.number().int().min(1).max(100).default(1),
  priceKopecks: z.number().int().min(0).max(100_000_000).default(0),
  productId: z.string().optional(),
})

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const data = positionSchema.parse(await request.json())

    const moment = await db.personalMoment.findUnique({ where: { id } })
    if (!moment) throw new ApiError(404, 'Событие не найдено')
    if (moment.userId !== user.id) throw new ApiError(403, 'Это событие принадлежит другому пользователю')

    const position = await db.personalMomentPosition.create({
      data: {
        momentId: moment.id,
        title: data.title,
        kind: data.kind,
        targetQty: data.targetQty,
        priceKopecks: data.priceKopecks,
        productId: data.productId ?? null,
      },
    })
    return NextResponse.json({ position }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите название позиции (2–200 символов)' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
