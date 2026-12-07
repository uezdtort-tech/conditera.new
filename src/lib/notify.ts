import { db } from './db'
import { formatNotify, sendTelegramMessage } from './telegram'

// Уведомления создаются только ПОСЛЕ фиксации основной транзакции
// (паттерн outbox: запись уведомления не может отменить основное событие).
// Доставка двухканальная: внутренний колокольчик + Telegram, если пользователь
// привязал аккаунт (User.telegramChatId) и настроен TELEGRAM_BOT_TOKEN.
export async function notify(
  userId: string,
  title: string,
  text: string,
  link?: string
): Promise<void> {
  try {
    await db.notification.create({ data: { userId, title, text, link } })
  } catch (e) {
    // доставка уведомления не должна ломать основной процесс; повтор возможен при следующем событии
    console.error('[notify] ошибка создания уведомления:', e)
    return
  }
  try {
    const user = await db.user.findUnique({ where: { id: userId }, select: { telegramChatId: true } })
    if (user?.telegramChatId) {
      // без токена или при сбое сети молча: уведомление уже есть в приложении
      await sendTelegramMessage(user.telegramChatId, formatNotify(title, text, link))
    }
  } catch (e) {
    console.error('[notify] ошибка доставки в Telegram:', e)
  }
}
