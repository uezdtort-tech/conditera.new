// ============================================================================
// Режимы платёжного контура.
//  - 'live'    — ключи YooKassa присутствуют: реальные платежи.
//  - 'sandbox' — только для dev/тестов (PAYMENTS_MODE=sandbox И НЕ production):
//                имитация подтверждения провайдера локально. В production
//                режим sandbox недостижим — имитация невозможна.
//  - 'disabled' — ключей нет: POST /api/payments возвращает 503, маршрут А
//                недоступен (покупателю остаётся прямой перевод, если включён).
// ============================================================================

import { readYookassaCredentials, type YooKassaCredentials } from './yookassa'

export type PaymentsMode = 'live' | 'sandbox' | 'disabled'

export function paymentsMode(
  env: NodeJS.ProcessEnv = process.env
): PaymentsMode {
  const explicit = env.PAYMENTS_MODE?.trim().toLowerCase()
  if (explicit === 'sandbox' && env.NODE_ENV !== 'production') return 'sandbox'
  if (readYookassaCredentials(env)) return 'live'
  return 'disabled'
}

export function yookassaCredsOrThrow(env: NodeJS.ProcessEnv = process.env): YooKassaCredentials {
  const creds = readYookassaCredentials(env)
  if (!creds) throw new Error('YOOKASSA_SHOP_ID / YOOKASSA_SECRET_KEY не настроены')
  return creds
}

/** Базовый URL приложения для return_url покупателя после оплаты */
export function appBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.APP_BASE_URL?.replace(/\/$/, '') ??
    (env.NODE_ENV === 'production' ? 'https://conditera.ru' : 'http://localhost:3000')
  )
}
