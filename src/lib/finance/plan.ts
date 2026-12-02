// Числовая финансовая модель (бизнес-план 24 месяцев) как исполняемый код.
// Источник: docs/domain/financial-plan.md (допущения §1, P&L §5, сценарии §6).
// Все денежные значения — КОПЕЙКИ/мес; количество заказов/кондитеров — штуки.
// Чистые функции: без БД, без времени, без побочных эффектов; покрыты тестами
// plan.test.ts — документ и код не могут разойтись.
//
// Правила пересчёта: изменение любого допущения в PLAN / QUARTERLY_RAMP требует
// пересчёта таблиц в financial-plan.md (§5–§8) и обновления тестов.

import {
  B2B_COMMISSION_DISCOUNT_PP,
  SERVICE_FEE_RATE,
  TARIFF_MONTHLY_FEE_KOPECKS,
  TARIFF_RATES,
  type Tariff,
} from './config'

// ---------- 1. Реестр допущений (financial-plan.md §1) ----------

export const PLAN = {
  /** Доля возвратов от GMV (цель ≤ 3%) */
  refundRate: 0.03,
  /** Резерв на чарджбэки, доля GMV */
  chargebackRate: 0.002,
  /** Сквозная стоимость лояльности (погашение баллов), доля GMV */
  loyaltyCostRate: 0.0015,
  /** Операционная переменная на заказ (модерация/поддержка), копейки */
  opsPerOrderKopecks: 8_550, // 85.5 ₽
  /** Доля заказов с платформенной доставкой */
  deliveryShare: 0.6,
  /** Маржа платформы с одной платформенной доставки, копейки */
  deliveryMarginKopecks: 5_000, // 50 ₽
  /** CAC покупателя, копейки */
  buyerCacKopecks: 35_000, // 350 ₽
  /** Заказов за жизнь покупателя (survival-модель) */
  buyerLifetimeOrders: 4.2,
  /** Налог платформы: УСН «Доходы» 6% от net revenue */
  taxRateUsn: 0.06,
  /** Выручка «реклама и продвижение», доля GMV */
  adsRevenueShare: 0.006,
  /** Доля GMV в B2B-сегменте (влияет на смешанную ставку через скидку 2 п.п.) */
  b2bGmvShare: 0.05,
  /** Средний множитель категории (взвешенный по миксу продаж) */
  avgCategoryMultiplier: 0.95,
  /** Микс тарифов у активных кондитеров (целевой, M24) */
  tariffMix: { BASIC: 0.45, ADVANCED: 0.4, TOP: 0.15 } as Record<Tariff, number>,
  /** Микс платных подписок: доля ADVANCED / TOP среди платящих */
  payingTariffMix: { ADVANCED: 0.8, TOP: 0.2 } as Record<
    Exclude<Tariff, 'BASIC'>,
    number
  >,
  /** Доля платящих (подписных) кондитеров: старт → зрелость, линейно по кварталам */
  payingShareStart: 0.08,
  payingShareMature: 0.25,
  /** Фиксированный ФОТ по кварталам (без переменной модерации), копейки/мес */
  staffFixedByQuarterKopecks: [
    11_000_000, 15_000_000, 20_000_000, 30_000_000,
    42_000_000, 42_000_000, 42_000_000, 42_000_000,
  ],
  /** Инфраструктура + коммуникации + AI по кварталам, копейки/мес */
  infraByQuarterKopecks: [
    12_000_000, 14_000_000, 17_000_000, 21_000_000,
    25_000_000, 30_000_000, 36_000_000, 42_000_000,
  ],
  /** Маркетинг спроса по кварталам, копейки/мес */
  marketingDemandByQuarterKopecks: [
    7_000_000, 18_500_000, 39_500_000, 65_500_000,
    72_000_000, 93_000_000, 106_400_000, 98_400_000,
  ],
  /** Маркетинг предложения по кварталам, копейки/мес */
  marketingSupplyByQuarterKopecks: [
    2_000_000, 4_100_000, 6_200_000, 7_700_000,
    8_000_000, 12_100_000, 11_300_000, 12_700_000,
  ],
  /** Юристы/бухгалтерия по кварталам, копейки/мес */
  legalByQuarterKopecks: [
    6_000_000, 6_000_000, 6_000_000, 9_000_000,
    9_000_000, 9_000_000, 9_000_000, 9_000_000,
  ],
} as const

