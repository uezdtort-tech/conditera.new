import { db } from './db'

// Уведомления создаются только ПОСЛЕ фиксации основной транзакции
// (паттерн outbox: запись уведомления не может отменить основное событие).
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
  }
}
