import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError } from '@/lib/auth'

// Personal Moments (подготовка праздника). GET — свои события с позициями,
// историей и связями; POST — создание события. Владелец — пользователь.

const createSchema = z.object({
  title: z.string().min(2).max(200),
  eventAt: z.string().optional(),
})

export async function GET() {
  try {
    const user = await requireUser()
    const moments = await db.personalMoment.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        positions: { orderBy: { createdAt: 'asc' } },
        events: { orderBy: { createdAt: 'desc' }, take: 50 },
        orderLinks: {
          include: { order: { select: { id: true, number: true, status: true, paymentStatus: true, totalKopecks: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
      take: 100,
    })
    return NextResponse.json({ moments })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = createSchema.parse(await request.json())
    const moment = await db.personalMoment.create({
      data: {
        userId: user.id,
        title: data.title,
        eventAt: data.eventAt ? new Date(data.eventAt) : null,
      },
      include: { positions: true },
    })
    return NextResponse.json({ moment }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите название события (2–200 символов)' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
