// Тесты чистой логики платёжных методов.
// Запуск: npx vitest run src/lib/payments

import { describe, expect, it } from 'vitest'

import {
  amountValueToKopecks,
  kopecksToAmountValue,
  resolveAvailableMethods,
  validateMethodForOrder,
} from './methods'

const settings = (over: Partial<Parameters<typeof resolveAvailableMethods>[0]> = {}) => ({
  platformPaymentsEnabled: true,
  directBankEnabled: true,
  directCashEnabled: false,
  ...over,
})

const confectioner = (over: Partial<Parameters<typeof resolveAvailableMethods>[1]> = {}) => ({
  acceptPlatform: true,
  acceptDirectBank: true,
  acceptDirectCash: false,
  hasBankDetails: true,
  ...over,
})

describe('Матрица доступности способов оплаты', () => {
  it('всё включено → доступны платформа и перевод, наличных нет', () => {
    const r = resolveAvailableMethods(settings(), confectioner())
    expect(r.available).toEqual({ PLATFORM: true, DIRECT_BANK: true, DIRECT_CASH: false })
    expect(r.defaultMethod).toBe('PLATFORM')
  })

  it('админ отключил платформу → кондитер не может её включить сам', () => {
    const r = resolveAvailableMethods(settings({ platformPaymentsEnabled: false }), confectioner())
    expect(r.available.PLATFORM).toBe(false)
    expect(r.reasons.PLATFORM).toContain('администратором')
    expect(r.defaultMethod).toBe('DIRECT_BANK')
  })

  it('админ отключил перевод → кондитер не может его включить сам', () => {
    const r = resolveAvailableMethods(settings({ directBankEnabled: false }), confectioner())
    expect(r.available.DIRECT_BANK).toBe(false)
  })

  it('кондитер выключил платформу при включённой глобально', () => {
    const r = resolveAvailableMethods(settings(), confectioner({ acceptPlatform: false }))
    expect(r.available.PLATFORM).toBe(false)
    expect(r.available.DIRECT_BANK).toBe(true)
  })

  it('без реквизитов банковский перевод недоступен', () => {
    const r = resolveAvailableMethods(settings(), confectioner({ hasBankDetails: false }))
    expect(r.available.DIRECT_BANK).toBe(false)
    expect(r.reasons.DIRECT_BANK).toContain('реквизит')
  })

  it('наличные: только если включены и админом, и кондитером', () => {
    expect(resolveAvailableMethods(settings({ directCashEnabled: true }), confectioner({ acceptDirectCash: true })).available.DIRECT_CASH).toBe(true)
    expect(resolveAvailableMethods(settings({ directCashEnabled: true }), confectioner()).available.DIRECT_CASH).toBe(false)
    expect(resolveAvailableMethods(settings(), confectioner({ acceptDirectCash: true })).available.DIRECT_CASH).toBe(false)
  })

  it('всё отключено → defaultMethod null', () => {
    const r = resolveAvailableMethods(
      settings({ platformPaymentsEnabled: false, directBankEnabled: false }),
      confectioner({ acceptPlatform: false, acceptDirectBank: false })
    )
    expect(r.defaultMethod).toBeNull()
  })
})

describe('validateMethodForOrder', () => {
  const full = resolveAvailableMethods(settings(), confectioner())

  it('доступный способ проходит', () => {
    expect(validateMethodForOrder('PLATFORM', full)).toEqual({ ok: true, reason: null })
    expect(validateMethodForOrder('DIRECT_BANK', full)).toEqual({ ok: true, reason: null })
  })

  it('недоступный способ отклоняется с причиной', () => {
    const cash = resolveAvailableMethods(settings({ directCashEnabled: true }), confectioner({ acceptDirectCash: true }))
    const withoutBank = resolveAvailableMethods(settings(), confectioner({ hasBankDetails: false }))
    expect(validateMethodForOrder('DIRECT_CASH', full).ok).toBe(false)
    expect(validateMethodForOrder('DIRECT_BANK', withoutBank).reason).toContain('реквизит')
    expect(validateMethodForOrder('DIRECT_CASH', cash).ok).toBe(true)
  })

  it('неизвестный способ отклоняется', () => {
    expect(validateMethodForOrder('BITCOIN' as 'PLATFORM', full).ok).toBe(false)
  })
})

describe('Суммы: копейки ↔ YooKassa value', () => {
  it('копейки → строка с двумя знаками', () => {
    expect(kopecksToAmountValue(531600)).toBe('5316.00')
    expect(kopecksToAmountValue(1)).toBe('0.01')
    expect(kopecksToAmountValue(123_450)).toBe('1234.50')
  })

  it('округляет дробные копейки и отклоняет неположительные', () => {
    expect(kopecksToAmountValue(999.6)).toBe('10.00')
    expect(() => kopecksToAmountValue(0)).toThrow()
    expect(() => kopecksToAmountValue(-5)).toThrow()
  })

  it('строка провайдера → копейки без float-хвостов', () => {
    expect(amountValueToKopecks('5316.00')).toBe(531600)
    expect(amountValueToKopecks('0.01')).toBe(1)
    expect(amountValueToKopecks('1234.5')).toBe(123450)
    expect(amountValueToKopecks('1000')).toBe(100000)
    expect(() => amountValueToKopecks('12.345')).toThrow()
    expect(() => amountValueToKopecks('abc')).toThrow()
  })

  it('конверсия обратима', () => {
    for (const k of [1, 50_000, 531_600, 15_000_000]) {
      expect(amountValueToKopecks(kopecksToAmountValue(k))).toBe(k)
    }
  })
})
