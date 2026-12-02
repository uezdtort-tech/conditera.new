// Пять сквозных числовых примеров финансовой модели (docs/domain/financial-model.md,
// раздел «Сквозные числовые примеры») + пример покупки рецепта.
// КАЖДЫЙ пример — чистая функция, возвращающая вход, проводки и баланс.
// Тот же набор используется в finance.test.ts: документ и код не могут разойтись.

import { type LedgerAccount } from '../ledger'
import { calcCampaignCost } from './ads'
import { calcCommission, calcRecipeCommission } from './commission'
import { escrowTimeline } from './escrow'
import { payoutAvailability } from './payouts'
import { applyPromoStack } from './promos'
import { calcRefundAmounts, resolveRefundPolicy } from './refunds'

const HOUR_MS = 3_600_000

export interface LedgerRow {
  transaction: string
  accountCode: LedgerAccount
  direction: 'debit' | 'credit'
  amountKopecks: number
}

export interface Scenario {
  id: string
  title: string
  input: Record<string, unknown>
  rows: LedgerRow[]
  /** Итоговые балансы счетов после всех проводок */
  balances: Partial<Record<LedgerAccount, number>>
}

function row(
  transaction: string,
  accountCode: LedgerAccount,
  direction: 'debit' | 'credit',
  amountKopecks: number
): LedgerRow {
  return { transaction, accountCode, direction, amountKopecks }
}

/** Проверка двойной записи: сумма debit = сумма credit внутри сценария */
export function assertScenarioBalanced(s: Scenario): boolean {
  let debits = 0
  let credits = 0
  for (const r of s.rows) {
    if (r.direction === 'debit') debits += r.amountKopecks
    else credits += r.amountKopecks
  }
  return debits === credits
}

function balancesOf(rows: LedgerRow[]): Partial<Record<LedgerAccount, number>> {
  const balances: Partial<Record<LedgerAccount, number>> = {}
  for (const r of rows) {
    const sign = r.direction === 'credit' ? 1 : -1
    balances[r.accountCode] = (balances[r.accountCode] ?? 0) + sign * r.amountKopecks
  }
  return balances
}

// ---------- Пример 1: торт 5000 ₽ с промокодом 500 ₽ (B2C, BASIC, CAKE) ----------

export function scenarioCakeWithPromo(): Scenario {
  const itemsTotal = 500_000
  const deliveryFee = 30_000
  const c = calcCommission({
    itemsTotalKopecks: itemsTotal,
    discountKopecks: 50_000,
    tariff: 'BASIC',
    category: 'CAKE',
    segment: 'B2C',
  })
  const payable = c.payableKopecks // 450 000
  const buyerTotal = payable + c.serviceFeeKopecks + deliveryFee // 493 500

  const rows: LedgerRow[] = [
    row('T1 Оплата', 'BUYER_PAID', 'debit', buyerTotal),
    row('T1 Оплата', 'MASTER_ESCROW', 'credit', payable - c.commissionKopecks + deliveryFee),
    row('T1 Оплата', 'PLATFORM_COMMISSION', 'credit', c.commissionKopecks),
    row('T1 Оплата', 'SERVICE_FEE', 'credit', c.serviceFeeKopecks),
    row('T2 Компенсация промо платформой', 'PLATFORM_COMMISSION', 'debit', c.platformPromoShareKopecks),
    row('T2 Компенсация промо платформой', 'MASTER_ESCROW', 'credit', c.platformPromoShareKopecks),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_ESCROW', 'debit', payable - c.commissionKopecks + deliveryFee + c.platformPromoShareKopecks),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_BALANCE', 'credit', payable - c.commissionKopecks + deliveryFee + c.platformPromoShareKopecks),
    row('T4 Выплата кондитеру', 'MASTER_BALANCE', 'debit', payable - c.commissionKopecks + deliveryFee + c.platformPromoShareKopecks),
    row('T4 Выплата кондитеру', 'EXTERNAL_PAYOUT', 'credit', payable - c.commissionKopecks + deliveryFee + c.platformPromoShareKopecks),
  ]
  return {
    id: '1',
    title: 'Торт 5000 ₽ с промокодом 500 ₽ (B2C, тариф BASIC, категория CAKE)',
    input: {
      itemsTotalRub: 5000,
      promoDiscountRub: 500,
      deliveryRub: 300,
      tariff: 'BASIC',
      category: 'CAKE',
      segment: 'B2C',
      commission: c,
    },
    rows,
    balances: balancesOf(rows),
  }
}

