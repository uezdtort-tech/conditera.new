import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { handleApiError, hashPassword } from '@/lib/auth'
import { hashEmailToken } from '@/lib/dadata'

// Применение токена сброса пароля (волна 8). Токен одноразовый: повторное
// использование отклоняется; пароль меняется атомарно с отметкой использования.

const resetSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(100),
})

export async function POST(request: NextRequest) {
  try {
    const { token, password } = resetSchema.parse(await request.json())

    const record = await db.emailActionToken.findUnique({ where: { tokenHash: hashEmailToken(token) } })
    if (!record || record.purpose !== 'PASSWORD_RESET' || record.usedAt || record.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Ссылка уже использована или истекла' }, { status: 409 })
    }

    await db.$transaction([
      db.user.update({ where: { id: record.userId }, data: { passwordHash: hashPassword(password) } }),
      db.emailActionToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ])

    return NextResponse.json({ passwordReset: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Пароль должен быть не короче 8 символов' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
