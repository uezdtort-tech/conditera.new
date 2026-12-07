// ============================================================================
// Сверка Order ↔ Personal Moments (восстановление связи после сбоя).
//
// Гарантии:
//  - НЕ создаёт второй заказ: сверка только связывает существующий заказ;
//  - проверяет владельца (moment.userId === order.buyerId) и снимок позиций;
//  - отсутствующую связь и событие ORDER_CREATED восстанавливает (дедуп
//    уникальными индексами — повторная сверка идемпотентна);
//  - если order_items отсутствуют: восстанавливает их из серверного снимка
//    (metadata.personal_moment.snapshot) или помечает заказ
//    reconciliationRequired — но никогда не считает его «полностью оформленным».
// ============================================================================

import { db } from '../db'
import {
  parseOrderMomentMetadata,
  writeMomentEvent,
  type MomentSnapshotItem,
  type OrderMomentMetadata,
} from './moment-events'

// ---------- чистые решения (unit-тестируются) ----------

export type ReconcileAction =
  | 'SKIP_NO_PM_PROJECTION'
  | 'FLAG_MOMENT_MISSING'
  | 'FLAG_OWNER_MISMATCH'
  | 'RESTORE_LINK'
  | 'RESTORE_ITEMS_FROM_SNAPSHOT'
  | 'FLAG_NO_SNAPSHOT'
  | 'OK_LINK_PRESENT'

export interface ReconcileDecisionInput {
  meta: OrderMomentMetadata | null
  moment: { userId: string } | null
  order: { buyerId: string }
  itemCount: number
  linkExists: boolean
}

/** Что нужно сделать с заказом по итогам сверки (в порядке выполнения). */
export function decideReconciliation(input: ReconcileDecisionInput): ReconcileAction[] {
  if (!input.meta) return ['SKIP_NO_PM_PROJECTION']
  const actions: ReconcileAction[] = []
  if (!input.moment) return ['FLAG_MOMENT_MISSING']
  if (input.moment.userId !== input.order.buyerId) return ['FLAG_OWNER_MISMATCH']
  if (!input.linkExists) actions.push('RESTORE_LINK')
  if (input.itemCount === 0) {
    if (input.meta.snapshot.length > 0) actions.push('RESTORE_ITEMS_FROM_SNAPSHOT')
    else actions.push('FLAG_NO_SNAPSHOT')
  }
  if (actions.length === 0) actions.push('OK_LINK_PRESENT')
  return actions
}

// ---------- исполнение в БД ----------

export interface ReconcileReport {
  checked: number
  linksRestored: number
  eventsRestored: number
  itemsRestored: number
  flagged: number
  ownerMismatches: number
  missingMoments: number
  skipped: number
  details: Array<{ orderId: string; momentId?: string; actions: ReconcileAction[] }>
}

/**
 * Серверная сверка: находит заказы с проекцией metadata.personal_moment,
 * проверяет владельца и снимок, восстанавливает отсутствующую связь,
 * событие ORDER_CREATED и (при наличии снимка) позиции.
 * Идемпотентна: повторный вызов ничего не дублирует.
 */
