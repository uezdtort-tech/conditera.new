import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'

// Отметка производственного этапа. Атомарно: повторная отметка не меняет состояние дважды.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const data = z.object({ stageId: z.string() }).parse(await request.json())

    const order = await db.order.findUnique({ where: { id } })
    if (!order) throw new ApiError(404, 'Заказ не найден')
    if (order.confectionerId !== user.id) throw new ApiError(403, 'Производственные этапы ведёт кондитер')
    if (!['ACCEPTED', 'IN_PRODUCTION', 'QUALITY_CHECK'].includes(order.status)) {
      throw new ApiError(409, 'Заказ не в производственном статусе')
    }

    const stage = await db.productionStage.findUnique({ where: { id: data.stageId } })
    if (!stage || stage.orderId !== id) throw new ApiError(404, 'Этап не найден')
    if (stage.status === 'DONE') return NextResponse.json({ stage, alreadyDone: true }) // идемпотентность

    const updated = await db.$transaction(async (tx) => {
      const s = await tx.productionStage.update({
        where: { id: stage.id },
        data: { status: 'DONE', doneAt: new Date() },
      })
      // все этапы кроме «Готово» выполнены → переводим заказ в проверку качества
      const remaining = await tx.productionStage.count({
        where: { orderId: id, status: 'PENDING', name: { not: 'Готово' } },
      })
      if (remaining === 0 && order.status === 'IN_PRODUCTION') {
        await tx.order.update({
          where: { id },
          data: {
            status: 'QUALITY_CHECK',
            events: { create: [{ status: 'QUALITY_CHECK', actorRole: 'MASTER', message: 'Все этапы выполнены, изделие на проверке качества' }] },
          },
        })
      }
      return s
    })

    return NextResponse.json({ stage: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректные данные' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
