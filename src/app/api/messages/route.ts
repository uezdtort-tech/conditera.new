import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'

// Проверка доступа: покупатель-автор заявки/заказа или кондитер-адресат
async function assertAccess(user: { id: string }, requestId?: string | null, orderId?: string | null) {
  if (requestId) {
    const req = await db.cakeRequest.findUnique({ where: { id: requestId }, include: { offers: { select: { confectionerId: true } } } })
    if (!req) throw new ApiError(404, 'Заявка не найдена')
    if (req.buyerId !== user.id && !req.offers.some((o) => o.confectionerId === user.id)) {
      throw new ApiError(403, 'Нет доступа к этой переписке')
    }
    return
  }
  if (orderId) {
    const order = await db.order.findUnique({ where: { id: orderId } })
    if (!order) throw new ApiError(404, 'Заказ не найден')
    if (order.buyerId !== user.id && order.confectionerId !== user.id) throw new ApiError(403, 'Нет доступа к этой переписке')
    return
  }
  throw new ApiError(400, 'Не указан контекст переписки')
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const requestId = searchParams.get('requestId')
    const orderId = searchParams.get('orderId')
    await assertAccess(user, requestId, orderId)

    const messages = await db.message.findMany({
      where: { OR: [requestId ? { requestId } : {}, orderId ? { orderId } : {}].filter((c) => Object.keys(c).length > 0) },
      orderBy: { createdAt: 'asc' },
      include: { sender: { select: { id: true, name: true, role: true } } },
      take: 200,
    })
    return NextResponse.json({ messages })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z
      .object({ requestId: z.string().optional(), orderId: z.string().optional(), text: z.string().min(1).max(3000) })
      .parse(await request.json())
    await assertAccess(user, data.requestId, data.orderId)

    const message = await db.message.create({
      data: {
        senderId: user.id,
        requestId: data.requestId,
        orderId: data.orderId,
        text: data.text,
      },
      include: { sender: { select: { id: true, name: true, role: true } } },
    })
    return NextResponse.json({ message })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Сообщение не может быть пустым' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
