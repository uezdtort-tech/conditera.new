// Тесты формул финансовой модели (docs/domain/financial-model.md).
// Числовые примеры из документа ОБЯЗАНЫ совпадать с этими кейсами.
// Запуск: bunx vitest run src/lib/finance

import { describe, expect, it } from 'vitest'

import { calcCampaignCost } from './ads'
import {
  calcCommission,
  calcRecipeCommission,
  effectiveCommissionRate,
} from './commission'
import { escrowTimeline, isAutoConfirmDue } from './escrow'
import {
  ALL_SCENARIOS,
  assertScenarioBalanced,
  exampleAdCampaign,
  exampleEscrowTimeline,
  examplePayoutAvailability,
  scenarioB2BOrder,
  scenarioCakeWithPromo,
  scenarioCertificateStack,
  scenarioFullRefund,
  scenarioPartialRefundAfterProduction,
  scenarioRecipeSale,
} from './examples'
import { holdReleaseDate, nextPayoutWindow, payoutAvailability } from './payouts'
import { applyPromoStack } from './promos'
import { calcRefundAmounts, resolveRefundPolicy } from './refunds'

const HOUR_MS = 3_600_000

describe('commission: эффективная ставка', () => {
  it('BASIC × CAKE, B2C = 12%', () => {
    expect(effectiveCommissionRate('BASIC', 'CAKE', 'B2C')).toBeCloseTo(0.12)
  })
  it('ADVANCED × SETS, B2B = 10% × 0.95 − 2п.п. = 7.5%', () => {
    expect(effectiveCommissionRate('ADVANCED', 'SETS', 'B2B')).toBeCloseTo(0.075)
  })
  it('TOP × SWEET_TABLE, B2C = 8% × 0.85 = 6.8%', () => {
    expect(effectiveCommissionRate('TOP', 'SWEET_TABLE', 'B2C')).toBeCloseTo(0.068)
  })
  it('ставка не может уйти в минус', () => {
    expect(effectiveCommissionRate('TOP', 'SWEET_TABLE', 'B2B')).toBeGreaterThanOrEqual(0)
  })
})

describe('commission: минимальная комиссия', () => {
  it('малый заказ: floor 50 ₽', () => {
    const c = calcCommission({ itemsTotalKopecks: 30_000, tariff: 'BASIC', category: 'CAKE', segment: 'B2C' })
    expect(c.commissionKopecks).toBe(5_000)
    expect(c.minCommissionApplied).toBe(true)
  })
  it('B2B floor 300 ₽', () => {
    const c = calcCommission({ itemsTotalKopecks: 200_000, tariff: 'TOP', category: 'SWEET_TABLE', segment: 'B2B' })
    expect(c.commissionKopecks).toBe(30_000)
    expect(c.minCommissionApplied).toBe(true)
  })
  it('отказ при скидке больше суммы', () => {
    expect(() =>
      calcCommission({ itemsTotalKopecks: 100, discountKopecks: 200, tariff: 'BASIC', category: 'CAKE', segment: 'B2C' })
    ).toThrow()
  })
})

describe('пример 1: торт 5000 ₽ с промокодом 500 ₽', () => {
  const c = calcCommission({ itemsTotalKopecks: 500_000, discountKopecks: 50_000, tariff: 'BASIC', category: 'CAKE', segment: 'B2C' })
  it('payable 4500 ₽, комиссия 540 ₽, сервисный сбор 135 ₽', () => {
    expect(c.payableKopecks).toBe(450_000)
    expect(c.commissionKopecks).toBe(54_000)
    expect(c.serviceFeeKopecks).toBe(13_500)
  })
  it('промо-сплит: платформа 250 ₽, кондитер 250 ₽', () => {
    expect(c.platformPromoShareKopecks).toBe(25_000)
    expect(c.confectionerPromoShareKopecks).toBe(25_000)
  })
  it('выплата кондитеру 4210 ₽', () => {
    expect(c.masterPayoutKopecks).toBe(421_000)
  })
  it('сценарий сбалансирован; платформа чистыми 290 ₽, кондитер 4510 ₽, покупатель 4935 ₽', () => {
    const s = scenarioCakeWithPromo()
    expect(assertScenarioBalanced(s)).toBe(true)
    expect(s.balances.PLATFORM_COMMISSION).toBe(29_000) // 540 − 250
    expect(s.balances.SERVICE_FEE).toBe(13_500)
    expect(s.balances.EXTERNAL_PAYOUT).toBe(451_000) // 4210 + 300 доставка
    const buyerPaid = s.rows.filter((r) => r.accountCode === 'BUYER_PAID' && r.direction === 'debit')
    const totalDebit = buyerPaid.reduce((a, r) => a + r.amountKopecks, 0)
    expect(totalDebit).toBe(493_500) // 4500 + 135 + 300
  })
})

