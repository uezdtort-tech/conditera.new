import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { canTransition, PRODUCTION_STAGES, type ActorRole, type OrderStatus } from '@/lib/order-machine'
import { notify } from '@/lib/notify'
import { recordLedger, paymentLines, completionLines, refundLines } from '@/lib/ledger'
import { releaseMomentLinkOnCancel } from '@/lib/pm/moment-events'
import { directConfirmAppliesToOrder } from '@/lib/payments/order-payment'

async function getOrder(id: string, userId: string) {
  const order = await db.order.findUnique({
    where: { id },
    include: {
      buyer: { select: { id: true, name: true, phone: true } },
      confectioner: { select: { id: true, name: true, profile: { select: { displayName: true, city: true, bankDetails: true, paymentInstruction: true } } } },
      items: true,
      events: { orderBy: { createdAt: 'asc' } },
      stages: { orderBy: { seq: 'asc' } },
      review: true,
    },
  })
  if (!order) throw new ApiError(404, 'Заказ не найден')
  if (order.buyerId !== userId && order.confectionerId !== userId) throw new ApiError(403, 'Нет доступа к этому заказу')
  return order
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const order = await getOrder(id, user.id)
    return NextResponse.json({
      order,
      viewerRole: order.buyerId === user.id ? 'BUYER' : 'MASTER',
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// Действия по заказу — серверная машина состояний с проверкой роли
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const body = z
      .object({
        action: z.enum([
          'pay', 'accept', 'start_production', 'quality_check', 'ready',
          'schedule_handover', 'handover', 'confirm_completion', 'cancel',
          'confirm_direct_payment', // маршрут Б: кондитер подтвердил получение денег напрямую
        ]),
        code: z.string().optional(), // код подтверждения передачи
        reason: z.string().optional(),
      })
      .parse(await request.json())

    const order = await getOrder(id, user.id)
    const role: ActorRole = order.buyerId === user.id ? 'BUYER' : 'MASTER'
    const current = order.status as OrderStatus

    const applyTransition = async (next: OrderStatus, message: string) => {
      const transition = canTransition(current, next, role)
      if (!transition) {
        throw new ApiError(409, `Действие «${body.action}» недоступно для роли ${role} при статусе «${current}»`)
      }
      // КЛЮЧЕВОЙ ИНВАРИАНТ маршрута Б: деньги прямых платежей не проходили через
      // платформу — никаких проводок ledger и движений эскроу/баланса.
      const isPlatformOrder = order.paymentMethod === 'PLATFORM'
      const finalMessage = message ?? transition.message
      const updated = await db.$transaction(async (tx) => {
        // финансовые проводки двойной записи синхронно с переходом статуса
        if (next === 'PAID' && isPlatformOrder) {
          await tx.confectionerProfile.update({
            where: { userId: order.confectionerId },
            data: { escrowKopecks: { increment: order.masterPayoutKopecks } },
          })
          await recordLedger(tx, {
            businessType: 'ORDER_PAYMENT',
            businessId: order.id,
            idempotencyKey: `order-paid:${order.id}`,
            actorId: user.id,
            metadata: { orderNumber: order.number, action: body.action },
            lines: paymentLines(order),
          })
        }
        if (next === 'CANCELLED' && isPlatformOrder && ['PAID', 'ACCEPTED', 'IN_PRODUCTION', 'QUALITY_CHECK'].includes(current)) {
          await tx.confectionerProfile.update({
            where: { userId: order.confectionerId },
            data: { escrowKopecks: { decrement: order.masterPayoutKopecks } },
          })
          await recordLedger(tx, {
            businessType: 'ORDER_REFUND',
            businessId: order.id,
            idempotencyKey: `order-refund:${order.id}`,
            actorId: user.id,
            metadata: { orderNumber: order.number, reason: body.reason ?? null },
            lines: refundLines(order),
          })
        }
        if (next === 'COMPLETED') {
          if (isPlatformOrder) {
            await tx.confectionerProfile.update({
              where: { userId: order.confectionerId },
              data: {
                escrowKopecks: { decrement: order.masterPayoutKopecks },
                balanceKopecks: { increment: order.masterPayoutKopecks },
              },
            })
            await recordLedger(tx, {
              businessType: 'ORDER_COMPLETION',
              businessId: order.id,
              idempotencyKey: `order-complete:${order.id}`,
              actorId: user.id,
              metadata: { orderNumber: order.number },
              lines: completionLines(order),
            })
          }
          await tx.confectionerProfile.update({
            where: { userId: order.confectionerId },
            data: { ordersDone: { increment: 1 } },
          })
        }
        // Отмена ДО оплаты освобождает позиции плана праздника (линк ACTIVE→RELEASED);
        // после оплаты связку освобождает recordRefundJournal при полном возврате
        if (next === 'CANCELLED' && order.paymentStatus === 'UNPAID') {
          await releaseMomentLinkOnCancel(tx, {
            orderId: order.id,
            metadataJson: order.metadata,
            reason: body.reason ?? null,
          })
        }
        const updatedOrder = await tx.order.update({
          where: { id: order.id },
          data: {
            status: next,
            handoverCode:
              next === 'READY' && !order.handoverCode
                ? String(Math.floor(100000 + Math.random() * 900000))
                : undefined,
            events: { create: [{ status: next, actorRole: role, message: finalMessage }] },
          },
          include: { items: true, events: true, stages: true },
        })
        if (next === 'ACCEPTED') {
          const existingStages = await tx.productionStage.count({ where: { orderId: order.id } })
          if (existingStages === 0) {
            await tx.productionStage.createMany({
              data: PRODUCTION_STAGES.map((name, i) => ({
                orderId: order.id,
                name,
                seq: i,
                status: i === 0 ? 'DONE' : 'PENDING',
                doneAt: i === 0 ? new Date() : null,
              })),
            })
          }
        }
        return updatedOrder
      })
      return updated
    }

    let updated
    switch (body.action) {
      case 'pay': {
        if (role !== 'BUYER') throw new ApiError(403, 'Оплатить заказ может только покупатель')
        // кнопка «оплатить через платформу» — только для маршрута А
        if (order.paymentMethod !== 'PLATFORM') {
          throw new ApiError(409, 'Этот заказ оплачивается напрямую кондитеру — оплата кнопкой через платформу недоступна')
        }
        if (order.paymentStatus !== 'UNPAID') {
          throw new ApiError(409, 'Заказ уже оплачен')
        }
        // идемпотентная оплата: повторный вызов не создаёт второе списание
        if (current === 'AWAITING_PAYMENT') {
          updated = await applyTransition('PAID', 'Оплата прошла, средства зарезервированы на защищённом счёте сделки')
        } else {
          updated = order // уже оплачен — возвращаем как есть
        }
        await notify(order.confectionerId, 'Заказ оплачен', `Заказ ${order.number} оплачен, можно приступать к работе.`, '/')
        break
      }
      // ---------- Маршрут Б: кондитер подтверждает получение денег напрямую ----------
      case 'confirm_direct_payment': {
        if (role !== 'MASTER') throw new ApiError(403, 'Подтвердить получение оплаты может только кондитер')
        if (!directConfirmAppliesToOrder(order as never)) {
          throw new ApiError(409, 'Заказ не ждёт прямой оплаты или уже оплачен')
        }
        const confirmed = await db.$transaction(async (tx) => {
          // атомарная защита от двойного подтверждения: paymentStatus UNPAID → PAID
          const claimed = await tx.order.updateMany({
            where: { id: order.id, status: 'AWAITING_PAYMENT', paymentStatus: 'UNPAID' },
            data: { status: 'PAID', paymentStatus: 'PAID', paidAt: new Date() },
          })
          if (claimed.count === 0) throw new ApiError(409, 'Заказ уже оплачен')
          await tx.directPaymentLog.create({
            data: {
              orderId: order.id,
              method: order.paymentMethod, // DIRECT_BANK | DIRECT_CASH
              amountKopecks: order.totalKopecks, // вся сумма уходит кондитеру напрямую
              note: body.reason ?? null,
              confirmedById: user.id,
            },
          })
          return tx.order.update({
            where: { id: order.id },
            data: { events: { create: [{ status: 'PAID', actorRole: 'MASTER' as ActorRole, message: `Кондитер подтвердил получение ${order.paymentMethod === 'DIRECT_BANK' ? 'банковского перевода' : 'наличной оплаты'}` }] } },
            include: { items: true, events: true, stages: true },
          })
        })
        await notify(order.buyerId, 'Оплата подтверждена', `Кондитер подтвердил получение оплаты по заказу ${order.number}. Заказ в работе.`, `/orders/${order.id}`)
        updated = confirmed
        break
      }
      case 'accept':
        if (role !== 'MASTER') throw new ApiError(403, 'Принять заказ может только кондитер')
        updated = await applyTransition('ACCEPTED', 'Кондитер принял заказ в работу')
        await notify(order.buyerId, 'Заказ принят', `Кондитер принял заказ ${order.number} в работу.`, '/')
        break
      case 'start_production':
        updated = await applyTransition('IN_PRODUCTION', 'Производство началось')
        break
      case 'quality_check':
        updated = await applyTransition('QUALITY_CHECK', 'Изделие проходит проверку качества')
        break
      case 'ready':
        updated = await applyTransition('READY', 'Проверка пройдена, заказ готов к передаче')
        await notify(order.buyerId, 'Заказ готов', `Заказ ${order.number} готов. Код подтверждения передачи: ${updated.handoverCode}`, '/')
        break
      case 'schedule_handover':
        updated = await applyTransition('HANDOVER_PENDING', 'Передача назначена')
        break
      case 'handover': {
        if (role !== 'MASTER') throw new ApiError(403, 'Передачу фиксирует кондитер')
        // Одноразовый PIN покупателя обязателен (визуальный и процессный контракт п. 3.9)
        const code = typeof body?.code === 'string' ? body.code.trim() : ''
        if (!code) throw new ApiError(400, 'Введите код подтверждения передачи покупателя')
        if (!order.handoverCode || code !== order.handoverCode) {
          throw new ApiError(403, 'Код подтверждения не совпадает. Попросите покупателя назвать код из его заказа')
        }
        if (current === 'HANDOVER_PENDING' || current === 'READY') {
          if (current === 'READY') updated = await applyTransition('HANDOVER_PENDING', 'Передача назначена')
          const updated2 = await db.$transaction(async (tx) => {
            const o = await tx.order.update({
              where: { id: order.id },
              data: {
                status: 'HANDED_OVER',
                events: { create: [{ status: 'HANDED_OVER', actorRole: role, message: 'Изделие передано покупателю, код подтверждён' }] },
              },
              include: { items: true, events: true, stages: true },
            })
            return o
          })
          updated = updated2
          await notify(order.buyerId, 'Изделие передано', `Заказ ${order.number} передан. Подтвердите получение, чтобы завершить заказ.`, '/')
        } else {
          throw new ApiError(409, 'Заказ ещё не готов к передаче')
        }
        break
      }
      case 'confirm_completion': {
        if (role !== 'BUYER') throw new ApiError(403, 'Подтвердить получение может только покупатель')
        if (current !== 'HANDED_OVER') throw new ApiError(409, 'Сначала дождитесь передачи изделия')
        updated = await applyTransition('COMPLETED', 'Покупатель подтвердил передачу, расчёты завершены')
        await notify(order.confectionerId, 'Заказ завершён', `Заказ ${order.number} завершён, средства доступны к выплате.`, '/')
        break
      }
      case 'cancel':
        updated = await applyTransition('CANCELLED', body.reason || (role === 'BUYER' ? 'Заказ отменён покупателем' : 'Заказ отменён кондитером'))
        break
      default:
        throw new ApiError(400, 'Неизвестное действие')
    }

    return NextResponse.json({ order: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректное действие' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
