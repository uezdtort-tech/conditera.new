// Фоновые задачи платформы (ТЗ v2.0 §7.11): брошенная корзина (каждый час),
// дайджест (9:00 MSK), сгорание бонусов (полночь), backup (3:00 MSK),
// плюс отложенная публикация карточек в соцсети.
// Запуск — через /api/cron/[job] с секретом CRON_SECRET (pg_cron / внешний планировщик).

import { readFile } from 'fs/promises'
import { copyFile, mkdir } from 'fs/promises'
import path from 'path'
import { db } from './db'
import { notify } from './notify'
import {
  SOCIAL_STATUSES,
  canTransition,
  parseChannels,
  parseExternalUrls,
  publishToChannels,
} from './social'
import { sendTelegramMessage, formatNotify } from './telegram'

export interface JobSummary {
  job: string
  processed: number
  notified?: number
  details?: string[]
}

// ---------- брошенная корзина (каждый час) ----------

const CART_IDLE_HOURS = 1
const CART_REMINDER_COOLDOWN_HOURS = 24

export async function runAbandonedCart(): Promise<JobSummary> {
  const idleSince = new Date(Date.now() - CART_IDLE_HOURS * 3600_000)
  const cooldownSince = new Date(Date.now() - CART_REMINDER_COOLDOWN_HOURS * 3600_000)

  // корзины, лежащие без движения дольше часа; напоминание — не чаще раза в сутки
  const cartUsers = await db.cartItem.groupBy({ by: ['userId'], where: { createdAt: { lt: idleSince } } })
  let notified = 0
  const details: string[] = []

  for (const { userId } of cartUsers) {
    const recent = await db.notification.findFirst({
      where: { userId, title: 'Брошенная корзина', createdAt: { gte: cooldownSince } },
    })
    if (recent) continue
    const items = await db.cartItem.count({ where: { userId } })
    if (items === 0) continue
    await notify(
      userId,
      'Брошенная корзина',
      `В вашей корзине ${items} товар${items === 1 ? '' : 'а'} — завершите заказ, пока кондитер свободен.`,
      '/cart',
    )
    notified++
    details.push(userId)
  }
  return { job: 'abandoned-cart', processed: cartUsers.length, notified, details }
}

// ---------- дайджест (9:00 MSK) ----------

export async function runDigest(): Promise<JobSummary> {
  // Дайджест получают пользователи, активные за последние 7 дней:
  // непрочитанные уведомления + активные заказы за сутки.
  const since7d = new Date(Date.now() - 7 * 24 * 3600_000)
  const since1d = new Date(Date.now() - 24 * 3600_000)

  const users = await db.user.findMany({
    where: {
      OR: [
        { notifications: { some: { createdAt: { gte: since7d } } } },
        { orders: { some: { updatedAt: { gte: since7d } } } },
      ],
    },
    select: { id: true, name: true },
  })

  let notified = 0
  for (const user of users) {
    const unread = await db.notification.count({ where: { userId: user.id, read: false } })
    const activeOrders = await db.order.count({ where: { updatedAt: { gte: since1d }, OR: [{ buyerId: user.id }, { confectionerId: user.id }] } })
    const newMessages = await db.message.count({ where: { createdAt: { gte: since1d }, isSystem: false, senderId: { not: user.id }, OR: [{ request: { OR: [{ buyerId: user.id }, { offers: { some: { confectionerId: user.id } } }] } }, { order: { OR: [{ buyerId: user.id }, { confectionerId: user.id }] } }] } })
    if (unread === 0 && activeOrders === 0 && newMessages === 0) continue

    const parts: string[] = []
    if (unread > 0) parts.push(`непрочитанных уведомлений: ${unread}`)
    if (activeOrders > 0) parts.push(`заказов в движении за сутки: ${activeOrders}`)
    if (newMessages > 0) parts.push(`новых сообщений в чатах: ${newMessages}`)
    await notify(user.id, 'Дайджест Conditera', `Доброе утро, ${user.name}! ${parts.join(', ')}.`, '/cabinet')
    notified++
  }
  return { job: 'digest', processed: users.length, notified }
}

// ---------- сгорание бонусов (полночь) ----------