describe('пример 2: B2B-заказ 50 000 ₽', () => {
  const c = calcCommission({ itemsTotalKopecks: 5_000_000, tariff: 'ADVANCED', category: 'SETS', segment: 'B2B' })
  it('ставка 7.5%, комиссия 3750 ₽, сбор 500 ₽', () => {
    expect(c.commissionRate).toBeCloseTo(0.075)
    expect(c.commissionKopecks).toBe(375_000)
    expect(c.serviceFeeKopecks).toBe(50_000)
  })
  it('выплата кондитеру 46 550 ₽ (товар − комиссия + доставка)', () => {
    expect(c.masterPayoutKopecks).toBe(4_625_000)
    const s = scenarioB2BOrder()
    expect(assertScenarioBalanced(s)).toBe(true)
    expect(s.balances.EXTERNAL_PAYOUT).toBeUndefined()
    expect(s.balances.MASTER_BALANCE).toBe(4_655_000) // 46250 + 300
  })
})

describe('пример 3: частичный возврат после производства', () => {
  const policy = resolveRefundPolicy('IN_PRODUCTION', 'QUALITY_DEFECT', 'BUYER')
  it('матрица: частичный разрешён, сервисный сбор не возвращается, комиссия RECALC', () => {
    expect(policy.allowPartial).toBe(true)
    expect(policy.allowFull).toBe(false)
    expect(policy.serviceFeeRefundable).toBe(false)
    expect(policy.commissionMode).toBe('RECALC')
  })
  it('возврат: комиссия пересчитана 600→360 ₽, покупателю 2240 ₽', () => {
    const r = calcRefundAmounts({
      itemsTotalKopecks: 500_000,
      commissionKopecks: 60_000,
      serviceFeeKopecks: 15_000,
      deliveryFeeKopecks: 30_000,
      commissionRate: 0.12,
      minCommissionKopecks: 5_000,
      refundItemsKopecks: 200_000,
      fullRefund: false,
      commissionMode: 'RECALC',
    })
    expect(r.commissionRefundKopecks).toBe(24_000)
    expect(r.buyerRefundKopecks).toBe(224_000)
    expect(r.fromEscrowKopecks).toBe(200_000)
  })
  it('сценарий сбалансирован; остаток эскроу 2700 ₽ → баланс кондитера', () => {
    const s = scenarioPartialRefundAfterProduction()
    expect(assertScenarioBalanced(s)).toBe(true)
    expect(s.balances.MASTER_BALANCE).toBe(270_000)
    expect(s.balances.PLATFORM_COMMISSION).toBe(36_000) // 600 − 240
    expect(s.balances.SERVICE_FEE).toBe(15_000) // удержан
  })
})

