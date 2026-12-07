// Публикации в соцсетях: машина статусов и адаптеры каналов.
// Конвейер владельца: карточка создаётся в проекте → согласование администратора
// → публикация (или отложенная публикация планировщиком).

export const SOCIAL_CHANNELS = ['VK', 'TELEGRAM'] as const
export type SocialChannel = (typeof SOCIAL_CHANNELS)[number]

export const SOCIAL_STATUSES = {
  DRAFT: 'DRAFT',
  ON_REVIEW: 'ON_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SCHEDULED: 'SCHEDULED',
  PUBLISHED: 'PUBLISHED',
} as const

export type SocialPostStatus = (typeof SOCIAL_STATUSES)[keyof typeof SOCIAL_STATUSES]

// Допустимые переходы статуса (машина SocialPost)
const TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['ON_REVIEW', 'PUBLISHED' /* DRAFT может публиковать только админ */, ],
  ON_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: ['SCHEDULED', 'PUBLISHED', 'ON_REVIEW' /* возврат на доработку по замечанию */],
  REJECTED: ['ON_REVIEW' /* доработка и повторная отправка */],
  SCHEDULED: ['PUBLISHED', 'APPROVED' /* отмена расписания */],
  PUBLISHED: [],
}

export function canTransition(from: string, to: string): boolean {
  return (TRANSITIONS[from] ?? []).includes(to)
}

export function parseChannels(raw: string): SocialChannel[] {
  try {
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    return arr.filter((c): c is SocialChannel => (SOCIAL_CHANNELS as readonly string[]).includes(c))
  } catch {
    return []
  }
}

export function parseExternalUrls(raw: string | null): Record<string, string> {
  if (!raw) return {}
  try {
    const obj = JSON.parse(raw)
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}
  } catch {
    return {}
  }
}

// ---------- результат публикации в один канал ----------

export interface PublishResult {
  channel: SocialChannel
  ok: boolean
  url?: string
  skipped?: boolean
  reason?: string
}

function vkConfigured(): boolean {
  return Boolean(process.env.VK_ACCESS_TOKEN && process.env.VK_OWNER_ID)
}

function tgChannelConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHANNEL_ID)
}

// VK: wall.post через VK API. Токен — сообщества/пользователя с правом wall.
export async function publishToVK(caption: string, mediaUrl?: string | null): Promise<PublishResult> {
  if (!vkConfigured()) {
    return { channel: 'VK', ok: false, skipped: true, reason: 'VK_ACCESS_TOKEN / VK_OWNER_ID не настроены' }
  }
  try {
    const params = new URLSearchParams({
      access_token: process.env.VK_ACCESS_TOKEN as string,
      owner_id: process.env.VK_OWNER_ID as string,
      from_group: '1',
      message: caption.slice(0, 4096),
      v: '5.199',
    })
    if (mediaUrl && /^https?:\/\//.test(mediaUrl)) params.set('attachments', mediaUrl)
    const res = await fetch('https://api.vk.com/method/wall.post', {
      method: 'POST',
      body: params,
      signal: AbortSignal.timeout(15_000),
    })
    const data = (await res.json()) as { response?: { post_id?: number }; error?: { error_msg: string } }
    if (data.response?.post_id) {
      const owner = process.env.VK_OWNER_ID
      return { channel: 'VK', ok: true, url: `https://vk.com/wall${owner}_${data.response.post_id}` }
    }
    return { channel: 'VK', ok: false, reason: data.error?.error_msg ?? 'VK API отклонил публикацию' }
  } catch (e) {
    return { channel: 'VK', ok: false, reason: `сбой сети: ${(e as Error).message}` }
  }
}

// Telegram: пост в канал платформы через Bot API (sendPhoto с подписью или sendMessage).
export async function publishToTelegramChannel(caption: string, mediaUrl?: string | null): Promise<PublishResult> {
  if (!tgChannelConfigured()) {
    return { channel: 'TELEGRAM', ok: false, skipped: true, reason: 'TELEGRAM_BOT_TOKEN / TELEGRAM_CHANNEL_ID не настроены' }
  }
  const token = process.env.TELEGRAM_BOT_TOKEN as string
  const chatId = process.env.TELEGRAM_CHANNEL_ID as string
  const base = `https://api.telegram.org/bot${token}`
  try {
    const method = mediaUrl && /^https?:\/\//.test(mediaUrl) ? 'sendPhoto' : 'sendMessage'
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      caption: mediaUrl ? caption.slice(0, 1024) : undefined,
      text: mediaUrl ? undefined : caption.slice(0, 4096),
      parse_mode: 'HTML',
    }
    if (method === 'sendPhoto') payload.photo = mediaUrl
    const res = await fetch(`${base}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    })
    const data = (await res.json()) as { ok: boolean; result?: { message_id?: number }; description?: string }
    if (data.ok && data.result?.message_id) {
      const chat = chatId.startsWith('@') ? chatId.slice(1) : chatId
      return { channel: 'TELEGRAM', ok: true, url: `https://t.me/${chat}/${data.result.message_id}` }
    }
    return { channel: 'TELEGRAM', ok: false, reason: data.description ?? 'Telegram API отклонил публикацию' }
  } catch (e) {
    return { channel: 'TELEGRAM', ok: false, reason: `сбой сети: ${(e as Error).message}` }
  }
}

// Публикация карточки во все выбранные каналы
export async function publishToChannels(
  channels: SocialChannel[],
  caption: string,
  mediaUrl?: string | null,
): Promise<PublishResult[]> {
  const results: PublishResult[] = []
  for (const ch of channels) {
    if (ch === 'VK') results.push(await publishToVK(caption, mediaUrl))
    else if (ch === 'TELEGRAM') results.push(await publishToTelegramChannel(caption, mediaUrl))
  }
  return results
}