/** Рамп предложения/спроса по кварталам (financial-plan.md §5) */
export interface RampRow {
  label: string
  /** Активные кондитеры, среднее за квартал */
  confectionersAvg: number
  /** Активные кондитеры, конец квартала (для подписок) */
  confectionersEom: number
  /** Заказов на кондитера в месяц */
  ordersPerConfectioner: number
  /** Средний чек, копейки */
  aovKopecks: number
}

export const QUARTERLY_RAMP: RampRow[] = [
  { label: 'Q1', confectionersAvg: 55, confectionersEom: 80, ordersPerConfectioner: 4.0, aovKopecks: 280_000 },
  { label: 'Q2', confectionersAvg: 130, confectionersEom: 180, ordersPerConfectioner: 5.5, aovKopecks: 280_000 },
  { label: 'Q3', confectionersAvg: 250, confectionersEom: 320, ordersPerConfectioner: 7.0, aovKopecks: 300_000 },
  { label: 'Q4', confectionersAvg: 400, confectionersEom: 480, ordersPerConfectioner: 8.5, aovKopecks: 300_000 },
  { label: 'Q5', confectionersAvg: 550, confectionersEom: 620, ordersPerConfectioner: 9.2, aovKopecks: 300_000 },
  { label: 'Q6', confectionersAvg: 735, confectionersEom: 850, ordersPerConfectioner: 9.7, aovKopecks: 300_000 },
  { label: 'Q7', confectionersAvg: 935, confectionersEom: 1020, ordersPerConfectioner: 10.0, aovKopecks: 300_000 },
  { label: 'Q8', confectionersAvg: 1110, confectionersEom: 1200, ordersPerConfectioner: 10.0, aovKopecks: 300_000 },
]

// ---------- 2. Ставки: смешанная комиссия и ARPU подписок ----------

/**
 * Смешанная ставка комиссии от товарной базы:
 * Σ(микс тарифа × ставка) × средний множитель категории − доля B2B × скидка B2B.
 */
export function blendedCommissionRate(
  tariffMix: Record<Tariff, number> = PLAN.tariffMix,
  avgCategoryMultiplier: number = PLAN.avgCategoryMultiplier,
  b2bGmvShare: number = PLAN.b2bGmvShare
): number {
  const base = (Object.keys(tariffMix) as Tariff[]).reduce(
    (sum, t) => sum + (tariffMix[t] ?? 0) * TARIFF_RATES[t],
    0
  )
  return Math.max(
    0,
    base * avgCategoryMultiplier - b2bGmvShare * B2B_COMMISSION_DISCOUNT_PP
  )
}

/** ARPU платной подписки: микс ADVANCED/TOP среди платящих, копейки/мес */
export function subscriptionArpuKopecks(
  payingTariffMix: Record<'ADVANCED' | 'TOP', number> = PLAN.payingTariffMix
): number {
  return Math.round(
    payingTariffMix.ADVANCED * TARIFF_MONTHLY_FEE_KOPECKS.ADVANCED +
      payingTariffMix.TOP * TARIFF_MONTHLY_FEE_KOPECKS.TOP
  )
}

/** Доля платящих кондитеров в квартале q (0-based), линейный переход 0.08 → 0.25 */
export function payingShareAt(quarterIndex: number): number {
  const span = QUARTERLY_RAMP.length - 1
  const t = Math.min(Math.max(quarterIndex, 0), span) / span
  return PLAN.payingShareStart + (PLAN.payingShareMature - PLAN.payingShareStart) * t
}

