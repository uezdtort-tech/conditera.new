// Расчёт итоговой комиссии платформы и распределения сделки.
// Чистая функция: без БД, без времени, без побочных эффектов.
// Формулы описаны в docs/domain/financial-model.md (раздел «Комиссия платформы»);
// числовые примеры из документа проходят как тест-кейсы (finance.test.ts).

import {
  B2B_COMMISSION_DISCOUNT_PP,
  CATEGORY_MULTIPLIER,
  MIN_COMMISSION_B2B_KOPECKS,
  MIN_COMMISSION_KOPECKS,
  MIN_SERVICE_FEE_B2B_KOPECKS,
  MIN_SERVICE_FEE_KOPECKS,
  PLATFORM_PROMO_SHARE,
  RECIPE_COMMISSION_RATE,
  RECIPE_MIN_COMMISSION_KOPECKS,
  SERVICE_FEE_B2B_RATE,
  SERVICE_FEE_RATE,
  TARIFF_RATES,
  type CategoryKey,
  type Segment,
  type Tariff,
} from './config'

export interface CommissionInput {
  /** Сумма позиций заказа до скидки, копейки */
  itemsTotalKopecks: number
  /** Скидка промокода/акции, копейки (0 если нет) */
  discountKopecks?: number
  /** Тариф кондитера */
  tariff: Tariff
  /** Ключ категории товара */
  category: CategoryKey
  /** Сегмент сделки */
  segment: Segment
  /**
   * Доля скидки, компенсируемая платформой из комиссии (0..1).
   * По умолчанию PLATFORM_PROMO_SHARE; 0 — скидка целиком за счёт кондитера.
   */
  platformPromoShare?: number
}

export interface CommissionResult {
  /** К оплате покупателем за товар после скидки */
  payableKopecks: number
  /** Итоговая комиссия платформы, копейки */
  commissionKopecks: number
  /** Эффективная ставка комиссии (после категории и сегмента) */
  commissionRate: number
  /** Сервисный сбор покупателя, копейки (от payable) */
  serviceFeeKopecks: number
  /** Доля скидки за счёт платформы, копейки */
  platformPromoShareKopecks: number
  /** Доля скидки за счёт кондитера, копейки */
  confectionerPromoShareKopecks: number
  /** Выплата кондитеру за товар (без доставки), копейки */
  masterPayoutKopecks: number
  /** Сработал ли минимальный порог комиссии */
  minCommissionApplied: boolean
}

/** Эффективная ставка: базовая по тарифу × категория − скидка сегмента */
export function effectiveCommissionRate(
  tariff: Tariff,
  category: CategoryKey,
  segment: Segment
): number {
  const rate =
    TARIFF_RATES[tariff] * (CATEGORY_MULTIPLIER[category] ?? 1.0) -
    (segment === 'B2B' ? B2B_COMMISSION_DISCOUNT_PP : 0)
  return Math.max(0, rate)
}

export function calcCommission(input: CommissionInput): CommissionResult {
  const discount = Math.max(0, Math.round(input.discountKopecks ?? 0))
  if (input.itemsTotalKopecks <= 0) {
    throw new Error('finance: itemsTotalKopecks должен быть положительным')
  }
  if (discount > input.itemsTotalKopecks) {
    throw new Error('finance: скидка не может превышать сумму позиций')
  }
  const payable = input.itemsTotalKopecks - discount

  const rate = effectiveCommissionRate(input.tariff, input.category, input.segment)
  const rawCommission = Math.round(payable * rate)
  const minCommission =
    input.segment === 'B2B' ? MIN_COMMISSION_B2B_KOPECKS : MIN_COMMISSION_KOPECKS
  const minApplied = rawCommission < minCommission
  const commission = Math.max(minCommission, rawCommission)

  const feeRate =
    input.segment === 'B2B' ? SERVICE_FEE_B2B_RATE : SERVICE_FEE_RATE
  const minFee =
    input.segment === 'B2B' ? MIN_SERVICE_FEE_B2B_KOPECKS : MIN_SERVICE_FEE_KOPECKS
  const serviceFee = Math.max(minFee, Math.round(payable * feeRate))

  // Платформа компенсирует свою долю скидки из комиссии, но не больше комиссии
  const share = input.platformPromoShare ?? PLATFORM_PROMO_SHARE
  const platformShare = Math.min(Math.round(discount * share), commission)
  const confectionerShare = discount - platformShare

  const masterPayout = payable - commission + platformShare

  return {
    payableKopecks: payable,
    commissionKopecks: commission,
    commissionRate: rate,
    serviceFeeKopecks: serviceFee,
    platformPromoShareKopecks: platformShare,
    confectionerPromoShareKopecks: confectionerShare,
    masterPayoutKopecks: masterPayout,
    minCommissionApplied: minApplied,
  }
}

/**
 * Комиссия маркетплейса рецептов (плоская ставка, отдельная сетка).
 * Возвращает { commission, authorPayout }.
 */
export function calcRecipeCommission(recipePriceKopecks: number): {
  commissionKopecks: number
  authorPayoutKopecks: number
} {
  if (recipePriceKopecks <= 0) {
    throw new Error('finance: цена рецепта должна быть положительной')
  }
  const commission = Math.max(
    RECIPE_MIN_COMMISSION_KOPECKS,
    Math.round(recipePriceKopecks * RECIPE_COMMISSION_RATE)
  )
  return {
    commissionKopecks: commission,
    authorPayoutKopecks: recipePriceKopecks - commission,
  }
}
