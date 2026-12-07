import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'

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

// адресаты переписки, кроме автора (заявка: покупатель + предложившие кондитеры; заказ: стороны)
async function recipientsOf(user: { id: string }, requestId?: string | null, orderId?: string | null): Promise<string[]> {
  const recipients = new Set<string>()
  if (requestId) {
    const req = await db.cakeRequest.findUnique({
      where: { id: requestId },
      include: { offers: { select: { confectionerId: true } } },
    })
    if (req) {
      if (req.buyerId !== user.id) recipients.add(req.buyerId)
      for (const o of req.offers) if (o.confectionerId !== user.id) recipients.add(o.confectionerId)
    }
  }
  if (orderId) {
    const order = await db.order.findUnique({ where: { id: orderId }, select: { buyerId: true, confectionerId: true } })
    if (order) {
      if (order.buyerId !== user.id) recipients.add(order.buyerId)
      if (order.confectionerId && order.confectionerId !== user.id) recipients.add(order.confectionerId)
    }
  }
  return [...recipients]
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
      .object({
        requestId: z.string().optional(),
        orderId: z.string().optional(),
        text: z.string().min(1).max(3000),
        mediaUrl: z.string().max(500).optional(), // вложение-изображение (public/uploads)
      })
      .parse(await request.json())
    await assertAccess(user, data.requestId, data.orderId)

    const message = await db.message.create({
      data: {
        senderId: user.id,
        requestId: data.requestId,
        orderId: data.orderId,
        text: data.text,
        mediaUrl: data.mediaUrl ?? null,
      },
      include: { sender: { select: { id: true, name: true, role: true } } },
    })

    // уведомление адресатам (в приложении + Telegram, если аккаунт привязан)
    const snippet = data.text.length > 60 ? data.text.slice(0, 57).trimEnd() + '…' : data.text
    const chatLink = data.requestId ? `/cabinet?chat=request:${data.requestId}` : `/cabinet?chat=order:${data.orderId}`
    for (const rid of await recipientsOf(user, data.requestId, data.orderId)) {
      await notify(rid, 'Новое сообщение в чате', `${user.name}: «${snippet}»`, chatLink)
    }

    return NextResponse.json({ message })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Сообщение не может быть пустым' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// отметка «прочитано»: все чужие сообщения контекста получают readAt
export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z
      .object({ requestId: z.string().optional(), orderId: z.string().optional() })
      .parse(await request.json())
    await assertAccess(user, data.requestId, data.orderId)

    const where = {
      OR: [data.requestId ? { requestId: data.requestId } : {}, data.orderId ? { orderId: data.orderId } : {}].filter(
        (c) => Object.keys(c).length > 0
      ),
    }
    const updated = await db.message.updateMany({
      where: { ...where, senderId: { not: user.id }, readAt: null },
      data: { readAt: new Date() },
    })
    return NextResponse.json({ updated: updated.count })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Не указан контекст переписки' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
