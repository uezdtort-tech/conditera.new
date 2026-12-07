import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'

// Отмена брони услуги: доступна автору брони (слот освобождается).

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const booking = await db.serviceBooking.findUnique({ where: { id } })
    if (!booking) throw new ApiError(404, 'Бронь не найдена')
    if (booking.userId !== user.id) throw new ApiError(403, 'Отменить бронь может только её автор')

    if (booking.status === 'CANCELLED') {
      return NextResponse.json({ booking }) // идемпотентная отмена
    }

    const updated = await db.serviceBooking.update({
      where: { id },
      data: { status: 'CANCELLED' },
    })
    return NextResponse.json({ booking: updated })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
