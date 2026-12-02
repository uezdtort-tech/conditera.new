// Матрица возвратов: (статус заказа × причина × инициатор) → правила расчёта.
// Чистая функция; матрица описана в docs/domain/financial-model.md
// (раздел «Возвраты и отмены»). Численный расчёт сумм — calcRefundAmounts.

import type { OrderStatus } from '../order-machine'

export type RefundReason =
  | 'CONFECTIONER_FAULT' // кондитер отказался/не выполнил
  | 'QUALITY_DEFECT' // брак/несоответствие согласованному
  | 'NOT_DELIVERED' // не доставлено
  | 'BUYER_CHANGE_OF_MIND' // покупатель передумал
  | 'BUYER_ERROR' // ошибочный заказ
  | 'OTHER'

export type Initiator = 'BUYER' | 'CONFECTIONER' | 'ADMIN'

export interface RefundPolicy {
  /** Разрешён ли полный возврат */
  allowFull: boolean
  /** Разрешён ли частичный возврат по соглашению/решению спора */
  allowPartial: boolean
  /** Возвращается ли сервисный сбор */
  serviceFeeRefundable: boolean
  /** Возвращается ли доставка */
  deliveryRefundable: boolean
  /** Режим возврата комиссии: RECALC — пересчёт от факта; FULL_RETURN — вся; RETAIN — удерживается */
  commissionMode: 'RECALC' | 'FULL_RETURN' | 'RETAIN'
}

export interface RefundAmountsInput {
  /** Сумма позиций до скидки, копейки */
  itemsTotalKopecks: number
  /** Скидка, копейки */
  discountKopecks?: number
  /** Комиссия, фактически удержанная при оплате, копейки */
  commissionKopecks: number
  /** Сервисный сбор, фактически удержанный при оплате, копейки */
  serviceFeeKopecks: number
  /** Доставка, копейки */
  deliveryFeeKopecks: number
  /** Эффективная ставка комиссии (см. calcCommission.commissionRate) */
  commissionRate: number
  /** Минимальная комиссия, копейки */
  minCommissionKopecks: number
  /** Возврат части товара (для частичного возврата), копейки */
  refundItemsKopecks?: number
  /** Полный возврат? */
  fullRefund: boolean
  /** Режим комиссии из матрицы (resolveRefundPolicy.commissionMode) */
  commissionMode: 'RECALC' | 'FULL_RETURN' | 'RETAIN'
}

export interface RefundAmounts {
  /** Итого к возврату покупателю */
  buyerRefundKopecks: number
  /** Возврат из эскроу кондитера */
  fromEscrowKopecks: number
  /** Возврат комиссии платформы */
  commissionRefundKopecks: number
  /** Возврат сервисного сбора */
  serviceFeeRefundKopecks: number
  /** Возврат доставки */
  deliveryRefundKopecks: number
}

/**
 * Матрица правил. По умолчанию — запрет (каждая ячейка заполнена явно;
 * «—» отсутствуют: неизвестные комбинации дают строгий deny).
 */
export function resolveRefundPolicy(
  status: OrderStatus,
  reason: RefundReason,
  initiator: Initiator
): RefundPolicy {
  const deny: RefundPolicy = {
    allowFull: false,
    allowPartial: false,
    serviceFeeRefundable: false,
    deliveryRefundable: false,
    commissionMode: 'RETAIN',
  }
  const fullFair: RefundPolicy = {
    allowFull: true,
    allowPartial: true,
    serviceFeeRefundable: true,
    deliveryRefundable: true,
    commissionMode: 'FULL_RETURN',
  }

  switch (status) {
    case 'AWAITING_PAYMENT':
      // денег на площадке нет — отмена без движения средств
      return deny
    case 'PAID':
    case 'ACCEPTED':
      // до начала производства возврат без потерь для покупателя
      return fullFair
    case 'IN_PRODUCTION':
    case 'QUALITY_CHECK':
    case 'READY':
    case 'HANDOVER_PENDING':
    case 'HANDED_OVER':
    case 'COMPLETED':
      if (reason === 'CONFECTIONER_FAULT' || reason === 'NOT_DELIVERED') {
        return fullFair
      }
      if (reason === 'QUALITY_DEFECT') {
        // частичный возврат по решению спора; комиссия пересчитывается от факта;
        // полный — только по решению администратора
        return {
          allowFull: initiator === 'ADMIN',
          allowPartial: true,
          serviceFeeRefundable: false,
          deliveryRefundable: false,
          commissionMode: 'RECALC',
        }
      }
      if (
        (reason === 'BUYER_CHANGE_OF_MIND' || reason === 'BUYER_ERROR') &&
        status !== 'HANDED_OVER' &&
        status !== 'COMPLETED'
      ) {
        // производство уже начато: удержание комиссии и сбора
        return {
          allowFull: false,
          allowPartial: true,
          serviceFeeRefundable: false,
          deliveryRefundable: false,
          commissionMode: 'RETAIN',
        }
      }
      return deny
    case 'CANCELLED':
    case 'DISPUTED':
      // деньги движутся по результатам уже начатой процедуры — прямой возврат запрещён
      return deny
    default:
      return deny
  }
}

/**
 * Расчёт сумм возврата по правилам из матрицы.
 * Все входы берутся из фактических проводок оплаты (Order.commissionKopecks и т.д.).
 */
export function calcRefundAmounts(input: RefundAmountsInput): RefundAmounts {
  const discount = Math.max(0, Math.round(input.discountKopecks ?? 0))
  const payable = input.itemsTotalKopecks - discount

  if (input.fullRefund) {
    const buyerRefund =
      payable + input.serviceFeeKopecks + input.deliveryFeeKopecks
    return {
      buyerRefundKopecks: buyerRefund,
      // эскроу держит payable − комиссия + доставка (см. paymentLines в ledger.ts)
      fromEscrowKopecks: payable - input.commissionKopecks + input.deliveryFeeKopecks,
      commissionRefundKopecks: input.commissionKopecks,
      serviceFeeRefundKopecks: input.serviceFeeKopecks,
      deliveryRefundKopecks: input.deliveryFeeKopecks,
    }
  }

  const refundItems = Math.round(input.refundItemsKopecks ?? 0)
  if (refundItems <= 0) {
    throw new Error('finance: refundItemsKopecks должен быть положительным при частичном возврате')
  }
  if (refundItems > payable) {
    throw new Error('finance: частичный возврат не может превышать сумму товара')
  }

  const payableAfter = payable - refundItems
  let commissionRefund = 0
  if (input.commissionMode === 'RECALC') {
    const commissionAfter = Math.max(
      input.minCommissionKopecks,
      Math.round(payableAfter * input.commissionRate)
    )
    commissionRefund = Math.max(0, input.commissionKopecks - commissionAfter)
  }

  const fromEscrow = refundItems
  const buyerRefund = refundItems + commissionRefund
  return {
    buyerRefundKopecks: buyerRefund,
    fromEscrowKopecks: fromEscrow,
    commissionRefundKopecks: commissionRefund,
    serviceFeeRefundKopecks: 0,
    deliveryRefundKopecks: 0,
  }
}
