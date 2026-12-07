// Тесты переходов статусов платежей и зеркалирования проводок возврата.

import { describe, expect, it } from 'vitest'

import {
  canTransitionPayment,
  directConfirmAppliesToOrder,
  isFinalPaymentStatus,
  mirrorLedgerLines,
  platformCanceledAppliesToPaymentOnly,
  platformPaidAppliesToOrder,
  platformRefundAppliesToOrder,
} from './order-payment'

const order = (over: Partial<Parameters<typeof platformPaidAppliesToOrder>[0]> = {}) => ({
  status: 'AWAITING_PAYMENT' as const,
  paymentMethod: 'PLATFORM',
  paymentStatus: 'UNPAID' as const,
  ...over,
})

describe('Матрица переходов Payment', () => {
  it('PENDING → SUCCEEDED | CANCELED | FAILED', () => {
    expect(canTransitionPayment('PENDING', 'SUCCEEDED')).toBe(true)
    expect(canTransitionPayment('PENDING', 'CANCELED')).toBe(true)
    expect(canTransitionPayment('PENDING', 'FAILED')).toBe(true)
    expect(canTransitionPayment('PENDING', 'REFUNDED')).toBe(false)
  })

  it('SUCCEEDED → только REFUNDED', () => {
    expect(canTransitionPayment('SUCCEEDED', 'REFUNDED')).toBe(true)
    expect(canTransitionPayment('SUCCEEDED', 'CANCELED')).toBe(false)
    expect(canTransitionPayment('SUCCEEDED', 'SUCCEEDED')).toBe(false)
  })

  it('финальные статусы не имеют переходов', () => {
    for (const s of ['CANCELED', 'FAILED', 'REFUNDED'] as const) {
      expect(isFinalPaymentStatus(s)).toBe(true)
      expect(canTransitionPayment(s, 'SUCCEEDED')).toBe(false)
    }
    expect(isFinalPaymentStatus('PENDING')).toBe(false)
    expect(isFinalPaymentStatus('SUCCEEDED')).toBe(false)
  })
})

describe('Успешный платёж YooKassa → заказ', () => {
  it('применим: платформенный заказ ждёт оплату', () => {
    expect(platformPaidAppliesToOrder(order())).toBe(true)
  })

  it('НЕ применим: заказ уже оплачен (защита от двойного зачисления)', () => {
    expect(platformPaidAppliesToOrder(order({ status: 'PAID', paymentStatus: 'PAID' }))).toBe(false)
    expect(platformPaidAppliesToOrder(order({ paymentStatus: 'PAID' }))).toBe(false)
  })

  it('НЕ применим: прямой маршрут — деньги мимо платформы', () => {
    expect(platformPaidAppliesToOrder(order({ paymentMethod: 'DIRECT_BANK' }))).toBe(false)
    expect(platformPaidAppliesToOrder(order({ paymentMethod: 'DIRECT_CASH' }))).toBe(false)
  })

  it('НЕ применим: заказ в производстве', () => {
    expect(platformPaidAppliesToOrder(order({ status: 'IN_PRODUCTION', paymentStatus: 'PAID' }))).toBe(false)
  })
})

describe('Отмена платежа провайдером', () => {
  it('касается только платежа, заказ остаётся ждущим оплату', () => {
    expect(platformCanceledAppliesToPaymentOnly(order())).toBe(true)
    expect(platformCanceledAppliesToPaymentOnly(order({ paymentStatus: 'PAID' }))).toBe(false)
    expect(platformCanceledAppliesToPaymentOnly(order({ paymentMethod: 'DIRECT_BANK' }))).toBe(false)
  })
})

