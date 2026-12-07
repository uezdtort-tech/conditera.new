// ============================================================================
// Клиент YooKassa API v3 (реальный контракт, docs.yookassa.ru).
// Аутентификация: Basic (shopId:secretKey). Мутации требуют заголовок
// 'Idempotence-Key' (UUID, уникален на каждую логическую операцию).
// Суммы: строка «NNNN.NN», currency RUB.
//
// Ключи НЕ хранятся в коде: читаются из окружения (YOOKASSA_SHOP_ID /
// YOOKASSA_SECRET_KEY). Отсутствуют ключи → клиент не создаётся, роуты
// возвращают 503; никакого «успеха» без провайдера не существует.
// ============================================================================

const YOOKASSA_BASE_URL = 'https://api.yookassa.ru/v3'
const REQUEST_TIMEOUT_MS = 15_000

import { kopecksToAmountValue } from './methods'

export interface YooKassaCredentials {
  shopId: string
  secretKey: string
}

export interface YooKassaAmount {
  value: string // «1234.56»
  currency: 'RUB'
}

export interface YooKassaConfirmationRedirect {
  type: 'redirect'
  confirmation_url: string
}

export interface YooKassaPayment {
  id: string
  status: 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled'
  paid: boolean
  amount: YooKassaAmount
  description?: string
  confirmation?: YooKassaConfirmationRedirect | { type: string }
  metadata?: Record<string, string>
  captured_at?: string
  cancellation_details?: { reason?: string }
  payment_method?: { type?: string; id?: string }
  refundable?: boolean
}

export interface YooKassaRefund {
  id: string
  payment_id: string
  status: 'pending' | 'succeeded' | 'canceled'
  amount: YooKassaAmount
}

export class YooKassaApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function readYookassaCredentials(
  env: Record<string, string | undefined> = process.env
): YooKassaCredentials | null {
  const shopId = env.YOOKASSA_SHOP_ID?.trim()
  const secretKey = env.YOOKASSA_SECRET_KEY?.trim()
  if (!shopId || !secretKey) return null
  return { shopId, secretKey }
}

export interface CreatePaymentInput {
  amountKopecks: number
  orderId: string
  orderNumber: string
  returnUrl: string
  description?: string
  idempotencyKey: string
}

export class YooKassaClient {
  private readonly authHeader: string

  constructor(creds: YooKassaCredentials, private readonly fetchImpl: typeof fetch = fetch) {
    this.authHeader = `Basic ${Buffer.from(`${creds.shopId}:${creds.secretKey}`).toString('base64')}`
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    opts: { idempotencyKey?: string; body?: unknown }
  ): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: this.authHeader,
      'Content-Type': 'application/json',
    }
    if (opts.idempotencyKey) headers['Idempotence-Key'] = opts.idempotencyKey

    let res: Response
    try {
      res = await this.fetchImpl(`${YOOKASSA_BASE_URL}${path}`, {
        method,
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (e) {
      throw new YooKassaApiError(502, `YooKassa недоступна: ${e instanceof Error ? e.message : 'network error'}`)
    }

    const text = await res.text()
    let json: unknown = null
    if (text) {
      try {
        json = JSON.parse(text)
      } catch {
        throw new YooKassaApiError(res.status, `YooKassa вернула не-JSON ответ (${res.status})`)
      }
    }

    if (!res.ok) {
      const description =
        (json as { description?: string; detail?: string } | null)?.description ??
        (json as { detail?: string } | null)?.detail ??
        `HTTP ${res.status}`
      throw new YooKassaApiError(res.status, `YooKassa: ${description}`)
    }
    return json as T
  }

  /** Создание платежа с redirect-подтверждением. capture=true — автозахват. */
  async createPayment(input: CreatePaymentInput): Promise<YooKassaPayment> {
    return this.request<YooKassaPayment>('POST', '/payments', {
      idempotencyKey: input.idempotencyKey,
      body: {
        amount: { value: kopecksToAmountValue(input.amountKopecks), currency: 'RUB' },
        capture: true,
        confirmation: { type: 'redirect', return_url: input.returnUrl },
        description: input.description ?? `Заказ ${input.orderNumber}`,
        metadata: { orderId: input.orderId, orderNumber: input.orderNumber },
      },
    })
  }

  /** Авторитетное состояние платежа — используется для верификации webhook. */
  async getPayment(providerPaymentId: string): Promise<YooKassaPayment> {
    return this.request<YooKassaPayment>('GET', `/payments/${encodeURIComponent(providerPaymentId)}`, {})
  }

  /** Полный возврат покупателю. Idempotence-Key — фиксированный за платёж. */
  async createFullRefund(
    payment: YooKassaPayment,
    idempotencyKey: string
  ): Promise<YooKassaRefund> {
    return this.request<YooKassaRefund>('POST', '/refunds', {
      idempotencyKey,
      body: { payment_id: payment.id, amount: payment.amount },
    })
  }

  /** Частичный возврат на заданную сумму. Idempotence-Key фиксирует попытку. */
  async createRefund(
    payment: YooKassaPayment,
    amountKopecks: number,
    idempotencyKey: string
  ): Promise<YooKassaRefund> {
    return this.request<YooKassaRefund>('POST', '/refunds', {
      idempotencyKey,
      body: {
        payment_id: payment.id,
        amount: { value: kopecksToAmountValue(amountKopecks), currency: 'RUB' },
      },
    })
  }

  /** Авторитетное состояние возврата — верификация webhook refund.succeeded. */
  async getRefund(providerRefundId: string): Promise<YooKassaRefund> {
    return this.request<YooKassaRefund>('GET', `/refunds/${encodeURIComponent(providerRefundId)}`, {})
  }
}
