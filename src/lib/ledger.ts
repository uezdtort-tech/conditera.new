// Финансовый ledger с двойной записью (раздел 10.2 ТЗ).
// Проводки неизменяемы: исправление выполняется компенсирующей транзакцией.
// Сумма debit и credit внутри одной транзакции обязана сходиться по валюте.

import type { Prisma } from '@prisma/client'

export type LedgerAccount =
  | 'BUYER_PAID' // деньги, внесённые покупателем
  | 'MASTER_ESCROW' // обеспеченные средства сделки у кондитера
  | 'MASTER_BALANCE' // доступно к выплате
  | 'PLATFORM_COMMISSION' // комиссия платформы
  | 'SERVICE_FEE' // сервисный сбор покупателя
  | 'EXTERNAL_PAYOUT' // выплачено вовне (карта получателя)
  | 'PLATFORM_PROMO_COMPENSATION' // компенсация платформой своей доли промо-скидки
  | 'LOYALTY_LIABILITY' // обязательство по баллам лояльности
  | 'GIFT_CERT_LIABILITY' // обязательство по подарочным сертификатам
  | 'AUTHOR_ESCROW' // эскроу автора рецепта (маркетплейс рецептов)

export interface LedgerLine {
  accountCode: LedgerAccount
  direction: 'debit' | 'credit'
  amountKopecks: number
  orderId?: string
  payoutId?: string
}

export interface LedgerRecordInput {
  businessType:
    | 'ORDER_PAYMENT'
    | 'ORDER_COMPLETION'
    | 'ORDER_REFUND'
    | 'PAYOUT'
    | 'PAYOUT_CANCEL'
    | 'DISPUTE_REFUND'
    | 'DISPUTE_RELEASE'
    | 'PROMO_COMPENSATION'
    | 'RECIPE_SALE'
  businessId: string
  idempotencyKey: string
  actorId?: string
  metadata?: Record<string, unknown>
  lines: LedgerLine[]
}

// Проверка баланса двойной записи до записи в БД
function assertBalanced(lines: LedgerLine[]): void {
  let debits = 0
  let credits = 0
  for (const line of lines) {
    if (line.amountKopecks <= 0) {
      throw new Error(`ledger: сумма проводки должна быть положительной (${line.accountCode})`)
    }
    if (line.direction === 'debit') debits += line.amountKopecks
    else credits += line.amountKopecks
  }
  if (debits !== credits) {
    throw new Error(`ledger: транзакция не сбалансирована (debit ${debits} ≠ credit ${credits})`)
  }
}

type Tx = Prisma.TransactionClient

/**
 * Создаёт проводку в ledger. Идемпотентна: повторный вызов с тем же
 * idempotencyKey возвращает существующую транзакцию и не создаёт дубль.
 */
export async function recordLedger(
  tx: Tx,
  input: LedgerRecordInput
): Promise<{ created: boolean }> {
  const existing = await tx.financialTransaction.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  })
  if (existing) return { created: false }

  assertBalanced(input.lines)

  await tx.financialTransaction.create({
    data: {
      businessType: input.businessType,
      businessId: input.businessId,
      idempotencyKey: input.idempotencyKey,
      actorId: input.actorId ?? null,
      metadata: JSON.stringify(input.metadata ?? {}),
      entries: {
        create: input.lines.map((line) => ({
          accountCode: line.accountCode,
          direction: line.direction,
          amountKopecks: line.amountKopecks,
          currency: 'RUB',
          orderId: line.orderId ?? null,
          payoutId: line.payoutId ?? null,
        })),
      },
    },
  })
  return { created: true }
}

// ---------- Готовые проводки типовых операций ----------

/** Оплата заказа: деньги покупателя распределяются по счётам сделки */
export function paymentLines(order: {
  id: string
  totalKopecks: number
  commissionKopecks: number
  masterPayoutKopecks: number
  serviceFeeKopecks: number
}): LedgerLine[] {
  return [
    { accountCode: 'BUYER_PAID', direction: 'debit', amountKopecks: order.totalKopecks, orderId: order.id },
    { accountCode: 'MASTER_ESCROW', direction: 'credit', amountKopecks: order.masterPayoutKopecks, orderId: order.id },
    { accountCode: 'PLATFORM_COMMISSION', direction: 'credit', amountKopecks: order.commissionKopecks, orderId: order.id },
    { accountCode: 'SERVICE_FEE', direction: 'credit', amountKopecks: order.totalKopecks - order.masterPayoutKopecks - order.commissionKopecks, orderId: order.id },
  ]
}

/** Завершение сделки: обеспеченные средства переходят в доступный баланс мастера */
export function completionLines(order: { id: string; masterPayoutKopecks: number }): LedgerLine[] {
  return [
    { accountCode: 'MASTER_ESCROW', direction: 'debit', amountKopecks: order.masterPayoutKopecks, orderId: order.id },
    { accountCode: 'MASTER_BALANCE', direction: 'credit', amountKopecks: order.masterPayoutKopecks, orderId: order.id },
  ]
}

/** Возврат покупателю при отмене после оплаты: комиссия и сервисный сбор возвращаются из соответствующих счетов */
export function refundLines(order: {
  id: string
  masterPayoutKopecks: number
  totalKopecks: number
  commissionKopecks: number
  serviceFeeKopecks: number
}): LedgerLine[] {
  return [
    { accountCode: 'MASTER_ESCROW', direction: 'debit', amountKopecks: order.masterPayoutKopecks, orderId: order.id },
    { accountCode: 'PLATFORM_COMMISSION', direction: 'debit', amountKopecks: order.commissionKopecks, orderId: order.id },
    { accountCode: 'SERVICE_FEE', direction: 'debit', amountKopecks: order.totalKopecks - order.masterPayoutKopecks - order.commissionKopecks, orderId: order.id },
    { accountCode: 'BUYER_PAID', direction: 'credit', amountKopecks: order.totalKopecks, orderId: order.id },
  ]
}

/** Выплата мастеру вовне */
export function payoutLines(args: { orderId?: string; payoutId: string; amountKopecks: number }): LedgerLine[] {
  return [
    { accountCode: 'MASTER_BALANCE', direction: 'debit', amountKopecks: args.amountKopecks, orderId: args.orderId, payoutId: args.payoutId },
    { accountCode: 'EXTERNAL_PAYOUT', direction: 'credit', amountKopecks: args.amountKopecks, payoutId: args.payoutId },
  ]
}