export async function reconcilePersonalMomentOrders(options: { orderId?: string } = {}): Promise<ReconcileReport> {
  const report: ReconcileReport = {
    checked: 0,
    linksRestored: 0,
    eventsRestored: 0,
    itemsRestored: 0,
    flagged: 0,
    ownerMismatches: 0,
    missingMoments: 0,
    skipped: 0,
    details: [],
  }

  const orders = await db.order.findMany({
    where: { metadata: { contains: 'personal_moment' }, ...(options.orderId ? { id: options.orderId } : {}) },
    include: { items: { select: { id: true } }, momentLinks: true },
    orderBy: { createdAt: 'asc' },
    take: 500,
  })

  for (const order of orders) {
    report.checked += 1
    const meta = parseOrderMomentMetadata(order.metadata)
    const moment = meta ? await db.personalMoment.findUnique({ where: { id: meta.momentId } }) : null
    const linkExists = order.momentLinks.some((l) => l.momentId === meta?.momentId)

    const actions = decideReconciliation({
      meta,
      moment: moment ? { userId: moment.userId } : null,
      order: { buyerId: order.buyerId },
      itemCount: order.items.length,
      linkExists,
    })

    if (actions.includes('SKIP_NO_PM_PROJECTION')) {
      report.skipped += 1
      report.details.push({ orderId: order.id, actions })
      continue
    }

    report.details.push({ orderId: order.id, momentId: meta?.momentId, actions })

    for (const action of actions) {
      if (action === 'FLAG_MOMENT_MISSING') {
        report.missingMoments += 1
        report.flagged += 1
        await db.order.update({
          where: { id: order.id },
          data: { metadata: JSON.stringify({ personal_moment: { ...meta, reconciliationRequired: true } }) },
        })
        continue
      }
      if (action === 'FLAG_OWNER_MISMATCH') {
        report.ownerMismatches += 1
        report.flagged += 1
        // связь не трогаем: чужой момент восстанавливать нельзя — только флаг
        await db.order.update({
          where: { id: order.id },
          data: { metadata: JSON.stringify({ personal_moment: { ...meta, reconciliationRequired: true, ownerMismatch: true } }) },
        })
        continue
      }
      if (action === 'RESTORE_LINK') {
        const created = await db.personalMomentOrderLink.create({
          data: {
            momentId: meta!.momentId,
            orderId: order.id,
            positionIdsJson: JSON.stringify(meta!.positionIds),
            amountKopecks: order.totalKopecks,
            status: order.paymentStatus === 'REFUNDED' ? 'RELEASED' : 'ACTIVE',
          },
        }).catch((error: unknown) => {
          // конкурентная сверка/повтор: уникальная пара не даст дубля
          if (typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002') return null
          throw error
        })
        if (created) {
          report.linksRestored += 1
          await writeMomentEvent(db, {
            momentId: meta!.momentId,
            type: 'LINK_RESTORED',
            orderRef: order.id,
            providerOperationId: order.id,
            payload: { restoredBy: 'reconcile', paymentStatus: order.paymentStatus },
          })
        }
        // событие ORDER_CREATED восстанавливаем всегда (дедуп безопасен)
        const ev = await writeMomentEvent(db, {
          momentId: meta!.momentId,
          type: 'ORDER_CREATED',
          orderRef: order.id,
          providerOperationId: order.id,
          payload: { restoredBy: 'reconcile', amountKopecks: order.totalKopecks },
        })
        if (ev.created) report.eventsRestored += 1
        continue
      }
      if (action === 'RESTORE_ITEMS_FROM_SNAPSHOT') {
        const snapshot: MomentSnapshotItem[] = meta!.snapshot
        for (const item of snapshot) {
          const exists = await db.orderItem.findFirst({
            where: { orderId: order.id, titleSnapshot: item.title, priceKopecks: item.priceKopecks, qty: item.qty },
            select: { id: true },
          })
          if (exists) continue // уже есть (частичное восстановление)
          await db.orderItem.create({
            data: {
              orderId: order.id,
              productId: null,
              titleSnapshot: item.title,
              qty: item.qty,
              priceKopecks: item.priceKopecks,
              isCustom: false,
            },
          })
          report.itemsRestored += 1
        }
        await db.order.update({
          where: { id: order.id },
          data: {
            metadata: JSON.stringify({
              personal_moment: { ...meta, reconciliationRestoredAt: new Date().toISOString() },
            }),
          },
        })
        continue
      }
      if (action === 'FLAG_NO_SNAPSHOT') {
        report.flagged += 1
        await db.order.update({
          where: { id: order.id },
          data: {
            metadata: JSON.stringify({
              personal_moment: { ...meta, reconciliationRequired: true, noSnapshot: true },
            }),
          },
        })
        continue
      }
      // OK_LINK_PRESENT — ничего не требуется
    }
  }

  return report
}
