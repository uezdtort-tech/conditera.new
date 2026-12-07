import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { isValidInn } from '@/lib/dadata'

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
        // волна 8 → ревизия домена: факт «ИНН подтверждён» устанавливает СЕРВЕР
        // (контрольное число isValidInn); клиентский флаг innVerified удалён —
        // производный статус не принимается от клиента. Живая проверка DaData
        // party — следующий шаг (отдельный verify-inn эндпоинт).
        inn: z.string().regex(/^\d{10}$|^\d{12}$/, 'ИНН должен быть 10 или 12 цифр').optional(),
        legalForm: z.string().max(50).optional(),
      })
      .parse(await request.json())

    // отметка проверки ИНН: серверная (контрольная сумма) + юридическая форма;
    // ИНН с неверной контрольной суммой отклоняется целиком (400)
    const { inn, legalForm, ...base } = data
    if (inn !== undefined && !isValidInn(inn)) {
      throw new ApiError(400, 'Некорректный ИНН: не проходит проверку контрольного числа')
    }
    const innVerifiedAt = inn && legalForm ? new Date() : null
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
