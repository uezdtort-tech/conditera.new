// Тесты числовой финансовой модели (docs/domain/financial-plan.md).
// Числовые примеры из документа ОБЯЗАНЫ совпадать с этими кейсами.
// Запуск: bunx vitest run src/lib/finance/plan.test.ts

import { describe, expect, it } from 'vitest'

import {
  PLAN,
  QUARTERLY_RAMP,
  blendedCommissionRate,
  breakeven,
  buyerUnitEconomics,
  ebitdaAt,
  monthEconomics,
  orderUnitEconomics,
  payingShareAt,
  pnl24,
  scenarioM24,
  subscriptionArpuKopecks,
} from './plan'

describe('ставки: смешанная комиссия и ARPU', () => {
  it('смешанная ставка = 0.45×12% + 0.40×10% + 0.15×8% = 10.6% до множителей', () => {
    // база до категории/B2B: 0.106 × 0.95 − 0.05×0.02 = 0.0997
    expect(blendedCommissionRate()).toBeCloseTo(0.0997, 10)
  })
  it('ARPU платной подписки = 0.8×990 + 0.2×2990 = 1390 ₽', () => {
    expect(subscriptionArpuKopecks()).toBe(139_000)
  })
  it('доля платящих: 8% → 25% линейно по кварталам', () => {
    expect(payingShareAt(0)).toBeCloseTo(0.08, 10)
    expect(payingShareAt(7)).toBeCloseTo(0.25, 10)
    expect(payingShareAt(4)).toBeCloseTo(0.08 + (0.25 - 0.08) * (4 / 7), 10)
  })
})

describe('юнит-экономика заказа (AOV 3 000 ₽)', () => {
  const ue = orderUnitEconomics(300_000)
  it('комиссия 290,13 ₽; сервисный сбор 87,30 ₽; net revenue 377,43 ₽', () => {
    expect(ue.commissionKopecks).toBe(29_013)
    expect(ue.serviceFeeKopecks).toBe(8_730)
    expect(ue.netRevenueKopecks).toBe(37_743)
  })
  it('налог УСН 22,65 ₽; операционная 85,50 ₽; чарджбэк 6 ₽; лояльность 4,50 ₽; доставка +30 ₽', () => {
    expect(ue.taxKopecks).toBe(2_265)
    expect(ue.opsKopecks).toBe(8_550)
    expect(ue.chargebackKopecks).toBe(600)
    expect(ue.loyaltyKopecks).toBe(450)
    expect(ue.deliveryMarginKopecks).toBe(3_000)
  })
  it('вклад заказа 288,78 ₽', () => {
    expect(ue.contributionKopecks).toBe(28_878)
  })
  it('нулевой или отрицательный AOV → ошибка', () => {
    expect(() => orderUnitEconomics(0)).toThrow()
  })
})

describe('экономика покупателя (LTV/CAC)', () => {
  const b = buyerUnitEconomics()
  it('LTV = 288,78 ₽ × 4.2 = 1 212,88 ₽; LTV/CAC ≈ 3.47; payback ≈ 1.2 заказа', () => {
    expect(b.ltvKopecks).toBe(121_288)
    expect(b.ltvToCac).toBeCloseTo(3.465, 2)
    expect(b.paybackOrders).toBeCloseTo(1.212, 2)
  })
  it('порог здоровья выполнен: LTV/CAC ≥ 3 и payback ≤ 2 заказа', () => {
    expect(b.healthy).toBe(true)
  })
})

describe('месячная экономика: якорные кварталы', () => {
  it('Q1: 220 заказов, GMV 616 000 ₽, EBITDA −310 077,08 ₽/мес', () => {
    const q = monthEconomics({
      confectionersAvg: QUARTERLY_RAMP[0].confectionersAvg,
      confectionersEom: QUARTERLY_RAMP[0].confectionersEom,
      ordersPerConfectioner: QUARTERLY_RAMP[0].ordersPerConfectioner,
      aovKopecks: QUARTERLY_RAMP[0].aovKopecks,
      payingShare: payingShareAt(0),
      infraKopecks: PLAN.infraByQuarterKopecks[0],
      staffFixedKopecks: PLAN.staffFixedByQuarterKopecks[0],
      marketingDemandKopecks: PLAN.marketingDemandByQuarterKopecks[0],
      marketingSupplyKopecks: PLAN.marketingSupplyByQuarterKopecks[0],
      legalKopecks: PLAN.legalByQuarterKopecks[0],
    })
    expect(q.ordersPerMonth).toBe(220)
    expect(q.gmvKopecks).toBe(61_600_000)
    expect(q.commissionKopecks).toBe(5_957_274)
    expect(q.serviceFeeKopecks).toBe(1_792_560)
    expect(q.subscriptionsKopecks).toBe(889_600)
    expect(q.netRevenueKopecks).toBe(9_669_034)
    expect(q.peopleKopecks).toBe(12_881_000) // 110 тыс фикс + 220×85,5 ₽
    expect(q.ebitdaKopecks).toBe(-31_007_708)
  })
  it('Q8: 11 100 заказов, GMV 33.3 млн ₽, EBITDA +1 724 285,32 ₽/мес', () => {
    const p = pnl24()
    const q = p.quarters[7]
    expect(q.ordersPerMonth).toBe(11_100)
    expect(q.gmvKopecks).toBe(3_330_000_000)
    expect(q.netRevenueKopecks).toBe(513_923_970)
    expect(q.ebitdaKopecks).toBe(172_428_532)
  })
})

