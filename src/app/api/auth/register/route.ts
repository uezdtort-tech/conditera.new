import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { createSession, hashPassword, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'
import { rateLimit, clientIp } from '@/lib/rate-limit'

const registerSchema = z.object({
  email: z.string().email('Некорректный email'),
  password: z.string().min(8, 'Пароль должен быть не менее 8 символов'),
  name: z.string().min(2, 'Укажите имя'),
  phone: z.string().optional(),
  city: z.string().optional(),
  role: z.enum(['BUYER', 'CONFECTIONER']).default('BUYER'),
  // 152-ФЗ: регистрация возможна только при явном согласии на обработку ПДн
  pdnConsent: z.literal(true),
})

export async function POST(request: NextRequest) {
  try {
    // Защита от спама регистрациями: 3 аккаунта в минуту на IP
    const rl = rateLimit(`register:${clientIp(request)}`, 3)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Слишком много регистраций. Повторите через ${rl.retryAfterSec} с.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
      )
    }
    const body = await request.json()
    const data = registerSchema.parse(body)

    const existing = await db.user.findUnique({ where: { email: data.email.toLowerCase() } })
    if (existing) throw new ApiError(409, 'Пользователь с таким email уже зарегистрирован')

    const user = await db.user.create({
      data: {
        email: data.email.toLowerCase(),
        passwordHash: hashPassword(data.password),
        name: data.name,
        phone: data.phone,
        city: data.city,
        role: data.role,
        pdnConsentAt: new Date(),
        profile: data.role === 'CONFECTIONER'
          ? { create: { displayName: data.name, city: data.city ?? 'Москва' } }
          : undefined,
      },
    })

    await createSession(user.id)
    await notify(
      user.id,
      'Добро пожаловать в «Уездный кондитер»!',
      data.role === 'CONFECTIONER'
        ? 'Заполните профиль кондитера, чтобы получать заказы и заявки.'
        : 'Выберите готовое изделие в каталоге или соберите свой торт в конструкторе.',
      '/'
    )

    return NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Некорректные данные' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
