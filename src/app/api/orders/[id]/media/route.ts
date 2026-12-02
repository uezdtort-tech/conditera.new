import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'
import { uploadImageFromDataUrl } from '@/lib/storage'

const ALLOWED_KINDS = ['PROCESS', 'FINAL_PRODUCT', 'PACKAGING']

// GET — список фотофиксации заказа
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const order = await db.order.findUnique({ where: { id } })
    if (!order) throw new ApiError(404, 'Заказ не найден')
    if (order.buyerId !== user.id && order.confectionerId !== user.id) {
      throw new ApiError(403, 'Нет доступа к этому заказу')
    }
    const media = await db.orderMedia.findMany({
      where: { orderId: id },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { id: true, name: true } } },
    })
    return NextResponse.json({ media })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// POST — загрузка производственного/финального фото (только кондитер)
// Фотофиксация разделяет рабочие фото и фактическое фото готового изделия (раздел 4.10 ТЗ)
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const order = await db.order.findUnique({ where: { id } })
    if (!order) throw new ApiError(404, 'Заказ не найден')
    if (order.confectionerId !== user.id) {
      throw new ApiError(403, 'Фото изделия загружает кондитер')
    }

    const body = z
      .object({
        kind: z.enum(['PROCESS', 'FINAL_PRODUCT', 'PACKAGING']),
        dataUrl: z.string().min(1),
        caption: z.string().max(300).optional(),
      })
      .parse(await request.json())

    // финальное фото можно загружать на поздних стадиях; рабочие — в производстве и позже
    const st = order.status
    const lateStages = ['IN_PRODUCTION', 'QUALITY_CHECK', 'READY', 'HANDOVER_PENDING', 'HANDED_OVER', 'COMPLETED']
    if (!lateStages.includes(st)) {
      throw new ApiError(409, 'Фото можно загружать после принятия заказа в производство')
    }
    if (body.kind === 'FINAL_PRODUCT' && !['QUALITY_CHECK', 'READY', 'HANDOVER_PENDING', 'HANDED_OVER', 'COMPLETED'].includes(st)) {
      throw new ApiError(409, 'Финальное фото добавляется на этапе проверки качества или позже')
    }

    // загрузка через адаптер хранилища: local (public/uploads) или Supabase Storage
    const file = await uploadImageFromDataUrl(
      body.dataUrl,
      'orders',
      `${order.number}-${body.kind.toLowerCase()}`
    )

    const media = await db.orderMedia.create({
      data: {
        orderId: order.id,
        kind: body.kind,
        url: file.url,
        caption: body.caption ?? null,
        authorId: user.id,
      },
      include: { author: { select: { id: true, name: true } } },
    })

    await notify(
      order.buyerId,
      body.kind === 'FINAL_PRODUCT' ? 'Фото готового изделия' : 'Новое фото по заказу',
      body.kind === 'FINAL_PRODUCT'
        ? `Кондитер загрузил фактическое фото готового изделия к заказу ${order.number}.`
        : `Загружено новое фото по заказу ${order.number}.`,
      '/'
    )

    return NextResponse.json({ media })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Проверьте данные фото' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
