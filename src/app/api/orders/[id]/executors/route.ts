import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { reservationConflicts } from '@/lib/booking-slots'
import { computeExecutionState } from '@/lib/execution'
import { notify } from '@/lib/notify'

// Обязательства исполнителей единого заказа (волна 7).
// Покупатель или кондитер заказа добавляет исполнителей (аниматор, декоратор...)
// и резервы ресурсов; конфликты резерва по ресурсу отклоняются.
// Добавление обязательств не зависит от статуса оплаты: агрегат — IN_PROGRESS.

const executorSchema = z.object({
  role: z.string().min(2).max(50), // ANIMATOR | PHOTO | DECOR | DELIVERY...
  kind: z.string().min(2).max(50), // ANIMATION | EQUIPMENT_RENTAL | HANDOVER...
  executorId: z.string().optional(), // назначенный исполнитель (User.id)
  dueAt: z.string().optional(),
  reservation: z
    .object({
      resourceKind: z.string().min(2).max(50),
      resourceRef: z.string().min(1).max(200),
      qty: z.number().int().min(1).max(1000).optional(),
      startAt: z.string().min(1),
      endAt: z.string().min(1),
    })
    .optional(),
})

async function assertOrderAccess(orderId: string, userId: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true, buyerId: true, confectionerId: true, number: true } })
  if (!order) throw new ApiError(404, 'Заказ не найден')
  if (order.buyerId !== userId && order.confectionerId !== userId) {
    throw new ApiError(403, 'Нет доступа к обязательствам этого заказа')
  }
  return order
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    await assertOrderAccess(id, user.id)
    const executors = await db.orderExecutor.findMany({
      where: { orderId: id },
      orderBy: { createdAt: 'asc' },
      include: {
        executor: { select: { id: true, name: true } },
        reservation: true,
      },
    })
    const order = await db.order.findUnique({ where: { id }, select: { executionState: true } })
    return NextResponse.json({ executors, aggregate: order?.executionState ?? null })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const order = await assertOrderAccess(id, user.id)
    const data = executorSchema.parse(await request.json())

    if (data.executorId) {
      const target = await db.user.findUnique({ where: { id: data.executorId }, select: { id: true } })
      if (!target) throw new ApiError(404, 'Назначенный исполнитель не найден')
    }

    // резерв ресурса: проверяем конфликты среди активных резервов того же ресурса
    let reservationData: {
      resourceKind: string
      resourceRef: string
      qty: number
      startAt: Date
      endAt: Date
    } | null = null
    if (data.reservation) {
      const startAt = new Date(data.reservation.startAt)
      const endAt = new Date(data.reservation.endAt)
      if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) {
        throw new ApiError(400, 'Некорректное окно резервирования')
      }
      const active = await db.resourceReservation.findMany({
        where: { resourceKind: data.reservation.resourceKind, resourceRef: data.reservation.resourceRef, status: 'ACTIVE' },
        select: { startAt: true, endAt: true, status: true },
      })
      if (active.some((r) => reservationConflicts(startAt, endAt, r))) {
        throw new ApiError(409, 'Ресурс уже занят в выбранном окне')
      }
      reservationData = {
        resourceKind: data.reservation.resourceKind,
        resourceRef: data.reservation.resourceRef,
        qty: data.reservation.qty ?? 1,
        startAt,
        endAt,
      }
    }

    const executor = await db.orderExecutor.create({
      data: {
        orderId: id,
        role: data.role,
        kind: data.kind,
        executorUserId: data.executorId ?? null,
        dueAt: data.dueAt ? new Date(data.dueAt) : null,
        status: 'PENDING',
        ...(reservationData ? { reservation: { create: reservationData } } : {}),
        events: { create: { action: 'CREATE', actorId: user.id, message: `Обязательство ${data.kind} добавлено` } },
      },
      include: { reservation: true },
    })

    // агрегат: появление активного обязательства — исполнение началось
    const executors = await db.orderExecutor.findMany({ where: { orderId: id }, select: { status: true } })
    const aggregate = computeExecutionState(executors)
    const updated = await db.order.update({ where: { id }, data: { executionState: aggregate } })

    if (data.executorId) {
      await notify(data.executorId, 'Новое обязательство по заказу', `Заказ ${order.number}: ${data.kind}. Примите обязательство в кабинете.`, `/orders/${id}`)
    }

    return NextResponse.json({ executor, aggregate }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите роль и тип обязательства' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
