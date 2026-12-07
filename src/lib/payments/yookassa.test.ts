// Тесты клиента YooKassa: реальный контракт запросов/ответов через мок fetch.
// Проверяем: Basic-авторизацию, Idempotence-Key, тело createPayment,
// парсинг ошибок, getPayment, refunds, конвертацию сумм.

import { describe, expect, it, vi } from 'vitest'

import { YooKassaApiError, YooKassaClient, readYookassaCredentials } from './yookassa'

const creds = { shopId: 'shop-1', secretKey: 'secret-1' }

function makeFetch(respond: (url: string, init: RequestInit) => { status: number; body: unknown }) {
  return vi.fn(async (url: string | URL, init: RequestInit = {}) => {
    const r = respond(String(url), init)
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } })
  }) as unknown as typeof fetch
}

describe('readYookassaCredentials', () => {
  it('возвращает креды только когда оба значения заданы', () => {
    expect(readYookassaCredentials({ YOOKASSA_SHOP_ID: 'a', YOOKASSA_SECRET_KEY: 'b' })).toEqual({ shopId: 'a', secretKey: 'b' })
    expect(readYookassaCredentials({ YOOKASSA_SHOP_ID: ' ', YOOKASSA_SECRET_KEY: 'b' })).toBeNull()
    expect(readYookassaCredentials({ YOOKASSA_SHOP_ID: 'a' })).toBeNull()
    expect(readYookassaCredentials({})).toBeNull()
  })
})

describe('YooKassaClient.createPayment', () => {
  it('POST /v3/payments с Basic-авторизацией и Idempotence-Key', async () => {
    const fetchMock = makeFetch((_url, init) => ({
      status: 200,
      body: {
        id: 'pay-1',
        status: 'pending',
        paid: false,
        amount: { value: '5316.00', currency: 'RUB' },
        confirmation: { type: 'redirect', confirmation_url: 'https://yoomoney.ru/checkout/payments/v2/contract?orderId=pay-1' },
        metadata: { orderId: 'o1', orderNumber: 'CD-1' },
      },
    }))
    const client = new YooKassaClient(creds, fetchMock)
    const payment = await client.createPayment({
      amountKopecks: 531600,
      orderId: 'o1',
      orderNumber: 'CD-1',
      returnUrl: 'https://conditera.ru/orders/o1',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = (fetchMock as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.yookassa.ru/v3/payments')
    const headers = init.headers as Record<string, string>
    expect(headers.Authorization).toBe(`Basic ${Buffer.from('shop-1:secret-1').toString('base64')}`)
    expect(headers['Idempotence-Key']).toBe('11111111-1111-4111-8111-111111111111')
    const body = JSON.parse(init.body as string)
    expect(body.amount).toEqual({ value: '5316.00', currency: 'RUB' })
    expect(body.capture).toBe(true)
    expect(body.confirmation).toEqual({ type: 'redirect', return_url: 'https://conditera.ru/orders/o1' })
    expect(body.description).toBe('Заказ CD-1')
    expect(body.metadata).toEqual({ orderId: 'o1', orderNumber: 'CD-1' })
    expect(payment.id).toBe('pay-1')
    expect(payment.confirmation && 'confirmation_url' in payment.confirmation && payment.confirmation.confirmation_url).toContain('yoomoney.ru')
  })

  it('ошибка провайдера мапится в YooKassaApiError с description', async () => {
    const client = new YooKassaClient(creds, makeFetch(() => ({ status: 401, body: { description: 'Unauthorized' } })))
    await expect(
      client.createPayment({ amountKopecks: 1000, orderId: 'o', orderNumber: 'n', returnUrl: 'r', idempotencyKey: 'k' })
    ).rejects.toMatchObject({ status: 401, message: 'YooKassa: Unauthorized' })
  })

  it('сетевой сбой → 502 с понятным текстом', async () => {
    const failing = vi.fn(async () => {
      throw new Error('ECONNREFUSED')
    }) as unknown as typeof fetch
    const client = new YooKassaClient(creds, failing)
    const promise = client.createPayment({ amountKopecks: 1000, orderId: 'o', orderNumber: 'n', returnUrl: 'r', idempotencyKey: 'k' })
    await expect(promise).rejects.toThrow(/YooKassa недоступна/)
    await promise.catch((e: YooKassaApiError) => expect(e.status).toBe(502))
  })
})

describe('YooKassaClient.getPayment', () => {
  it('GET /v3/payments/{id} возвращает авторитетное состояние', async () => {
    const fetchMock = makeFetch((url) => {
      expect(url).toBe('https://api.yookassa.ru/v3/payments/pay-9')
      return { status: 200, body: { id: 'pay-9', status: 'succeeded', paid: true, amount: { value: '100.00', currency: 'RUB' }, refundable: true } }
    })
    const client = new YooKassaClient(creds, fetchMock)
    const payment = await client.getPayment('pay-9')
    expect(payment.status).toBe('succeeded')
    expect(payment.paid).toBe(true)
  })
})

describe('YooKassaClient.createFullRefund', () => {
  it('POST /v3/refunds с фиксированным Idempotence-Key', async () => {
    const fetchMock = makeFetch((_url, init) => {
      const body = JSON.parse(init.body as string)
      expect(body).toEqual({ payment_id: 'pay-9', amount: { value: '100.00', currency: 'RUB' } })
      return { status: 200, body: { id: 'ref-1', payment_id: 'pay-9', status: 'pending', amount: { value: '100.00', currency: 'RUB' } } }
    })
    const client = new YooKassaClient(creds, fetchMock)
    const refund = await client.createFullRefund(
      { id: 'pay-9', status: 'succeeded', paid: true, amount: { value: '100.00', currency: 'RUB' } },
      'pay-9:refund'
    )
    expect(refund.status).toBe('pending')
    expect(refund.payment_id).toBe('pay-9')
  })
})

describe('YooKassaApiError', () => {
  it('несёт HTTP-статус', () => {
    const e = new YooKassaApiError(502, 'boom')
    expect(e.status).toBe(502)
    expect(e.message).toBe('boom')
  })
})
