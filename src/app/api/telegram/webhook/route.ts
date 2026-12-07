import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { handleApiError } from '@/lib/auth'
import {
  checkWebhookSecret,
  parseUpdate,
  sendTelegramMessage,
  escapeHtml,
} from '@/lib/telegram'
import { answerQuestion } from '@/lib/rag'

// Вебхук Telegram-бота. Защита: заголовок X-Telegram-Bot-Api-Secret-Token
// должен совпасть с TELEGRAM_WEBHOOK_SECRET (передаётся в setWebhook).
// Команды: /start <код> — привязка аккаунта; /status — активные заказы;
// /faq <вопрос> (или просто текст) — ответ из базы знаний (RAG); /unlink — отвязка.

export async function POST(request: NextRequest) {
  try {
    if (!checkWebhookSecret(request.headers.get('x-telegram-bot-api-secret-token'))) {
      return NextResponse.json({ error: 'Неверный секрет вебхука' }, { status: 403 })
    }

    const update = (await request.json()) as Parameters<typeof parseUpdate>[0]
    const parsed = parseUpdate(update)
    if (!parsed) return NextResponse.json({ ok: true }) // не наше сообщение — молча подтверждаем

    const reply = await handleCommand(parsed.chatId, parsed.command, parsed.args)
    await sendTelegramMessage(parsed.chatId, reply)
    return NextResponse.json({ ok: true })
  } catch (error) {
    // Telegram повторяет недоставленные вебхуки; ошибки логируем, но подтверждаем приём
    console.error('[telegram] ошибка вебхука:', error)
    const { error: message } = handleApiError(error)
    return NextResponse.json({ ok: false, error: message }, { status: 200 })
  }
}

async function handleCommand(chatId: string, command: string | null, args: string): Promise<string> {
  const user = await db.user.findUnique({ where: { telegramChatId: chatId } })

  switch (command) {
    case 'start': {
      const code = args.trim().toUpperCase()
      if (!code) return 'Здравствуйте! Это бот платформы Conditera. Чтобы привязать аккаунт, отправьте /start с одноразовым кодом из кабинета, например: /start A1B2C3'
      return await linkAccount(chatId, code)
    }
    case 'status':
      return user ? await statusFor(user.id) : 'Аккаунт не привязан. Отправьте /start с кодом из кабинета.'
    case 'faq': {
      if (!args.trim()) return 'Задайте вопрос текстом после команды, например: /faq Как оплатить заказ?'
      const res = await answerQuestion(args)
      return `🤖 ${escapeHtml(res.answer)}`
    }
    case 'unlink': {
      if (!user) return 'Аккаунт уже не привязан.'
      await db.user.update({ where: { id: user.id }, data: { telegramChatId: null } })
      return 'Аккаунт отвязан. Уведомления теперь только в приложении.'
    }
    default:
      return 'Команды бота Conditera:\n/start <код> — привязать аккаунт\n/status — мои заказы\n/faq <вопрос> — спросить помощника\n/unlink — отвязать аккаунт'
  }
}

async function linkAccount(chatId: string, code: string): Promise<string> {
  const link = await db.telegramLinkCode.findUnique({ where: { code } })
  if (!link || link.usedAt || link.expiresAt < new Date()) {
    return 'Код не найден, уже использован или истёк. Выдайте новый код в кабинете Conditera.'
  }
  const taken = await db.user.findUnique({ where: { telegramChatId: chatId } })
  if (taken && taken.id !== link.userId) {
    return 'Этот Telegram уже привязан к другому аккаунту. Сначала отправьте /unlink.'
  }
  await db.$transaction([
    db.user.update({ where: { id: link.userId }, data: { telegramChatId: chatId } }),
    db.telegramLinkCode.update({ where: { id: link.id }, data: { usedAt: new Date() } }),
  ])
  return '✅ Аккаунт привязан! Теперь уведомления платформы будут приходить сюда. Команды: /status, /faq, /unlink.'
}

async function statusFor(userId: string): Promise<string> {
  const orders = await db.order.findMany({
    where: { OR: [{ buyerId: userId }, { confectionerId: userId }] },
    orderBy: { updatedAt: 'desc' },
    take: 5,
    select: { id: true, status: true, updatedAt: true, number: true },
  })
  if (orders.length === 0) return 'Активных заказов нет.'
  const lines = orders.map((o) => `• Заказ №${o.number ?? o.id.slice(-6)} — ${o.status}`)
  return `Последние заказы:\n${lines.join('\n')}`
}