// ---------- Пример 2: B2B-заказ 50 000 ₽ (WHOLESALER, ADVANCED, SETS) ----------

export function scenarioB2BOrder(): Scenario {
  const itemsTotal = 5_000_000
  const deliveryFee = 30_000
  const c = calcCommission({
    itemsTotalKopecks: itemsTotal,
    tariff: 'ADVANCED',
    category: 'SETS',
    segment: 'B2B',
  })
  const payable = c.payableKopecks
  const buyerTotal = payable + c.serviceFeeKopecks + deliveryFee

  const rows: LedgerRow[] = [
    row('T1 Оплата', 'BUYER_PAID', 'debit', buyerTotal),
    row('T1 Оплата', 'MASTER_ESCROW', 'credit', payable - c.commissionKopecks + deliveryFee),
    row('T1 Оплата', 'PLATFORM_COMMISSION', 'credit', c.commissionKopecks),
    row('T1 Оплата', 'SERVICE_FEE', 'credit', c.serviceFeeKopecks),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_ESCROW', 'debit', payable - c.commissionKopecks + deliveryFee),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_BALANCE', 'credit', payable - c.commissionKopecks + deliveryFee),
  ]
  return {
    id: '2',
    title: 'B2B-заказ 50 000 ₽ (сегмент B2B, тариф ADVANCED, категория SETS)',
    input: {
      itemsTotalRub: 50_000,
      deliveryRub: 300,
      tariff: 'ADVANCED',
      category: 'SETS',
      segment: 'B2B',
      commission: c,
    },
    rows,
    balances: balancesOf(rows),
  }
}

// ---------- Пример 3: частичный возврат после производства (спор, скидка 40%) ----------

export function scenarioPartialRefundAfterProduction(): Scenario {
  const itemsTotal = 500_000
  const deliveryFee = 30_000
  const c = calcCommission({
    itemsTotalKopecks: itemsTotal,
    tariff: 'BASIC',
    category: 'CAKE',
    segment: 'B2C',
  })
  const payable = c.payableKopecks
  const buyerTotal = payable + c.serviceFeeKopecks + deliveryFee

  // спор открыт на IN_PRODUCTION, решён: покупателю возвращается 40% стоимости товара
  const policy = resolveRefundPolicy('IN_PRODUCTION', 'QUALITY_DEFECT', 'BUYER')
  const r = calcRefundAmounts({
    itemsTotalKopecks: itemsTotal,
    commissionKopecks: c.commissionKopecks,
    serviceFeeKopecks: c.serviceFeeKopecks,
    deliveryFeeKopecks: deliveryFee,
    commissionRate: c.commissionRate,
    minCommissionKopecks: 5_000,
    refundItemsKopecks: 200_000,
    fullRefund: false,
    commissionMode: policy.commissionMode,
  })

  const escrowAfterRefund = payable - c.commissionKopecks + deliveryFee - r.fromEscrowKopecks
  const rows: LedgerRow[] = [
    row('T1 Оплата', 'BUYER_PAID', 'debit', buyerTotal),
    row('T1 Оплата', 'MASTER_ESCROW', 'credit', payable - c.commissionKopecks + deliveryFee),
    row('T1 Оплата', 'PLATFORM_COMMISSION', 'credit', c.commissionKopecks),
    row('T1 Оплата', 'SERVICE_FEE', 'credit', c.serviceFeeKopecks),
    row('T2 Частичный возврат по спору', 'MASTER_ESCROW', 'debit', r.fromEscrowKopecks),
    row('T2 Частичный возврат по спору', 'PLATFORM_COMMISSION', 'debit', r.commissionRefundKopecks),
    row('T2 Частичный возврат по спору', 'BUYER_PAID', 'credit', r.buyerRefundKopecks),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_ESCROW', 'debit', escrowAfterRefund),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_BALANCE', 'credit', escrowAfterRefund),
  ]
  return {
    id: '3',
    title: 'Возврат после начала производства: спор, покупателю возвращается 40% стоимости товара',
    input: {
      itemsTotalRub: 5000,
      deliveryRub: 300,
      refundItemsRub: 2000,
      policy,
      refundAmounts: r,
    },
    rows,
    balances: balancesOf(rows),
  }
}