// ---------- 3. Юнит-экономика заказа ----------

export interface OrderUnitEconomics {
  /** Комиссия платформы (net refunds), копейки */
  commissionKopecks: number
  /** Сервисный сбор покупателя (net refunds), копейки */
  serviceFeeKopecks: number
  /** Net revenue платформы с заказа, копейки */
  netRevenueKopecks: number
  /** Налог УСН 6% от net revenue, копейки */
  taxKopecks: number
  /** Операционная переменная (модерация/поддержка), копейки */
  opsKopecks: number
  /** Резерв чарджбэков, копейки */
  chargebackKopecks: number
  /** Стоимость лояльности, копейки */
  loyaltyKopecks: number
  /** Маржа доставки (взвешенная: deliveryShare × margin), копейки */
  deliveryMarginKopecks: number
  /** Вклад заказа (contribution), копейки */
  contributionKopecks: number
}

/**
 * Вклад одного заказа платформе. Комиссия считается от GMV за вычетом
 * возвратов (refundRate); сервисный сбор — от той же базы.
 */
export function orderUnitEconomics(aovKopecks: number): OrderUnitEconomics {
  if (aovKopecks <= 0) {
    throw new Error('finance/plan: aovKopecks должен быть положительным')
  }
  const net = aovKopecks * (1 - PLAN.refundRate)
  const commission = Math.round(net * blendedCommissionRate())
  const serviceFee = Math.round(net * SERVICE_FEE_RATE)
  const netRevenue = commission + serviceFee
  const tax = Math.round(netRevenue * PLAN.taxRateUsn)
  const ops = PLAN.opsPerOrderKopecks
  const chargeback = Math.round(aovKopecks * PLAN.chargebackRate)
  const loyalty = Math.round(aovKopecks * PLAN.loyaltyCostRate)
  const deliveryMargin = Math.round(
    PLAN.deliveryShare * PLAN.deliveryMarginKopecks
  )
  const contribution = netRevenue - tax - ops - chargeback - loyalty + deliveryMargin
  return {
    commissionKopecks: commission,
    serviceFeeKopecks: serviceFee,
    netRevenueKopecks: netRevenue,
    taxKopecks: tax,
    opsKopecks: ops,
    chargebackKopecks: chargeback,
    loyaltyKopecks: loyalty,
    deliveryMarginKopecks: deliveryMargin,
    contributionKopecks: contribution,
  }
}

// ---------- 4. Экономика покупателя (LTV/CAC) ----------

export interface BuyerUnitEconomics {
  contributionPerOrderKopecks: number
  lifetimeOrders: number
  /** LTV по вкладу платформы, копейки */
  ltvKopecks: number
  cacKopecks: number
  ltvToCac: number
  /** Окупаемость CAC, заказов */
  paybackOrders: number
  /** Порог здоровья: LTV/CAC ≥ 3 и payback ≤ 2 заказа */
  healthy: boolean
}

export function buyerUnitEconomics(
  aovKopecks: number = 300_000
): BuyerUnitEconomics {
  const perOrder = orderUnitEconomics(aovKopecks)
  const ltv = Math.round(
    perOrder.contributionKopecks * PLAN.buyerLifetimeOrders
  )
  const ltvToCac = ltv / PLAN.buyerCacKopecks
  const payback = PLAN.buyerCacKopecks / perOrder.contributionKopecks
  return {
    contributionPerOrderKopecks: perOrder.contributionKopecks,
    lifetimeOrders: PLAN.buyerLifetimeOrders,
    ltvKopecks: ltv,
    cacKopecks: PLAN.buyerCacKopecks,
    ltvToCac,
    paybackOrders: payback,
    healthy: ltvToCac >= 3 && payback <= 2,
  }
}

// ---------- 5. Месячная экономика (ядро P&L) ----------

