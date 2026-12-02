import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'

async function getRequest(id: string, userId: string) {
  const req = await db.cakeRequest.findUnique({
    where: { id },
    include: {
      buyer: { select: { id: true, name: true, city: true, phone: true } },
      offers: {
        include: { confectioner: { select: { id: true, name: true, profile: { select: { displayName: true, ratingAvg: true, ratingCount: true, verified: true, city: true } } } } },
        orderBy: { createdAt: 'desc' },
      },
      messages: { orderBy: { createdAt: 'asc' }, include: { sender: { select: { id: true, name: true } } } },
    },
  })
  if (!req) throw new ApiError(404, 'Заявка не найдена')
  const isBuyer = req.buyerId === userId
  const isInvited = req.offers.some((o) => o.confectionerId === userId)
  if (!isBuyer && !isInvited) throw new ApiError(403, 'Нет доступа к этой заявке')
  return { req, isBuyer }
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const { req, isBuyer } = await getRequest(id, user.id)
    // кондитеру не показываем контактные данные покупателя до принятия предложения
    if (!isBuyer && req.status !== 'OFFER_ACCEPTED') {
      req.buyer.phone = null
    }
    return NextResponse.json({ request: req, viewerRole: isBuyer ? 'BUYER' : 'MASTER' })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// Покупатель закрывает заявку
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const { req, isBuyer } = await getRequest(id, user.id)
    if (!isBuyer) throw new ApiError(403, 'Закрыть заявку может только автор')
    const body = z.object({ action: z.enum(['close']) }).parse(await request.json())
    if (body.action === 'close') {
      if (req.status === 'OFFER_ACCEPTED') throw new ApiError(409, 'По заявке уже принят заказ — закройте его отдельно')
      await db.cakeRequest.update({ where: { id }, data: { status: 'CLOSED' } })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректное действие' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
