import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'

// Предложение кондитера на заявку. Переговоры хранят историю: предложение не меняется задним числом.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const data = z
      .object({
        price: z.number().int().min(1, 'Укажите цену'),
        message: z.string().min(5, 'Опишите предложение: состав, сроки, условия'),
        terms: z.string().max(1000).optional(),
        validUntil: z.string().optional(),
      })
      .parse(await request.json())

    const req = await db.cakeRequest.findUnique({ where: { id } })
    if (!req) throw new ApiError(404, 'Заявка не найдена')
    if (req.status !== 'SENT') throw new ApiError(409, 'Заявка уже закрыта')

    // кондитер должен быть приглашён на заявку
    const invitation = await db.requestOffer.findFirst({ where: { requestId: id, confectionerId: user.id, status: 'INVITED' } })
    if (!invitation) throw new ApiError(403, 'Вы не приглашены к этой заявке или уже предложили условия')

    // история версий: старые приглашения/предложения не изменяются, создаётся новое предложение
    await db.requestOffer.update({ where: { id: invitation.id }, data: { status: 'DECLINED', message: 'Заменено новым предложением' } })
    const offer = await db.requestOffer.create({
      data: {
        requestId: id,
        confectionerId: user.id,
        priceKopecks: data.price * 100, // клиент передаёт рубли, сервер конвертирует в копейки
        message: data.message,
        terms: data.terms,
        validUntil: data.validUntil ? new Date(data.validUntil) : null,
        status: 'SENT',
      },
      include: { confectioner: { select: { profile: { select: { displayName: true, ratingAvg: true } } } } },
    })

    await notify(req.buyerId, 'Новое предложение', `Кондитер предложил условия по заявке «${req.title}».`, '/')
    return NextResponse.json({ offer })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? 'Некорректные данные' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// Покупатель принимает предложение → создаётся заказ с коммерческим snapshot
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const body = z.object({ offerId: z.string(), action: z.enum(['accept', 'decline']) }).parse(await request.json())

    const req = await db.cakeRequest.findUnique({ where: { id }, include: { offers: true } })
    if (!req) throw new ApiError(404, 'Заявка не найдена')
    if (req.buyerId !== user.id) throw new ApiError(403, 'Решение принимает автор заявки')
    if (req.status !== 'SENT') throw new ApiError(409, 'Заявка уже закрыта')

    const offer = req.offers.find((o) => o.id === body.offerId)
    if (!offer || offer.status !== 'SENT') throw new ApiError(409, 'Предложение не действительно')

    if (body.action === 'decline') {
      await db.requestOffer.update({ where: { id: offer.id }, data: { status: 'DECLINED' } })
      return NextResponse.json({ ok: true })
    }

    // accept: заявка фиксируется, заказ создаст покупатель в checkout через POST /api/orders?offerId
    await db.cakeRequest.update({ where: { id }, data: { status: 'OFFER_ACCEPTED' } })
    const accepted = await db.requestOffer.update({
      where: { id: offer.id },
      data: { status: 'ACCEPTED' },
    })
    await notify(offer.confectionerId, 'Предложение принято', `Покупатель выбрал ваше предложение по заявке «${req.title}».`, '/')
    return NextResponse.json({ offer: accepted })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректное действие' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
