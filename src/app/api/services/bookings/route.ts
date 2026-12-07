import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { validateSlot, bookingConflicts } from '@/lib/booking-slots'
import { notify } from '@/lib/notify'

// Бронирование слота услуги (волна 7). Пересечение активных слотов одной
// услуги запрещено (смежные «вплотную» — разрешены). Владелец услуги
// не бронирует собственную услугу. Отмена освобождает слот.

const bookingSchema = z.object({
  serviceId: z.string().min(1),
  startAt: z.string().min(1),
  endAt: z.string().min(1),
})

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = bookingSchema.parse(await request.json())

    const service = await db.service.findUnique({ where: { id: data.serviceId } })
    if (!service || !service.isActive) throw new ApiError(404, 'Услуга не найдена')

    if (service.ownerUserId === user.id) {
      throw new ApiError(400, 'Нельзя забронировать собственную услугу')
    }

    const startAt = new Date(data.startAt)
    const endAt = new Date(data.endAt)
    const slotError = validateSlot(startAt, endAt)
    if (slotError) throw new ApiError(400, slotError)

    const active = await db.serviceBooking.findMany({
      where: { serviceId: service.id, status: 'ACTIVE' },
      select: { startAt: true, endAt: true, status: true },
    })
    if (active.some((b) => bookingConflicts(startAt, endAt, b))) {
      throw new ApiError(409, 'Слот уже занят — выберите другое время')
    }

    const booking = await db.serviceBooking.create({
      data: { serviceId: service.id, userId: user.id, startAt, endAt },
    })

    // уведомляем владельца услуги о новой брони
    await notify(
      service.ownerUserId,
      'Новая бронь услуги',
      `${service.title}: ${startAt.toISOString().slice(0, 16).replace('T', ' ')} — ${endAt.toISOString().slice(11, 16)} (UTC).`,
      '/cabinet'
    )

    return NextResponse.json({ booking }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите услугу и время слота' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// брони пользователя (личный кабинет)
export async function GET() {
  try {
    const user = await requireUser()
    const bookings = await db.serviceBooking.findMany({
      where: { userId: user.id },
      orderBy: { startAt: 'desc' },
      include: { service: { select: { id: true, title: true, kind: true, city: true } } },
      take: 100,
    })
    return NextResponse.json({ bookings })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