export interface MonthEconomicsInput {
  confectionersAvg: number
  confectionersEom: number
  ordersPerConfectioner: number
  aovKopecks: number
  payingShare: number
  infraKopecks: number
  staffFixedKopecks: number
  marketingDemandKopecks: number
  marketingSupplyKopecks: number
  legalKopecks: number
}

export interface MonthEconomics {
  ordersPerMonth: number
  gmvKopecks: number
  commissionKopecks: number
  serviceFeeKopecks: number
  subscriptionsKopecks: number
  adsKopecks: number
  deliveryMarginKopecks: number
  netRevenueKopecks: number
  taxKopecks: number
  infraKopecks: number
  /** ФОТ: фикс + переменная модерация (ops × заказы) */
  peopleKopecks: number
  marketingDemandKopecks: number
  marketingSupplyKopecks: number
  legalKopecks: number
  chargebackKopecks: number
  loyaltyKopecks: number
  totalCostsKopecks: number
  ebitdaKopecks: number
}

/** Экономика одного месяца при заданных параметрах (чистая функция) */
export function monthEconomics(input: MonthEconomicsInput): MonthEconomics {
  const ordersPerMonth = Math.round(
    input.confectionersAvg * input.ordersPerConfectioner
  )
  const gmv = ordersPerMonth * input.aovKopecks
  const net = gmv * (1 - PLAN.refundRate)

  const commission = Math.round(net * blendedCommissionRate())
  const serviceFee = Math.round(net * SERVICE_FEE_RATE)
  const subscriptions = Math.round(
    input.confectionersEom * input.payingShare * subscriptionArpuKopecks()
  )
  const ads = Math.round(gmv * PLAN.adsRevenueShare)
  const deliveryMargin = Math.round(
    ordersPerMonth * PLAN.deliveryShare * PLAN.deliveryMarginKopecks
  )
  const netRevenue = commission + serviceFee + subscriptions + ads + deliveryMargin

  const tax = Math.round(netRevenue * PLAN.taxRateUsn)
  const opsVariable = ordersPerMonth * PLAN.opsPerOrderKopecks
  const people = input.staffFixedKopecks + opsVariable
  const chargeback = Math.round(gmv * PLAN.chargebackRate)
  const loyalty = Math.round(gmv * PLAN.loyaltyCostRate)

  const totalCosts =
    input.infraKopecks +
    people +
    input.marketingDemandKopecks +
    input.marketingSupplyKopecks +
    input.legalKopecks +
    chargeback +
    loyalty +
    tax

  return {
    ordersPerMonth,
    gmvKopecks: gmv,
    commissionKopecks: commission,
    serviceFeeKopecks: serviceFee,
    subscriptionsKopecks: subscriptions,
    adsKopecks: ads,
    deliveryMarginKopecks: deliveryMargin,
    netRevenueKopecks: netRevenue,
    taxKopecks: tax,
    infraKopecks: input.infraKopecks,
    peopleKopecks: people,
    marketingDemandKopecks: input.marketingDemandKopecks,
    marketingSupplyKopecks: input.marketingSupplyKopecks,
    legalKopecks: input.legalKopecks,
    chargebackKopecks: chargeback,
    loyaltyKopecks: loyalty,
    totalCostsKopecks: totalCosts,
    ebitdaKopecks: netRevenue - totalCosts,
  }
}

// ---------- 6. P&L 24 месяца (базовая траектория) ----------

export interface QuarterlyRow extends MonthEconomics {
  label: string
  /** EBITDA за квартал (3 месяца), копейки */
  ebitdaQuarterKopecks: number
  /** Накопленная EBITDA по месяцам, копейки (может быть отрицательной) */
  cumulativeEbitdaKopecks: number
}