// ---------- Пример 4: сертификат + промокод + баллы (стек) ----------

export function scenarioCertificateStack(): Scenario {
  const itemsTotal = 500_000
  const deliveryFee = 30_000
  const stack = applyPromoStack({
    itemsTotalKopecks: itemsTotal,
    promoPercent: 10,
    loyaltyPointsKopecks: 45_000,
    giftCertificateKopecks: 100_000,
  })
  const c = calcCommission({
    itemsTotalKopecks: itemsTotal,
    discountKopecks: stack.promoDiscountKopecks,
    tariff: 'BASIC',
    category: 'CAKE',
    segment: 'B2C',
  })
  const payable = stack.payableKopecks
  const cash = stack.cashDueKopecks + c.serviceFeeKopecks + deliveryFee

  const rows: LedgerRow[] = [
    row('T1 Оплата (деньги + баллы + сертификат)', 'BUYER_PAID', 'debit', cash),
    row('T1 Оплата (деньги + баллы + сертификат)', 'LOYALTY_LIABILITY', 'debit', stack.loyaltyPointsUsedKopecks),
    row('T1 Оплата (деньги + баллы + сертификат)', 'GIFT_CERT_LIABILITY', 'debit', stack.giftCertificateUsedKopecks),
    row('T1 Оплата (деньги + баллы + сертификат)', 'MASTER_ESCROW', 'credit', payable - c.commissionKopecks + deliveryFee),
    row('T1 Оплата (деньги + баллы + сертификат)', 'PLATFORM_COMMISSION', 'credit', c.commissionKopecks),
    row('T1 Оплата (деньги + баллы + сертификат)', 'SERVICE_FEE', 'credit', c.serviceFeeKopecks),
    row('T2 Компенсация промо платформой', 'PLATFORM_COMMISSION', 'debit', c.platformPromoShareKopecks),
    row('T2 Компенсация промо платформой', 'MASTER_ESCROW', 'credit', c.platformPromoShareKopecks),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_ESCROW', 'debit', payable - c.commissionKopecks + deliveryFee + c.platformPromoShareKopecks),
    row('T3 Завершение (эскроу → баланс)', 'MASTER_BALANCE', 'credit', payable - c.commissionKopecks + deliveryFee + c.platformPromoShareKopecks),
  ]
  return {
    id: '4',
    title: 'Сертификат 1000 ₽ + промокод 10% + баллы 450 ₽ (стекирование)',
    input: {
      itemsTotalRub: 5000,
      promoPercent: 10,
      loyaltyPointsRub: 450,
      certificateRub: 1000,
      stack,
      commission: c,
    },
    rows,
    balances: balancesOf(rows),
  }
}

// ---------- Пример 5: полный возврат после передачи (вина кондитера) ----------

