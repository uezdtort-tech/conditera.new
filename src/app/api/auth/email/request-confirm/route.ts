import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { generateEmailToken, hashEmailToken, EMAIL_TOKEN_TTL_MS } from '@/lib/dadata'

// Запрос подтверждения e-mail (волна 8). Пользователь подтверждает свой адрес;
// администратор может запросить для любого. Токен одноразовый.

const requestSchema = z.object({ email: z.string().email() })

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const { email } = requestSchema.parse(await request.json())

    const target = await db.user.findUnique({ where: { email: email.toLowerCase() } })
    if (!target) throw new ApiError(404, 'Пользователь с таким адресом не найден')
    if (target.id !== user.id && user.role !== 'ADMIN') {
      throw new ApiError(403, 'Подтвердить можно только свой адрес')
    }

    const token = generateEmailToken()
    await db.emailActionToken.create({
      data: {
        userId: target.id,
        purpose: 'EMAIL_CONFIRM',
        tokenHash: hashEmailToken(token),
        expiresAt: new Date(Date.now() + EMAIL_TOKEN_TTL_MS),
      },
    })

    // TODO прод: письмо со ссылкой; в dev токен возвращается в ответе
    const devToken = process.env.NODE_ENV !== 'production' && !process.env.SMTP_HOST ? token : undefined
    return NextResponse.json({ ok: true, ...(devToken ? { devToken } : {}) })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите корректный e-mail' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
