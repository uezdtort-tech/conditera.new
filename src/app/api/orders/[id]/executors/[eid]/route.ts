import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { computeExecutionState, nextExecutorStatus } from '@/lib/execution'
import { notify } from '@/lib/notify'

// Действия по обязательству исполнителя (волна 7):
//  - accept/start/done — ТОЛЬКО назначенный исполнитель (идемпотентно)
//  - cancel — покупатель или кондитер заказа (слот резерва освобождается)
// Отмена некритичного обязательства НЕ проваливает заказ.

const actionSchema = z.object({
  action: z.enum(['accept', 'start', 'done', 'cancel']),
  reason: z.string().max(500).optional(),
})

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; eid: string }> }) {
  try {
    const user = await requireUser()
    const { id, eid } = await params
    const { action } = actionSchema.parse(await request.json())

    const order = await db.order.findUnique({
      where: { id },
      select: { id: true, buyerId: true, confectionerId: true, number: true, executionState: true },
    })
    if (!order) throw new ApiError(404, 'Заказ не найден')

    const executor = await db.orderExecutor.findUnique({
      where: { id: eid },
      include: { reservation: true },
    })
    if (!executor || executor.orderId !== id) throw new ApiError(404, 'Обязательство не найдено')

    const isOrderParty = order.buyerId === user.id || order.confectionerId === user.id

    if (action === 'cancel') {
      if (!isOrderParty) throw new ApiError(403, 'Отменить обязательство может только участник заказа')
      if (executor.status === 'CANCELLED') {
        const agg0 = computeExecutionState(await db.orderExecutor.findMany({ where: { orderId: id }, select: { status: true } }))
        return NextResponse.json({ executor, aggregate: agg0 }) // идемпотентная отмена
      }
      const cancelled = await db.$transaction(async (tx) => {
        const updated = await tx.orderExecutor.update({
          where: { id: eid },
          data: { status: 'CANCELLED', cancelReason: null, updatedAt: new Date() },
        })
        // освобождаем резерв обязательства
        if (executor.reservation && executor.reservation.status === 'ACTIVE') {
          await tx.resourceReservation.update({ where: { id: executor.reservation.id }, data: { status: 'RELEASED' } })
        }
        await tx.orderExecutorEvent.create({
          data: { executorId: eid, action: 'CANCEL', actorId: user.id, message: 'Отменено участником заказа' },
        })
        return updated
      })
      const aggregate = computeExecutionState(await db.orderExecutor.findMany({ where: { orderId: id }, select: { status: true } }))
      await db.order.update({ where: { id }, data: { executionState: aggregate } })
      if (executor.executorUserId && executor.executorUserId !== user.id) {
        await notify(executor.executorUserId, 'Обязательство отменено', `Заказ ${order.number}: обязательство снято участником заказа.`, `/orders/${id}`)
      }
      return NextResponse.json({ executor: cancelled, aggregate })
    }

    // accept/start/done — только назначенный исполнитель
    // (исполнитель НЕ обязан быть участником заказа — например, агентство-поставщик услуг)
    if (executor.executorUserId !== user.id) {
      throw new ApiError(403, 'Действие по обязательству доступно только назначенному исполнителю')
    }

    const step = nextExecutorStatus(executor.status, action)
    if (!step.ok) throw new ApiError(409, step.reason ?? 'Недопустимый переход статуса')

    const updated = step.idempotent
      ? executor
      : await db.$transaction(async (tx) => {
          const u = await tx.orderExecutor.update({
            where: { id: eid },
            data: { status: step.status as string, updatedAt: new Date() },
          })
          await tx.orderExecutorEvent.create({
            data: { executorId: eid, action: action.toUpperCase(), actorId: user.id },
          })
          return u
        })

    const aggregate = computeExecutionState(await db.orderExecutor.findMany({ where: { orderId: id }, select: { status: true } }))
    if (aggregate !== order.executionState) {
      await db.order.update({ where: { id }, data: { executionState: aggregate } })
    }

    // уведомляем участника заказа о завершении обязательства
    if (action === 'done') {
      const recipient = user.id === order.buyerId ? order.confectionerId : order.buyerId
      await notify(recipient, 'Обязательство выполнено', `Заказ ${order.number}: исполнитель завершил ${executor.kind}.`, `/orders/${id}`)
    }

    return NextResponse.json({ executor: updated, aggregate })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Неизвестное действие' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