export async function runBonusBurn(): Promise<JobSummary> {
  const now = new Date()
  let processed = 0

  // истёкшие промокоды: гасим isActive
  const expiredPromos = await db.promoCode.updateMany({
    where: { isActive: true, expiresAt: { lt: now } },
    data: { isActive: false },
  })
  processed += expiredPromos.count

  // истёкшие подарочные сертификаты: обнуляем баланс, уведомляем покупателя
  const expiredCerts = await db.giftCertificate.findMany({
    where: { expiresAt: { lt: now }, balanceKopecks: { gt: 0 } },
  })
  for (const cert of expiredCerts) {
    await db.giftCertificate.update({ where: { id: cert.id }, data: { balanceKopecks: 0 } })
    if (cert.purchasedById) {
      await notify(
        cert.purchasedById,
        'Сертификат истёк',
        `Сертификат ${cert.code} истёк; остаток ${(cert.balanceKopecks / 100).toFixed(2)} ₽ сгорел по правилам программы.`,
        '/cabinet',
      )
    }
    processed++
  }
  return { job: 'bonus-burn', processed, notified: expiredCerts.length }
}

// ---------- backup (3:00 MSK) ----------

export async function runBackup(): Promise<JobSummary> {
  const url = process.env.DATABASE_URL ?? ''
  const m = /^file:(.+)$/.exec(url)
  if (!m) {
    return { job: 'backup', processed: 0, details: ['DATABASE_URL не является SQLite-файлом — копирование пропущено'] }
  }
  const dbPath = path.isAbsolute(m[1]) ? m[1] : path.resolve(process.cwd(), m[1])
  try {
    await readFile(dbPath) // проверка существования
  } catch {
    return { job: 'backup', processed: 0, details: [`файл БД не найден: ${dbPath}`] }
  }
  const backupDir = path.join(path.dirname(dbPath), 'backups')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const target = path.join(backupDir, `custom-${stamp}.db`)
  await mkdir(backupDir, { recursive: true })
  await copyFile(dbPath, target)
  return { job: 'backup', processed: 1, details: [target] }
}

// ---------- отложенная публикация в соцсети ----------

export async function publishSocialPost(postId: string): Promise<{ published: boolean; results: ReturnType<typeof describeResults> }> {
  const post = await db.socialPost.findUnique({ where: { id: postId } })
  if (!post) throw new Error('Карточка не найдена')
  const channels = parseChannels(post.channels)
  const results = await publishToChannels(channels, post.caption, post.mediaUrl)
  const okChannels: string[] = []
  const urls: Record<string, string> = { ...parseExternalUrls(post.externalUrls) }
  for (const r of results) {
    if (r.ok && r.url) {
      okChannels.push(r.channel)
      urls[r.channel] = r.url
    }
  }
  if (okChannels.length > 0) {
    await db.socialPost.update({
      where: { id: postId },
      data: { status: SOCIAL_STATUSES.PUBLISHED, publishedAt: new Date(), externalUrls: JSON.stringify(urls) },
    })
    await notify(
      post.authorId,
      'Карточка опубликована',
      `Публикация вышла в: ${okChannels.join(', ')}.`,
      '/cabinet',
    )
  }
  return { published: okChannels.length > 0, results }
}

type DescribeResults = Array<{ channel: string; ok: boolean; url?: string; skipped?: boolean; reason?: string }>
function describeResults(results: DescribeResults) {
  return results
}

export async function runScheduledPosts(): Promise<JobSummary> {
  const now = new Date()
  const due = await db.socialPost.findMany({
    where: { status: SOCIAL_STATUSES.SCHEDULED, scheduledAt: { lte: now } },
  })
  const details: string[] = []
  let published = 0
  for (const post of due) {
    if (!canTransition(post.status, SOCIAL_STATUSES.PUBLISHED)) continue
    const res = await publishSocialPost(post.id)
    if (res.published) published++
    else details.push(`${post.id}: каналы не настроены — остаётся SCHEDULED`)
  }
  return { job: 'scheduled-posts', processed: due.length, notified: published, details }
}

// ---------- Telegram-доставка дайджеста (косвенно через notify) ----------
// notify() сам отправляет в привязанный Telegram; здесь лишь при необходимости
// прямая досылка важного сообщения администраторам платформы.
export async function notifyAdmins(title: string, text: string): Promise<number> {
  const admins = await db.user.findMany({ where: { role: 'ADMIN' } })
  let sent = 0
  for (const admin of admins) {
    if (admin.telegramChatId && (await sendTelegramMessage(admin.telegramChatId, formatNotify(title, text)))) sent++
  }
  return sent
}
