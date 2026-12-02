// Единый API-клиент. Все запросы — относительные пути.

export class ApiClientError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// Таймаут по умолчанию: запросы не должны «висеть» бесконечно
// (иначе экраны-заглушки в preview/iframe остаются навсегда)
const DEFAULT_TIMEOUT_MS = 15_000

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(path, {
      method: options.method ?? 'GET',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'include',
      signal: controller.signal,
    })
  } catch (err) {
    // AbortError: истёк таймаут или сеть недоступна
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError(0, 'Сервер не отвечает, попробуйте позже')
    }
    throw err instanceof ApiClientError ? err : new ApiClientError(0, 'Нет соединения с сервером')
  } finally {
    clearTimeout(timer)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiClientError(res.status, (data as { error?: string }).error ?? 'Ошибка сервера')
  }
  return data as T
}

export function formatMoney(kopecks: number): string {
  const rubles = Math.round(kopecks) / 100
  return `${rubles.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽`
}

export function formatRating(avg: number): string {
  return avg > 0 ? avg.toFixed(1) : '—'
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export const statusLabels: Record<string, string> = {
  AWAITING_PAYMENT: 'Ожидает оплаты',
  PAID: 'Оплачен',
  ACCEPTED: 'Принят в работу',
  IN_PRODUCTION: 'В производстве',
  QUALITY_CHECK: 'Проверка качества',
  READY: 'Готов к передаче',
  HANDOVER_PENDING: 'Передача назначена',
  HANDED_OVER: 'Передан покупателю',
  COMPLETED: 'Завершён',
  CANCELLED: 'Отменён',
  DISPUTED: 'Спор',
}