export interface Pnl24 {
  quarters: QuarterlyRow[]
  /** Первый квартал (0-based) с месячной EBITDA ≥ 0 — операционный breakeven */
  breakevenQuarterIndex: number | null
  /** Первый квартал (0-based) с накопленной EBITDA ≥ 0 */
  cashPositiveQuarterIndex: number | null
  /** Максимальный кассовый разрыв (пик накопленного минуса), копейки */
  peakCashGapKopecks: number
}

export function pnl24(): Pnl24 {
  const quarters: QuarterlyRow[] = []
  let cumulative = 0
  for (let i = 0; i < QUARTERLY_RAMP.length; i++) {
    const r = QUARTERLY_RAMP[i]
    const m = monthEconomics({
      confectionersAvg: r.confectionersAvg,
      confectionersEom: r.confectionersEom,
      ordersPerConfectioner: r.ordersPerConfectioner,
      aovKopecks: r.aovKopecks,
      payingShare: payingShareAt(i),
      infraKopecks: PLAN.infraByQuarterKopecks[i],
      staffFixedKopecks: PLAN.staffFixedByQuarterKopecks[i],
      marketingDemandKopecks: PLAN.marketingDemandByQuarterKopecks[i],
      marketingSupplyKopecks: PLAN.marketingSupplyByQuarterKopecks[i],
      legalKopecks: PLAN.legalByQuarterKopecks[i],
    })
    cumulative += m.ebitdaKopecks * 3
    quarters.push({
      ...m,
      label: r.label,
      ebitdaQuarterKopecks: m.ebitdaKopecks * 3,
      cumulativeEbitdaKopecks: cumulative,
    })
  }
  const breakeven = quarters.findIndex((q) => q.ebitdaKopecks >= 0)
  const cashPositive = quarters.findIndex((q) => q.cumulativeEbitdaKopecks >= 0)
  const peak = Math.min(0, ...quarters.map((q) => q.cumulativeEbitdaKopecks))
  return {
    quarters,
    breakevenQuarterIndex: breakeven === -1 ? null : breakeven,
    cashPositiveQuarterIndex: cashPositive === -1 ? null : cashPositive,
    peakCashGapKopecks: Math.abs(peak),
  }
}

// ---------- 7. Breakeven ----------

export interface Breakeven {
  /** Фиксированные расходы зрелого масштаба, копейки/мес */
  fixedCostsKopecks: number
  /** Вклад заказа минус амортизация CAC покупателя, копейки */
  contributionAfterCacKopecks: number
  /** Breakeven-объём, заказов/мес */
  ordersPerMonth: number
  /** Breakeven-объём, GMV копейки/мес */
  gmvKopecks: number
}

export function breakeven(aovKopecks: number = 300_000): Breakeven {
  const last = QUARTERLY_RAMP.length - 1
  const fixed =
    PLAN.infraByQuarterKopecks[last] +
    PLAN.staffFixedByQuarterKopecks[last] +
    PLAN.marketingSupplyByQuarterKopecks[last] +
    PLAN.legalByQuarterKopecks[last]
  const perOrder = orderUnitEconomics(aovKopecks)
  const cacPerOrder = Math.round(
    PLAN.buyerCacKopecks / PLAN.buyerLifetimeOrders
  )
  const contributionAfterCac = perOrder.contributionKopecks - cacPerOrder
  const orders = Math.ceil(fixed / contributionAfterCac)
  return {
    fixedCostsKopecks: fixed,
    contributionAfterCacKopecks: contributionAfterCac,
    ordersPerMonth: orders,
    gmvKopecks: orders * aovKopecks,
  }
}

// ---------- 8. Сценарии (точка M24) ----------

export interface ScenarioInput {
  confectioners: number
  ordersPerConfectioner: number
  aovKopecks: number
  payingShare: number
  infraKopecks: number
  staffFixedKopecks: number
  marketingDemandKopecks: number
  marketingSupplyKopecks: number
  legalKopecks: number
}

export type ScenarioKind = 'conservative' | 'base' | 'optimistic'

