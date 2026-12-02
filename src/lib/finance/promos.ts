// Порядок применения промо-механики (стекирование):
//   1. Промокод (PromoCode) — скидка на товар, влияет на комиссионную базу
//   2. Баллы лояльности (LoyaltyTransaction) — обязательство платформы,
//      списываются с LIABILITY-счёта, комиссионную базу НЕ уменьшают
//   3. Подарочный сертификат (GiftCertificate) — обязательство платформы,
//      покрывает остаток как платёжное средство, базу НЕ уменьшает
// Чистая функция; правила описаны в docs/domain/financial-model.md.

export interface PromoStackInput {
  /** Сумма позиций до скидок, копейки */
  itemsTotalKopecks: number
  /** Промокод: скидка в процентах (0..100) */
  promoPercent?: number
  /** Промокод: фиксированная скидка, копейки (применяется после процентов) */
  promoFixedKopecks?: number
  /** Баллы лояльности к списанию, копейки */
  loyaltyPointsKopecks?: number
  /** Номинал сертификата, копейки */
  giftCertificateKopecks?: number
  /** Максимум баллов от суммы после промокода (доля 0..1) */
  maxLoyaltyShare?: number
}

export interface PromoStackResult {
  /** Скидка промокода, копейки */
  promoDiscountKopecks: number
  /** Комиссионная база: сумма после промокода (= payable) */
  payableKopecks: number
  /** Фактически списанные баллы, копейки */
  loyaltyPointsUsedKopecks: number
  /** Фактически списанный сертификат, копейки */
  giftCertificateUsedKopecks: number
  /** К оплате деньгами (без сервисного сбора и доставки), копейки */
  cashDueKopecks: number
}

const DEFAULT_MAX_LOYALTY_SHARE = 0.3

export function applyPromoStack(input: PromoStackInput): PromoStackResult {
  if (input.itemsTotalKopecks <= 0) {
    throw new Error('finance: itemsTotalKopecks должен быть положительным')
  }
  const percent = clamp(input.promoPercent ?? 0, 0, 100)
  const percentDiscount = Math.round((input.itemsTotalKopecks * percent) / 100)
  const fixed = Math.max(0, Math.round(input.promoFixedKopecks ?? 0))
  const promoDiscount = Math.min(percentDiscount + fixed, input.itemsTotalKopecks)
  const payable = input.itemsTotalKopecks - promoDiscount

  const maxShare = input.maxLoyaltyShare ?? DEFAULT_MAX_LOYALTY_SHARE
  const maxPoints = Math.round(payable * maxShare)
  const points = Math.min(
    Math.max(0, Math.round(input.loyaltyPointsKopecks ?? 0)),
    maxPoints,
    payable
  )

  const remainder = payable - points
  const cert = Math.min(
    Math.max(0, Math.round(input.giftCertificateKopecks ?? 0)),
    remainder
  )

  return {
    promoDiscountKopecks: promoDiscount,
    payableKopecks: payable,
    loyaltyPointsUsedKopecks: points,
    giftCertificateUsedKopecks: cert,
    cashDueKopecks: remainder - cert,
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}