describe('пример 4: сертификат + промокод + баллы', () => {
  const stack = applyPromoStack({
    itemsTotalKopecks: 500_000,
    promoPercent: 10,
    loyaltyPointsKopecks: 45_000,
    giftCertificateKopecks: 100_000,
  })
  it('стек: промо 500 ₽ → payable 4500 ₽; баллы 450 ₽; сертификат 1000 ₽; кэш 3050 ₽', () => {
    expect(stack.promoDiscountKopecks).toBe(50_000)
    expect(stack.payableKopecks).toBe(450_000)
    expect(stack.loyaltyPointsUsedKopecks).toBe(45_000)
    expect(stack.giftCertificateUsedKopecks).toBe(100_000)
    expect(stack.cashDueKopecks).toBe(305_000)
  })
  it('комиссия от payable 4500 ₽ = 540 ₽; баллы и сертификат базу не уменьшают', () => {
    const c = calcCommission({ itemsTotalKopecks: 500_000, discountKopecks: stack.promoDiscountKopecks, tariff: 'BASIC', category: 'CAKE', segment: 'B2C' })
    expect(c.commissionKopecks).toBe(54_000)
  })
  it('сценарий сбалансирован: дебет 3485+450+1000 = кредит 4260+540+135', () => {
    const s = scenarioCertificateStack()
    expect(assertScenarioBalanced(s)).toBe(true)
    expect(s.balances.MASTER_ESCROW).toBe(0) // эскроу закрыт после T3
    expect(s.balances.MASTER_BALANCE).toBe(451_000)
    expect(s.balances.PLATFORM_COMMISSION).toBe(29_000)
    expect(s.balances.LOYALTY_LIABILITY).toBe(-45_000) // обязательство погашено
    expect(s.balances.GIFT_CERT_LIABILITY).toBe(-100_000)
  })
  it('лимит баллов 30% соблюдается', () => {
    const clamped = applyPromoStack({ itemsTotalKopecks: 500_000, loyaltyPointsKopecks: 300_000 })
    expect(clamped.loyaltyPointsUsedKopecks).toBe(150_000)
  })
})

describe('пример 5: полный возврат после передачи (вина кондитера)', () => {
  it('матрица HANDED_OVER + CONFECTIONER_FAULT: полный возврат, сбор возвращается', () => {
    const policy = resolveRefundPolicy('HANDED_OVER', 'CONFECTIONER_FAULT', 'ADMIN')
    expect(policy.allowFull).toBe(true)
    expect(policy.serviceFeeRefundable).toBe(true)
    expect(policy.commissionMode).toBe('FULL_RETURN')
  })
  it('покупателю возвращается вся сумма 5450 ₽, все счета обнуляются', () => {
    const s = scenarioFullRefund()
    expect(assertScenarioBalanced(s)).toBe(true)
    expect(s.balances.BUYER_PAID).toBe(0)
    expect(s.balances.MASTER_ESCROW).toBe(0)
    expect(s.balances.PLATFORM_COMMISSION).toBe(0)
    expect(s.balances.SERVICE_FEE).toBe(0)
  })
  it('отмена до оплаты не двигает деньги', () => {
    const policy = resolveRefundPolicy('AWAITING_PAYMENT', 'BUYER_CHANGE_OF_MIND', 'BUYER')
    expect(policy.allowFull).toBe(false)
    expect(policy.allowPartial).toBe(false)
  })
})

describe('пример 6: покупка рецепта 599 ₽', () => {
  const rc = calcRecipeCommission(59_900)
  it('комиссия 20% от 599 ₽ = 119,80 ₽ (≥ floor 20 ₽), автору 479,20 ₽', () => {
    expect(rc.commissionKopecks).toBe(11_980)
    expect(rc.authorPayoutKopecks).toBe(47_920)
  })
  it('floor рецепта 20 ₽ на дешёвых рецептах', () => {
    const small = calcRecipeCommission(5_000)
    expect(small.commissionKopecks).toBe(2_000)
    expect(small.authorPayoutKopecks).toBe(3_000)
  })
  it('сценарий сбалансирован', () => {
    const s = scenarioRecipeSale()
    expect(assertScenarioBalanced(s)).toBe(true)
    expect(s.balances.PLATFORM_COMMISSION).toBe(11_980)
    expect(s.balances.MASTER_BALANCE).toBe(47_920)
    expect(s.balances.AUTHOR_ESCROW).toBe(0)
  })
})

