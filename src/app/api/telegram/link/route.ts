import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { db } from '@/lib/db'
import { requireUser, handleApiError } from '@/lib/auth'

// Выдача одноразового кода привязки Telegram-аккаунта.
// Пользователь вводит код боту командой /start <код> → webhook связывает
// chatId с профилем. Код живёт 15 минут и одноразовый.

const CODE_TTL_MS = 15 * 60_000

export async function POST() {
  try {
    const user = await requireUser()
    const code = randomBytes(3).toString('hex').toUpperCase() // 6 символов
    await db.telegramLinkCode.create({
      data: {
        code,
        userId: user.id,
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    })
    // гасим просроченные неиспользованные коды пользователя (гигиена)
    await db.telegramLinkCode.deleteMany({
      where: { userId: user.id, usedAt: null, expiresAt: { lt: new Date() } },
    })
    return NextResponse.json({
      code,
      expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(),
      botUsername: process.env.TELEGRAM_BOT_USERNAME ?? null,
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// текущее состояние привязки (для кабинета)
export async function GET() {
  try {
    const user = await requireUser()
    return NextResponse.json({
      linked: Boolean(user.telegramChatId),
      chatId: user.telegramChatId ?? null,
      botUsername: process.env.TELEGRAM_BOT_USERNAME ?? null,
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
