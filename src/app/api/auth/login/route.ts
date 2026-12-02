import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { createSession, verifyPassword, handleApiError, ApiError } from '@/lib/auth'
import { rateLimit, clientIp } from '@/lib/rate-limit'

const loginSchema = z.object({
  email: z.string().email('Некорректный email'),
  password: z.string().min(1, 'Введите пароль'),
})

export async function POST(request: NextRequest) {
  try {
    // Защита от брутфорса паролей: 5 попыток в минуту на IP
    const rl = rateLimit(`login:${clientIp(request)}`, 5)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Слишком много попыток входа. Повторите через ${rl.retryAfterSec} с.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
      )
    }
    const data = loginSchema.parse(await request.json())
    const user = await db.user.findUnique({
      where: { email: data.email.toLowerCase() },
      include: { profile: true },
    })
    if (!user || !verifyPassword(data.password, user.passwordHash)) {
      throw new ApiError(401, 'Неверный email или пароль')
    }
    await createSession(user.id)
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        city: user.city,
        profile: user.profile,
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Некорректные данные' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
