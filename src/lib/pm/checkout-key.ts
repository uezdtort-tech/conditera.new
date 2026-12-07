// ============================================================================
// Ключ операции чекаута на клиенте (Personal Moments, надёжность).
// Ключ сохраняется в localStorage ДО отправки POST /api/orders и удаляется
// только после ПОДТВЕРЖДЁННОГО результата. После перезагрузки вкладки
//pending-ключ позволяет восстановить существующий заказ через
// GET /api/orders/checkout-state?key=... — вместо новой покупки.
// ============================================================================

const STORAGE_PREFIX = 'pm-checkout:'

export interface PendingCheckout {
  key: string
  momentId?: string
  savedAt: string
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

/** Сохранить ключ ДО отправки запроса (безопасно вызывать до fetch). */
export function savePendingCheckout(key: string, momentId?: string): void {
  if (!isBrowser()) return
  const pending: PendingCheckout = { key, momentId, savedAt: new Date().toISOString() }
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(pending))
    window.localStorage.setItem(STORAGE_PREFIX + 'last', key)
  } catch {
    // приватный режим/переполнение — восстановление просто будет недоступно
  }
}

/** Последний незавершённый ключ (для восстановления после перезагрузки). */
export function loadLastPendingCheckout(): PendingCheckout | null {
  if (!isBrowser()) return null
  try {
    const key = window.localStorage.getItem(STORAGE_PREFIX + 'last')
    if (!key) return null
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PendingCheckout
    if (typeof parsed.key !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

/** Удалить ключ ПОСЛЕ подтверждённого результата (заказ создан/восстановлен). */
export function clearPendingCheckout(key: string): void {
  if (!isBrowser()) return
  try {
    window.localStorage.removeItem(STORAGE_PREFIX + key)
    const last = window.localStorage.getItem(STORAGE_PREFIX + 'last')
    if (last === key) window.localStorage.removeItem(STORAGE_PREFIX + 'last')
  } catch {
    // игнорируем — отсутствие cleanup не ломает серверный дедуп
  }
}

/** Запрос состояния чекаута на сервере: существующий заказ + ссылка на оплату. */
export async function fetchCheckoutState(
  params: { key?: string; momentId?: string }
): Promise<{ recovered: boolean; order?: { id: string; number: string; status: string; paymentStatus: string; paymentMethod: string; totalKopecks: number }; payment?: { status: string; confirmationUrl: string | null } | null; error?: string } | null> {
  const qs = new URLSearchParams()
  if (params.key) qs.set('key', params.key)
  if (params.momentId) qs.set('momentId', params.momentId)
  try {
    const res = await fetch(`/api/orders/checkout-state?${qs.toString()}`, { cache: 'no-store' })
    if (res.status === 404) return null // заказа нет — можно начинать новый чекаут
    if (!res.ok) return null
    return (await res.json()) as Awaited<ReturnType<typeof fetchCheckoutState>>
  } catch {
    return null
  }
}
