// ============================================================================
// Personal Moments — ядро домена «подготовка праздника» (PM).
//
// Границы владения фактами:
//  - момент, позиции, история событий — домен PM (эта библиотека);
//  - деньги, статусы платежей, эскроу — домен Payment (lib/payments);
//  - связь заказа с моментом: канонический факт — PersonalMomentOrderLink
//    (уникальная пара momentId+orderId), metadata.personal_moment в Order —
//    ПРОЕКЦИЯ-снимок для восстановления после сбоя (не источник истины);
//  - история PM — добавляющий журнал: дедуп по уникальному индексу
//    (momentId, type, providerOperationId). Повторная доставка webhook и
//    конкурентные вызовы безопасны: конфликт индекса = «уже записано».
// ============================================================================

import { Prisma } from '@prisma/client'
import type { PrismaClient, Prisma as PrismaType } from '@prisma/client'

type Tx = PrismaType.TransactionClient | PrismaClient

export type MomentEventType =
  | 'ORDER_CREATED'
  | 'PAYMENT_CONFIRMED'
  | 'ORDER_PARTIALLY_REFUNDED'
  | 'ORDER_FULLY_REFUNDED'
  | 'LINK_RESTORED'
  | 'ORDER_RECONCILIATION_NEEDED'
  | 'ORDER_CANCELLED'

export interface MomentSnapshotItem {
  positionId: string
  title: string
  qty: number
  priceKopecks: number
}

export interface OrderMomentMetadata {
  momentId: string
  positionIds: string[]
  snapshot: MomentSnapshotItem[]
  attachedAt: string
  reconciliationRequired?: boolean
  reconciliationRestoredAt?: string
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

// ---------- чистые функции (unit-тестируются) ----------

export interface RefundState {
  /** сумма КОНКРЕТНОГО возврата */
  refundAmountKopecks: number
  /** накопленная сумма возвратов после этого возврата */
  accumulatedKopecks: number
  /** возвращена ли вся оплаченная сумма */
  isFull: boolean
}

/** Накопление возвратов: prior — сумма ранее подтверждённых возвратов. */
export function computeRefundState(
  paidKopecks: number,
  priorSucceededTotalKopecks: number,
  refundAmountKopecks: number
): RefundState {
  const accumulated = Math.max(0, priorSucceededTotalKopecks) + Math.max(0, refundAmountKopecks)
  return {
    refundAmountKopecks: Math.max(0, refundAmountKopecks),
    accumulatedKopecks: accumulated,
    isFull: paidKopecks > 0 && accumulated >= paidKopecks,
  }
}

/** Парсинг проекции metadata.personal_moment; битый JSON/чужая структура → null. */
export function parseOrderMomentMetadata(metadataJson: string | null | undefined): OrderMomentMetadata | null {
  if (!metadataJson) return null
  try {
    const parsed = JSON.parse(metadataJson) as { personal_moment?: unknown }
    const pm = parsed?.personal_moment
    if (!pm || typeof pm !== 'object') return null
    const m = pm as Partial<OrderMomentMetadata>
    if (typeof m.momentId !== 'string' || !m.momentId) return null
    return {
      momentId: m.momentId,
      positionIds: Array.isArray(m.positionIds) ? m.positionIds.filter((x): x is string => typeof x === 'string') : [],
      snapshot: Array.isArray(m.snapshot)
        ? m.snapshot.filter(
            (s): s is MomentSnapshotItem =>
              !!s && typeof s === 'object' && typeof (s as MomentSnapshotItem).positionId === 'string' && typeof (s as MomentSnapshotItem).title === 'string'
          )
        : [],
      attachedAt: typeof m.attachedAt === 'string' ? m.attachedAt : '',
      reconciliationRequired: m.reconciliationRequired === true,
      reconciliationRestoredAt: typeof m.reconciliationRestoredAt === 'string' ? m.reconciliationRestoredAt : undefined,
    }
  } catch {
    return null
  }
}

/** Слияние проекции в metadata заказа (сохраняет прочие ключи). */
export function mergeOrderMomentMetadata(existingJson: string | null | undefined, pm: OrderMomentMetadata): string {
  let base: Record<string, unknown> = {}
  if (existingJson) {
    try {
      const parsed = JSON.parse(existingJson) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) base = parsed as Record<string, unknown>
    } catch {
      // битый JSON перезаписываем корректной проекцией
    }
  }
  base.personal_moment = pm
  return JSON.stringify(base)
}

export function buildSnapshot(positions: Array<{ id: string; title: string; targetQty: number; priceKopecks: number }>): MomentSnapshotItem[] {
  return positions.map((p) => ({ positionId: p.id, title: p.title, qty: p.targetQty, priceKopecks: p.priceKopecks }))
}

// ---------- работа с БД ----------

export interface WriteMomentEventInput {
  momentId: string
  type: MomentEventType
  orderRef?: string
  providerOperationId?: string
  refundAmountKopecks?: number
  refundedTotalKopecks?: number
  payload?: Record<string, unknown>
}