describe('эскроу: таймлайны', () => {
  it('автоподтверждение = handedOver + 48ч; окно претензии 24ч', () => {
    const paidAt = new Date('2025-06-01T10:00:00Z')
    const handedOverAt = new Date(paidAt.getTime() + 72 * HOUR_MS)
    const t = escrowTimeline({ paidAt, handedOverAt, completedAt: null })
    expect(t.inEscrow).toBe(true)
    expect(t.autoConfirmAt?.getTime()).toBe(handedOverAt.getTime() + 48 * HOUR_MS)
    expect(t.qualityClaimWindowEndsAt?.getTime()).toBe(handedOverAt.getTime() + 24 * HOUR_MS)
  })
  it('isAutoConfirmDue: true ровно через 48ч', () => {
    const handedOverAt = new Date('2025-06-04T10:00:00Z')
    expect(isAutoConfirmDue(handedOverAt, new Date(handedOverAt.getTime() + 48 * HOUR_MS))).toBe(true)
    expect(isAutoConfirmDue(handedOverAt, new Date(handedOverAt.getTime() + 47 * HOUR_MS))).toBe(false)
  })
})

describe('выплаты: холд и минимум', () => {
  it('холд вышел (30ч > 24ч) → вся сумма доступна', () => {
    const completedAt = new Date('2025-06-10T12:00:00Z')
    const a = payoutAvailability({
      balanceKopecks: 150_000,
      inHoldKopecks: 47_000,
      earliestHoldReleaseAt: new Date(completedAt.getTime() + 24 * HOUR_MS),
      now: new Date(completedAt.getTime() + 30 * HOUR_MS),
    })
    expect(a.availableKopecks).toBe(150_000)
    expect(a.allowed).toBe(true)
  })
  it('грань холда: ровно в момент release средства доступны', () => {
    const a = payoutAvailability({
      balanceKopecks: 150_000,
      inHoldKopecks: 47_000,
      earliestHoldReleaseAt: new Date('2025-06-10T12:00:00Z'),
      now: new Date('2025-06-10T12:00:00Z'),
    })
    expect(a.availableKopecks).toBe(150_000) // now == release → холд снят
    expect(a.allowed).toBe(true)
  })
  it('меньше минимальной выплаты → отказ MIN_AMOUNT', () => {
    const a = payoutAvailability({ balanceKopecks: 50_000, inHoldKopecks: 0, earliestHoldReleaseAt: null, now: new Date() })
    expect(a.allowed).toBe(false)
    expect(a.reason).toBe('MIN_AMOUNT')
  })
  it('holdReleaseDate = completedAt + 24ч', () => {
    const completedAt = new Date('2025-06-10T12:00:00Z')
    expect(holdReleaseDate(completedAt).getTime()).toBe(completedAt.getTime() + 24 * HOUR_MS)
  })
  it('nextPayoutWindow возвращает пн или чт 10:00 UTC', () => {
    const now = new Date('2025-06-10T12:00:00Z') // вторник
    const next = nextPayoutWindow(now)
    expect([1, 4]).toContain(next.getUTCDay())
    expect(next.getUTCHours()).toBe(10)
    expect(next.getTime()).toBeGreaterThan(now.getTime())
  })
})

describe('реклама: прайс размещений', () => {
  it('CATALOG_TOP 3 дня = 4500 ₽', () => {
    expect(calcCampaignCost({ placement: 'CATALOG_TOP', units: 3 }).costKopecks).toBe(450_000)
  })
  it('CPM 15 400 показов = 16 блоков × 50 ₽ = 800 ₽', () => {
    expect(exampleAdCampaign().costKopecks).toBe(80_000)
  })
  it('CPM без показов → ошибка', () => {
    expect(() => calcCampaignCost({ placement: 'CPM_SLOT' })).toThrow()
  })
})

describe('инвариант: все сценарии сбалансированы', () => {
  it('каждый из 6 сценариев сходится по двойной записи', () => {
    for (const s of ALL_SCENARIOS) {
      expect(assertScenarioBalanced(s), `сценарий ${s.id} не сбалансирован`).toBe(true)
    }
  })
})

describe('пример эскроу-таймлайна и выплат для документа', () => {
  it('таймлайн из документа: средства в эскроу до автоподтверждения', () => {
    const t = exampleEscrowTimeline()
    expect(t.inEscrow).toBe(true)
    expect(t.released).toBe(false)
  })
  it('выплата из документа: доступно 1030 ₽ из 1500 ₽', () => {
    const a = examplePayoutAvailability()
    expect(a.availableKopecks).toBe(103_000)
    expect(a.allowed).toBe(true)
  })
})
