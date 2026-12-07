import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { handleApiError } from '@/lib/auth'
import { hashEmailToken } from '@/lib/dadata'

// Подтверждение e-mail по одноразовому токену (волна 8).

const confirmSchema = z.object({ token: z.string().min(10) })

export async function POST(request: NextRequest) {
  try {
    const { token } = confirmSchema.parse(await request.json())

    const record = await db.emailActionToken.findUnique({ where: { tokenHash: hashEmailToken(token) } })
    if (!record || record.purpose !== 'EMAIL_CONFIRM' || record.usedAt || record.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Ссылка уже использована или истекла' }, { status: 409 })
    }

    await db.$transaction([
      db.user.update({ where: { id: record.userId }, data: { emailConfirmedAt: new Date() } }),
      db.emailActionToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ])

    return NextResponse.json({ emailConfirmed: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Некорректный токен подтверждения' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