export function scenarioM24(kind: ScenarioKind): MonthEconomics {
  const inputs: Record<ScenarioKind, ScenarioInput> = {
    conservative: {
      confectioners: 400,
      ordersPerConfectioner: 8,
      aovKopecks: 280_000,
      payingShare: 0.15,
      infraKopecks: 25_000_000,
      staffFixedKopecks: 42_000_000,
      marketingDemandKopecks: 24_500_000,
      marketingSupplyKopecks: 5_000_000,
      legalKopecks: 9_000_000,
    },
    base: {
      confectioners: 1110,
      ordersPerConfectioner: 10,
      aovKopecks: 300_000,
      payingShare: PLAN.payingShareMature,
      infraKopecks: 42_000_000,
      staffFixedKopecks: 42_000_000,
      marketingDemandKopecks: 98_400_000,
      marketingSupplyKopecks: 12_700_000,
      legalKopecks: 9_000_000,
    },
    optimistic: {
      confectioners: 2500,
      ordersPerConfectioner: 12,
      aovKopecks: 320_000,
      payingShare: 0.3,
      infraKopecks: 70_000_000,
      staffFixedKopecks: 84_000_000,
      marketingDemandKopecks: 175_000_000,
      marketingSupplyKopecks: 30_000_000,
      legalKopecks: 9_000_000,
    },
  }
  const s = inputs[kind]
  return monthEconomics({
    confectionersAvg: s.confectioners,
    confectionersEom: s.confectioners,
    ordersPerConfectioner: s.ordersPerConfectioner,
    aovKopecks: s.aovKopecks,
    payingShare: s.payingShare,
    infraKopecks: s.infraKopecks,
    staffFixedKopecks: s.staffFixedKopecks,
    marketingDemandKopecks: s.marketingDemandKopecks,
    marketingSupplyKopecks: s.marketingSupplyKopecks,
    legalKopecks: s.legalKopecks,
  })
}

// ---------- 9. Чувствительность EBITDA M24 ----------

export interface SensitivityInput {
  ordersPerMonth: number
  aovKopecks: number
  /** Ставка комиссии от товарной базы (после категории/B2B), доля */
  commissionRate: number
  /** Число активных кондитеров (для подписок), EOM */
  confectioners: number
  payingShare: number
  infraKopecks: number
  staffFixedKopecks: number
  marketingDemandKopecks: number
  marketingSupplyKopecks: number
  legalKopecks: number
}

/**
 * EBITDA одного месяца при заданных параметрах.
 * В отличие от monthEconomics позволяет подставить ставку комиссии извне
 * (матрица чувствительности «заказы × ставка»).
 */
export function ebitdaAt(input: SensitivityInput): number {
  const gmv = input.ordersPerMonth * input.aovKopecks
  const net = gmv * (1 - PLAN.refundRate)
  const commission = Math.round(net * input.commissionRate)
  const serviceFee = Math.round(net * SERVICE_FEE_RATE)
  const subscriptions = Math.round(
    input.confectioners * input.payingShare * subscriptionArpuKopecks()
  )
  const ads = Math.round(gmv * PLAN.adsRevenueShare)
  const deliveryMargin = Math.round(
    input.ordersPerMonth * PLAN.deliveryShare * PLAN.deliveryMarginKopecks
  )
  const netRevenue =
    commission + serviceFee + subscriptions + ads + deliveryMargin
  const tax = Math.round(netRevenue * PLAN.taxRateUsn)
  const people = input.staffFixedKopecks + input.ordersPerMonth * PLAN.opsPerOrderKopecks
  const chargeback = Math.round(gmv * PLAN.chargebackRate)
  const loyalty = Math.round(gmv * PLAN.loyaltyCostRate)
  return (
    netRevenue -
    (input.infraKopecks +
      people +
      input.marketingDemandKopecks +
      input.marketingSupplyKopecks +
      input.legalKopecks +
      chargeback +
      loyalty +
      tax)
  )
}