describe('P&L 24 месяца: breakeven и кассовый разрыв', () => {
  const p = pnl24()
  it('операционный breakeven — Q5 (месяцы 13–15)', () => {
    expect(p.breakevenQuarterIndex).toBe(4)
    // Q4 ещё в минусе, Q5 — в плюсе
    expect(p.quarters[3].ebitdaKopecks).toBeLessThan(0)
    expect(p.quarters[4].ebitdaKopecks).toBeGreaterThan(0)
  })
  it('накопленный плюс — Q7 (месяцы 19–21)', () => {
    expect(p.cashPositiveQuarterIndex).toBe(6)
    expect(p.quarters[6].cumulativeEbitdaKopecks).toBe(173_999_229)
    expect(p.quarters[7].cumulativeEbitdaKopecks).toBe(691_284_825)
  })
  it('пик кассового разрыва ≈ 3.50 млн ₽ на границе Q4/Q5', () => {
    expect(p.peakCashGapKopecks).toBe(349_728_489)
  })
  it('EBITDA по кварталам монотонно растёт с Q4', () => {
    for (let i = 4; i < p.quarters.length; i++) {
      expect(p.quarters[i].ebitdaKopecks).toBeGreaterThan(
        p.quarters[i - 1].ebitdaKopecks
      )
    }
  })
})

describe('breakeven-объём', () => {
  const be = breakeven()
  it('фикс 1.057 млн ₽/мес; вклад после CAC 205,45 ₽; 5 145 заказов ≈ GMV 15.4 млн ₽', () => {
    expect(be.fixedCostsKopecks).toBe(105_700_000)
    expect(be.contributionAfterCacKopecks).toBe(20_545)
    expect(be.ordersPerMonth).toBe(5_145)
    expect(be.gmvKopecks).toBe(1_543_500_000)
  })
})

describe('сценарии M24', () => {
  it('консервативный: GMV 8.96 млн ₽, EBITDA ≈ −81,2 тыс ₽/мес', () => {
    const s = scenarioM24('conservative')
    expect(s.ordersPerMonth).toBe(3_200)
    expect(s.gmvKopecks).toBe(896_000_000)
    expect(s.ebitdaKopecks).toBe(-8_117_588)
  })
  it('базовый: EBITDA ≈ +1 694,9 тыс ₽/мес', () => {
    expect(scenarioM24('base').ebitdaKopecks).toBe(169_488_682)
  })
  it('оптимистичный: GMV 96 млн ₽, EBITDA ≈ +7 139,4 тыс ₽/мес', () => {
    const s = scenarioM24('optimistic')
    expect(s.gmvKopecks).toBe(9_600_000_000)
    expect(s.ebitdaKopecks).toBe(713_939_416)
  })
})

describe('чувствительность EBITDA M24 (матрица «заказы × ставка»)', () => {
  const base = {
    aovKopecks: 300_000,
    confectioners: 1110,
    payingShare: 0.25,
    infraKopecks: 42_000_000,
    staffFixedKopecks: 42_000_000,
    marketingDemandKopecks: 98_400_000,
    marketingSupplyKopecks: 12_700_000,
    legalKopecks: 9_000_000,
  }
  const at = (ordersPerConfectioner: number, rate: number) =>
    ebitdaAt({
      ...base,
      ordersPerMonth: Math.round(1110 * ordersPerConfectioner),
      commissionRate: rate,
    })
  it('якорные значения матрицы', () => {
    expect(at(10, 0.09)).toBe(140_036_630)
    expect(at(10, 0.1)).toBe(170_399_570)
    expect(at(10, 0.11)).toBe(200_762_510)
    expect(at(8, 0.09)).toBe(78_460_934)
    expect(at(12, 0.11)).toBe(274_483_382)
  })
  it('EBITDA растёт по обоим осям матрицы', () => {
    for (const rate of [0.09, 0.1, 0.11]) {
      expect(at(10, rate)).toBeGreaterThan(at(8, rate))
      expect(at(12, rate)).toBeGreaterThan(at(10, rate))
    }
    for (const opc of [8, 10, 12]) {
      expect(at(opc, 0.1)).toBeGreaterThan(at(opc, 0.09))
      expect(at(opc, 0.11)).toBeGreaterThan(at(opc, 0.1))
    }
  })
})

describe('согласованность плана с расчётной сеткой', () => {
  it('микс тарифов покрывает 100% и опирается на канонические ставки', () => {
    const mix = PLAN.tariffMix
    const total = mix.BASIC + mix.ADVANCED + mix.TOP
    expect(total).toBeCloseTo(1, 10)
  })
  it('рамп: 8 кварталов, кондитеры растут, AOV не падает', () => {
    expect(QUARTERLY_RAMP).toHaveLength(8)
    for (let i = 1; i < QUARTERLY_RAMP.length; i++) {
      expect(QUARTERLY_RAMP[i].confectionersAvg).toBeGreaterThan(
        QUARTERLY_RAMP[i - 1].confectionersAvg
      )
      expect(QUARTERLY_RAMP[i].aovKopecks).toBeGreaterThanOrEqual(
        QUARTERLY_RAMP[i - 1].aovKopecks
      )
    }
  })
  it('массивы затрат плана имеют длину 8 кварталов', () => {
    expect(PLAN.infraByQuarterKopecks).toHaveLength(8)
    expect(PLAN.staffFixedByQuarterKopecks).toHaveLength(8)
    expect(PLAN.marketingDemandByQuarterKopecks).toHaveLength(8)
    expect(PLAN.marketingSupplyByQuarterKopecks).toHaveLength(8)
    expect(PLAN.legalByQuarterKopecks).toHaveLength(8)
  })
})