/**
 * Запись события в историю PM с дедупом по уникальному индексу.
 * Повторная операция (тот же momentId+type+providerOperationId) не создаёт дубль.
 */
export async function writeMomentEvent(tx: Tx, input: WriteMomentEventInput): Promise<{ created: boolean; id?: string }> {
  try {
    const event = await tx.personalMomentEvent.create({
      data: {
        momentId: input.momentId,
        type: input.type,
        orderRef: input.orderRef ?? null,
        providerOperationId: input.providerOperationId ?? null,
        refundAmountKopecks: input.refundAmountKopecks ?? null,
        refundedTotalKopecks: input.refundedTotalKopecks ?? null,
        payloadJson: input.payload ? JSON.stringify(input.payload) : null,
      },
    })
    return { created: true, id: event.id }
  } catch (error) {
    if (isUniqueViolation(error)) return { created: false } // событие уже записано (повторная доставка/конкурент)
    throw error
  }
}

export interface AttachMomentInput {
  orderId: string
  buyerId: string
  amountKopecks: number
  momentId: string
  positionIds?: string[]
}

/**
 * Связка заказа с моментом при чекауте (вызывается в транзакции создания заказа).
 * Канонический факт — PersonalMomentOrderLink (upsert по уникальной паре);
 * проекция — metadata.personal_moment; событие ORDER_CREATED — с дедупом.
 * Второй заказ не создаётся никогда: функция только связывает существующий заказ.
 */
export async function attachMomentToOrder(
  tx: Tx,
  input: AttachMomentInput
): Promise<{ linkCreated: boolean; linkId: string; snapshot: MomentSnapshotItem[] }> {
  const moment = await tx.personalMoment.findUnique({ where: { id: input.momentId } })
  if (!moment) throw new Error('PM_NOT_FOUND')
  if (moment.userId !== input.buyerId) throw new Error('PM_OWNER_MISMATCH')

  // позиции: явный список или все активные
  const positions = await tx.personalMomentPosition.findMany({
    where: { momentId: input.momentId, ...(input.positionIds?.length ? { id: { in: input.positionIds } } : { isActive: true }) },
    orderBy: { createdAt: 'asc' },
  })
  const snapshot = buildSnapshot(positions)

  const usedIds = positions.map((p) => p.id)
  let linkId: string
  let linkCreated: boolean
  try {
    const link = await tx.personalMomentOrderLink.create({
      data: {
        momentId: input.momentId,
        orderId: input.orderId,
        positionIdsJson: JSON.stringify(usedIds),
        amountKopecks: input.amountKopecks,
        status: 'ACTIVE',
      },
    })
    linkId = link.id
    linkCreated = true
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    const existing = await tx.personalMomentOrderLink.findUnique({
      where: { momentId_orderId: { momentId: input.momentId, orderId: input.orderId } },
    })
    if (!existing) throw error
    linkId = existing.id
    linkCreated = false
  }

  await tx.order.update({
    where: { id: input.orderId },
    data: {
      metadata: mergeOrderMomentMetadata(null, {
        momentId: input.momentId,
        positionIds: usedIds,
        snapshot,
        attachedAt: new Date().toISOString(),
      }),
    },
  })

  await writeMomentEvent(tx, {
    momentId: input.momentId,
    type: 'ORDER_CREATED',
    orderRef: input.orderId,
    providerOperationId: input.orderId,
    payload: { amountKopecks: input.amountKopecks, positions: snapshot },
  })

  return { linkCreated, linkId, snapshot }
}

/**
 * Освобождение связки «план праздника ↔ заказ» при отмене заказа ДО оплаты
 * (paymentStatus UNPAID): позиция плана не должна оставаться занятой
 * фантомным заказом. Денежные пути (возврат после оплаты) освобождают
 * связку в recordRefundJournal — здесь их не трогаем.
 * Событие дедуплицируется по (momentId, ORDER_CANCELLED, orderId).
 */
export async function releaseMomentLinkOnCancel(
  tx: Tx,
  input: { orderId: string; metadataJson: string | null; reason?: string | null }
): Promise<{ released: boolean; momentId?: string; positionsReleased?: number }> {
  const pm = parseOrderMomentMetadata(input.metadataJson)
  if (!pm?.momentId) return { released: false }
  const link = await tx.personalMomentOrderLink.updateMany({
    where: { momentId: pm.momentId, orderId: input.orderId, status: 'ACTIVE' },
    data: { status: 'RELEASED' },
  })
  if (link.count === 0) return { released: false, momentId: pm.momentId }
  const positionsReleased = (
    await tx.personalMomentPosition.updateMany({
      where: { momentId: pm.momentId, id: { in: pm.positionIds } },
      data: { isActive: true },
    })
  ).count
  await writeMomentEvent(tx, {
    momentId: pm.momentId,
    type: 'ORDER_CANCELLED',
    orderRef: input.orderId,
    providerOperationId: input.orderId,
    payload: { reason: input.reason ?? null },
  })
  return { released: true, momentId: pm.momentId, positionsReleased }
}