describe('Прямые платежи: подтверждение кондитером', () => {
  it('применимо к прямому заказу, ждущему оплату', () => {
    expect(directConfirmAppliesToOrder(order({ paymentMethod: 'DIRECT_BANK' }))).toBe(true)
    expect(directConfirmAppliesToOrder(order({ paymentMethod: 'DIRECT_CASH' }))).toBe(true)
  })

  it('НЕ применимо к платформенному заказу — деньги платформы подтверждает webhook', () => {
    expect(directConfirmAppliesToOrder(order())).toBe(false)
  })

  it('НЕ применимо повторно (уже оплачено)', () => {
    expect(
      directConfirmAppliesToOrder(order({ paymentMethod: 'DIRECT_BANK', paymentStatus: 'PAID', status: 'PAID' }))
    ).toBe(false)
  })

  it('НЕ применимо после начала производства', () => {
    expect(
      directConfirmAppliesToOrder(order({ paymentMethod: 'DIRECT_BANK', status: 'ACCEPTED', paymentStatus: 'PAID' }))
    ).toBe(false)
  })
})

describe('Зеркалирование проводок для возврата', () => {
  it('полный возврат зеркалирует debit↔credit и остаётся сбалансированным', () => {
    // пример исходной проводки ORDER_PAYMENT: дебет покупатель, кредиты эскроу/комиссия/сбор
    const original: Array<{ accountCode: string; direction: 'debit' | 'credit'; amountKopecks: number }> = [
      { accountCode: 'BUYER_PAID', direction: 'debit', amountKopecks: 531600 },
      { accountCode: 'MASTER_ESCROW', direction: 'credit', amountKopecks: 478440 },
      { accountCode: 'PLATFORM_COMMISSION', direction: 'credit', amountKopecks: 53160 },
    ]
    const mirrored = mirrorLedgerLines(original)
    expect(mirrored).toHaveLength(3)
    expect(mirrored[0]).toEqual({ accountCode: 'BUYER_PAID', direction: 'credit', amountKopecks: 531600 })
    expect(mirrored[1]).toEqual({ accountCode: 'MASTER_ESCROW', direction: 'debit', amountKopecks: 478440 })
    expect(mirrored[2]).toEqual({ accountCode: 'PLATFORM_COMMISSION', direction: 'debit', amountKopecks: 53160 })
    const debits = mirrored.filter((l) => l.direction === 'debit').reduce((s, l) => s + l.amountKopecks, 0)
    const credits = mirrored.filter((l) => l.direction === 'credit').reduce((s, l) => s + l.amountKopecks, 0)
    expect(debits).toBe(credits)
  })

  it('несбалансированная исходная транзакция отклоняется', () => {
    expect(() =>
      mirrorLedgerLines([
        { accountCode: 'BUYER_PAID', direction: 'debit', amountKopecks: 100 },
        { accountCode: 'MASTER_ESCROW', direction: 'credit', amountKopecks: 50 },
      ])
    ).toThrow('не сбалансирована')
  })

  it('неположительные суммы отклоняются', () => {
    expect(() =>
      mirrorLedgerLines([
        { accountCode: 'BUYER_PAID', direction: 'debit', amountKopecks: 0 },
        { accountCode: 'MASTER_ESCROW', direction: 'credit', amountKopecks: 0 },
      ])
    ).toThrow('некорректная сумма')
  })
})

describe('Полный возврат платформенного платежа', () => {
  it('возможен до завершения заказа', () => {
    expect(platformRefundAppliesToOrder(order({ status: 'PAID', paymentStatus: 'PAID' }))).toBe(true)
    expect(platformRefundAppliesToOrder(order({ status: 'IN_PRODUCTION', paymentStatus: 'PAID' }))).toBe(true)
    expect(platformRefundAppliesToOrder(order({ status: 'HANDED_OVER', paymentStatus: 'PAID' }))).toBe(true)
  })

  it('невозможен после завершения (только через спор) и для прямых маршрутов', () => {
    expect(platformRefundAppliesToOrder(order({ status: 'COMPLETED', paymentStatus: 'PAID' }))).toBe(false)
    expect(platformRefundAppliesToOrder(order({ status: 'CANCELLED', paymentStatus: 'REFUNDED' }))).toBe(false)
    expect(platformRefundAppliesToOrder(order({ paymentMethod: 'DIRECT_BANK', status: 'PAID', paymentStatus: 'PAID' }))).toBe(false)
    expect(platformRefundAppliesToOrder(order({ status: 'PAID', paymentStatus: 'UNPAID' }))).toBe(false)
  })
})