export function scenarioFullRefund(): Scenario {
  const itemsTotal = 500_000
  const deliveryFee = 30_000
  const c = calcCommission({
    itemsTotalKopecks: itemsTotal,
    tariff: 'BASIC',
    category: 'CAKE',
    segment: 'B2C',
  })
  const payable = c.payableKopecks
  const buyerTotal = payable + c.serviceFeeKopecks + deliveryFee

  const policy = resolveRefundPolicy('HANDED_OVER', 'CONFECTIONER_FAULT', 'ADMIN')
  const r = calcRefundAmounts({
    itemsTotalKopecks: itemsTotal,
    commissionKopecks: c.commissionKopecks,
    serviceFeeKopecks: c.serviceFeeKopecks,
    deliveryFeeKopecks: deliveryFee,
    commissionRate: c.commissionRate,
    minCommissionKopecks: 5_000,
    fullRefund: true,
    commissionMode: policy.commissionMode,
  })

  const rows: LedgerRow[] = [
    row('T1 Оплата', 'BUYER_PAID', 'debit', buyerTotal),
    row('T1 Оплата', 'MASTER_ESCROW', 'credit', payable - c.commissionKopecks + deliveryFee),
    row('T1 Оплата', 'PLATFORM_COMMISSION', 'credit', c.commissionKopecks),
    row('T1 Оплата', 'SERVICE_FEE', 'credit', c.serviceFeeKopecks),
    row('T2 Полный возврат (решение спора в пользу покупателя)', 'MASTER_ESCROW', 'debit', r.fromEscrowKopecks),
    row('T2 Полный возврат (решение спора в пользу покупателя)', 'PLATFORM_COMMISSION', 'debit', r.commissionRefundKopecks),
    row('T2 Полный возврат (решение спора в пользу покупателя)', 'SERVICE_FEE', 'debit', r.serviceFeeRefundKopecks),
    row('T2 Полный возврат (решение спора в пользу покупателя)', 'BUYER_PAID', 'credit', r.buyerRefundKopecks),
  ]
  return {
    id: '5',
    title: 'Полный возврат после передачи (спор решён в пользу покупателя, услуга не оказана)',
    input: {
      itemsTotalRub: 5000,
      deliveryRub: 300,
      policy,
      refundAmounts: r,
    },
    rows,
    balances: balancesOf(rows),
  }
}

// ---------- Пример 6 (бонус): покупка рецепта 599 ₽ ----------

export function scenarioRecipeSale(): Scenario {
  const price = 59_900
  const rc = calcRecipeCommission(price)
  const rows: LedgerRow[] = [
    row('T1 Покупка рецепта', 'BUYER_PAID', 'debit', price),
    row('T1 Покупка рецепта', 'AUTHOR_ESCROW', 'credit', rc.authorPayoutKopecks),
    row('T1 Покупка рецепта', 'PLATFORM_COMMISSION', 'credit', rc.commissionKopecks),
    row('T2 Разблокировка автору (после холда 72ч)', 'AUTHOR_ESCROW', 'debit', rc.authorPayoutKopecks),
    row('T2 Разблокировка автору (после холда 72ч)', 'MASTER_BALANCE', 'credit', rc.authorPayoutKopecks),
  ]
  return {
    id: '6',
    title: 'Покупка платного рецепта 599 ₽ (комиссия рецептов 20%, холд автора 72ч)',
    input: { recipePriceRub: 599, recipeCommission: rc },
    rows,
    balances: balancesOf(rows),
  }
}

// ---------- Служебные расчёты для документа (эскроу/выплаты) ----------

export function exampleEscrowTimeline(): ReturnType<typeof escrowTimeline> {
  const paidAt = new Date('2025-06-01T10:00:00Z')
  const handedOverAt = new Date(paidAt.getTime() + 72 * HOUR_MS)
  return escrowTimeline({
    paidAt,
    handedOverAt,
    completedAt: null,
  })
}

export function examplePayoutAvailability(): ReturnType<typeof payoutAvailability> {
  const completedAt = new Date('2025-06-10T12:00:00Z')
  const now = new Date(completedAt.getTime() + 5 * HOUR_MS) // холд ещё не вышел
  return payoutAvailability({
    balanceKopecks: 150_000,
    inHoldKopecks: 47_000,
    earliestHoldReleaseAt: new Date(completedAt.getTime() + 24 * HOUR_MS),
    now,
  })
}

export function exampleAdCampaign(): ReturnType<typeof calcCampaignCost> {
  return calcCampaignCost({ placement: 'CPM_SLOT', impressions: 15_400 })
}

export const ALL_SCENARIOS: Scenario[] = [
  scenarioCakeWithPromo(),
  scenarioB2BOrder(),
  scenarioPartialRefundAfterProduction(),
  scenarioCertificateStack(),
  scenarioFullRefund(),
  scenarioRecipeSale(),
]
