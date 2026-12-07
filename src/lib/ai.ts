// Обёртка над z-ai-web-dev-sdk (LLM). SDK доступен только на бэкенде.
// При недоступности SDK/ключей возвращает null — вызывающий код уходит
// в извлекаемый режим (ответ из базы знаний без генерации).

interface ChatMessageLike {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const LLM_TIMEOUT_MS = 30_000

let disabled = false // при первом сбое SDK перестаём дёргать его в этом процессе

export async function askLLM(system: string, user: string): Promise<string | null> {
  if (disabled) return null
  try {
    const { default: ZAI } = await import('z-ai-web-dev-sdk')
    const zai = await ZAI.create()
    const messages: ChatMessageLike[] = [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ]
    const result = (await Promise.race([
      zai.chat.completions.create({ messages, stream: false, thinking: { type: 'disabled' } }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), LLM_TIMEOUT_MS)),
    ])) as { choices?: Array<{ message?: { content?: string } }> } | null

    const text = result?.choices?.[0]?.message?.content?.trim()
    return text && text.length > 0 ? text : null
  } catch (e) {
    // Нет ключей/сети или SDK не установлен — это штатная ситуация, не ошибка приложения
    console.warn('[ai] LLM недоступен, отвечаю из базы знаний без генерации:', (e as Error).message)
    disabled = true
    return null
  }
}