/**
 * ЗАЯВКА на факт возврата провайдера — ЕДИНСТВЕННЫЙ владелец записи возврата.
 * Дедуп по providerRefundId (уникальный индекс PaymentRefund): повторная
 * доставка webhook и конкурентные вызовы дают created:false, и financials
 * компенсации НЕ выполняются повторно. Вызывать ДО денежных компенсаций.
 */
export async function claimProviderRefund(
  tx: Tx,
  input: {
    paymentId: string
    providerRefundId: string
    amountKopecks: number
    reason?: string
    actorId?: string
  }
): Promise<{ created: boolean }> {
  try {
    await tx.paymentRefund.create({
      data: {
        paymentId: input.paymentId,
        providerRefundId: input.providerRefundId,
        amountKopecks: input.amountKopecks,
        status: 'SUCCEEDED',
        reason: input.reason ?? null,
        actorId: input.actorId ?? null,
      },
    })
    return { created: true }
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return { created: false } // возврат уже учтён (повторная доставка webhook / гонка)
  }
}

/**
 * Накопленная сумма подтверждённых возвратов платежа (Σ SUCCEEDED PaymentRefund).
 */
export async function succeededRefundsTotal(tx: Tx, paymentId: string): Promise<number> {
  const agg = await tx.paymentRefund.aggregate({
    where: { paymentId, status: 'SUCCEEDED' },
    _sum: { amountKopecks: true },
  })
  return agg._sum.amountKopecks ?? 0
}

export interface RefundJournalResult {
  state: RefundState
  positionsReleased: number
  linkReleased: boolean
  events: Array<{ created: boolean; type: MomentEventType }>
}

/**
 * Журнал возврата в истории PM (после успешной claim + финансовых компенсаций).
 * Частичный возврат НЕ освобождает позиции (isActive остаётся true);
 * только подтверждённый полный возврат снимает isActive и RELEASED связь.
 * События дедуплицируются по (momentId, type, providerRefundId).
 */
export async function recordRefundJournal(
  tx: Tx,
  input: {
    orderId: string
    paidKopecks: number
    priorSucceededKopecks: number
    providerRefundId: string
    refundAmountKopecks: number
    reason?: string
  }
): Promise<RefundJournalResult> {
  const state = computeRefundState(input.paidKopecks, input.priorSucceededKopecks, input.refundAmountKopecks)

  // связка может отсутствовать (заказ без PM) — события писать некуда
  const found = await tx.personalMomentOrderLink.findFirst({ where: { orderId: input.orderId }, orderBy: { createdAt: 'asc' } })

  const result: RefundJournalResult = {
    state,
    positionsReleased: 0,
    linkReleased: false,
    events: [],
  }
  if (!found) return result

  // события истории: частичный / полный
  if (!state.isFull) {
    const ev = await writeMomentEvent(tx, {
      momentId: found.momentId,
      type: 'ORDER_PARTIALLY_REFUNDED',
      orderRef: input.orderId,
      providerOperationId: input.providerRefundId,
      refundAmountKopecks: state.refundAmountKopecks,
      refundedTotalKopecks: state.accumulatedKopecks,
      payload: { reason: input.reason ?? null, paidKopecks: input.paidKopecks },
    })
    result.events.push({ created: ev.created, type: 'ORDER_PARTIALLY_REFUNDED' })
  } else {
    const ev = await writeMomentEvent(tx, {
      momentId: found.momentId,
      type: 'ORDER_FULLY_REFUNDED',
      orderRef: input.orderId,
      providerOperationId: input.providerRefundId,
      refundAmountKopecks: state.refundAmountKopecks,
      refundedTotalKopecks: state.accumulatedKopecks,
      payload: { reason: input.reason ?? null, paidKopecks: input.paidKopecks },
    })
    result.events.push({ created: ev.created, type: 'ORDER_FULLY_REFUNDED' })

    // полный подтверждённый возврат освобождает позиции и связь
    await tx.personalMomentOrderLink.update({
      where: { id: found.id },
      data: { status: 'RELEASED' },
    })
    result.linkReleased = true
    let positionIds: string[] = []
    try {
      positionIds = JSON.parse(found.positionIdsJson) as string[]
    } catch {
      positionIds = []
    }
    if (positionIds.length > 0) {
      const released = await tx.personalMomentPosition.updateMany({
        where: { id: { in: positionIds }, isActive: true },
        data: { isActive: false },
      })
      result.positionsReleased = released.count
    }
  }

  return result
}

/** Событие подтверждения платежа в истории PM (webhook-путь), дедуп по id платежа провайдера. */
export async function recordPaymentConfirmed(
  tx: Tx,
  input: { orderId: string; providerPaymentId: string }
): Promise<{ created: boolean }> {
  const found = await tx.personalMomentOrderLink.findFirst({ where: { orderId: input.orderId }, orderBy: { createdAt: 'asc' } })
  if (!found) return { created: false }
  const ev = await writeMomentEvent(tx, {
    momentId: found.momentId,
    type: 'PAYMENT_CONFIRMED',
    orderRef: input.orderId,
    providerOperationId: input.providerPaymentId,
    payload: { providerPaymentId: input.providerPaymentId },
  })
  return { created: ev.created }
}
