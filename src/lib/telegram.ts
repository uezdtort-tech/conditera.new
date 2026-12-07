// Telegram-бот платформы: Bot API, привязка аккаунта, доставка уведомлений.
// Без TELEGRAM_BOT_TOKEN все функции — no-op (штатная деградация, приложение работает).

const API_BASE = 'https://api.telegram.org'

function botToken(): string | null {
  const t = process.env.TELEGRAM_BOT_TOKEN
  return t && t.trim() ? t.trim() : null
}

export function telegramConfigured(): boolean {
  return botToken() !== null
}

async function tgApi(method: string, payload: Record<string, unknown>): Promise<{ ok: boolean; result?: unknown; description?: string } | null> {
  const token = botToken()
  if (!token) return null
  try {
    const res = await fetch(`${API_BASE}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    })
    return (await res.json()) as { ok: boolean; result?: unknown; description?: string }
  } catch {
    return null // сеть недоступна — уведомление остаётся только в приложении
  }
}

// Отправка сообщения в привязанный чат. Возвращает true при подтверждённой доставке.
export async function sendTelegramMessage(chatId: string, text: string): Promise<boolean> {
  if (!chatId || !botToken()) return false
  const res = await tgApi('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  })
  return res?.ok === true
}

// ---------- входящее обновление вебхука ----------

export interface TgUpdate {
  updateId: number
  chatId: string
  text: string
  command: string | null // 'start' | 'status' | 'faq' | 'unlink' | null (обычный текст)
  args: string // аргументы команды или весь текст
}

const KNOWN_COMMANDS = ['start', 'status', 'faq', 'unlink', 'help']

export function parseUpdate(update: {
  update_id?: number
  message?: { chat?: { id?: number | string }; text?: string }
}): TgUpdate | null {
  const msg = update.message
  const chatId = msg?.chat?.id
  const text = (msg?.text ?? '').trim()
  if (chatId === undefined || chatId === null || !text) return null

  const m = /^\/([a-zа-я_]+)(?:\s+(.*))?$/i.exec(text)
  if (m) {
    const cmd = m[1].toLowerCase()
    const command = KNOWN_COMMANDS.includes(cmd) ? cmd : 'help'
    return { updateId: update.update_id ?? 0, chatId: String(chatId), text, command, args: (m[2] ?? '').trim() }
  }
  // текст без команды — считаем вопросом помощнику
  return { updateId: update.update_id ?? 0, chatId: String(chatId), text, command: 'faq', args: text }
}

// ---------- тексты уведомлений ----------

export function formatNotify(title: string, text: string, link?: string): string {
  const head = `<b>Conditera</b> · ${escapeHtml(title)}`
  const body = escapeHtml(text)
  const tail = link ? `\n\n${escapeHtml(process.env.APP_BASE_URL ?? 'https://conditera.new')}${link}` : ''
  return `${head}\n${body}${tail}`
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Проверка секретного токена вебхука (setWebhook secret_token)
export function checkWebhookSecret(headerValue: string | null): boolean {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!secret || !secret.trim()) return false // без настроенного секрета вебхук закрыт
  return headerValue === secret
}
