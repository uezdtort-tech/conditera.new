import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { handleApiError } from '@/lib/auth'
import { generateEmailToken, hashEmailToken, EMAIL_TOKEN_TTL_MS } from '@/lib/dadata'

// Сброс пароля (волна 8). Ответ неотличим для существующего и несуществующего
// адреса (антиперечисление). Токен одноразовый, живёт 30 минут.
// В dev (без SMTP) сырой токен возвращается в ответе как devToken —
// на проде токен уходит только в письмо.

const requestSchema = z.object({ email: z.string().email() })

export async function POST(request: NextRequest) {
  try {
    const { email } = requestSchema.parse(await request.json())
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } })

    if (user) {
      const token = generateEmailToken()
      await db.emailActionToken.create({
        data: {
          userId: user.id,
          purpose: 'PASSWORD_RESET',
          tokenHash: hashEmailToken(token),
          expiresAt: new Date(Date.now() + EMAIL_TOKEN_TTL_MS),
        },
      })
      // TODO прод: отправка письма через SMTP; в dev токен возвращается в ответе
      const devToken = process.env.NODE_ENV !== 'production' && !process.env.SMTP_HOST ? token : undefined
      return NextResponse.json({ ok: true, ...(devToken ? { devToken } : {}) })
    }

    // неотличимый ответ для несуществующего адреса
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите корректный e-mail' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
