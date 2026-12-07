import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError } from '@/lib/auth'

export async function GET() {
  try {
    const user = await requireUser()
    const profile = await db.confectionerProfile.findUnique({ where: { userId: user.id } })
    return NextResponse.json({ profile })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// Онбординг/редактирование профиля кондитера
export async function PUT(request: NextRequest) {
  try {
    const user = await requireUser()
    if (user.role !== 'CONFECTIONER') {
      return NextResponse.json({ error: 'Только кондитер может редактировать профиль кондитера' }, { status: 403 })
    }
    const data = z
      .object({
        displayName: z.string().min(2, 'Укажите имя кондитера или студии'),
        city: z.string().min(2, 'Укажите город'),
        about: z.string().max(3000).optional(),
        activityType: z.enum(['INDIVIDUAL', 'SELF_EMPLOYED', 'IP', 'STUDIO']).default('INDIVIDUAL'),
        minOrderKopecks: z.number().int().min(0).max(100000000).default(0),
        deliveryRadiusKm: z.number().int().min(1).max(200).default(10),
        // волна 8: реквизиты юрлица (проверка через DaData party на клиенте)
        inn: z.string().regex(/^\d{10}$|^\d{12}$/, 'ИНН должен быть 10 или 12 цифр').optional(),
        legalForm: z.string().max(50).optional(),
        innVerified: z.boolean().optional(),
      })
      .parse(await request.json())

    // отметка проверки ИНН: ставится только при подтверждённой юрформе;
    // ИНН без legalForm/innVerified сбрасывает отметку (требуется повторная проверка)
    const { inn, legalForm, innVerified, ...base } = data
    const innVerifiedAt =
      inn && legalForm && innVerified ? new Date() : null
    const payload = {
      ...base,
      inn: inn ?? null,
      legalForm: legalForm ?? null,
      innVerifiedAt,
    }

    const profile = await db.confectionerProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...payload },
      update: payload,
    })
    return NextResponse.json({ profile })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? 'Некорректные данные' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
