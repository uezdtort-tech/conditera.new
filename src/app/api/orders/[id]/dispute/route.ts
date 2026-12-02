import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'
import { recordLedger } from '@/lib/ledger'

async function getOrderWithDispute(id: string, userId: string, isAdmin = false) {
  const order = await db.order.findUnique({
    where: { id },
    include: { dispute: { include: { events: { orderBy: { createdAt: 'asc' } } } } },
  })
  if (!order) throw new ApiError(404, 'Заказ не найден')
  if (!isAdmin && order.buyerId !== userId && order.confectionerId !== userId) {
    throw new ApiError(403, 'Нет доступа к этому заказу')
  }
  return order
}

// GET — детали спора по заказу
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const order = await getOrderWithDispute(id, user.id, user.role === 'ADMIN')
    return NextResponse.json({ dispute: order.dispute })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// POST — открытие спора (покупатель или кондитер по своему заказу)
// Спор фиксирует предмет, описание и сумму под риском; средства остаются
// заблокированными в эскроу до решения уполномоченного сотрудника.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const order = await getOrderWithDispute(id, user.id, user.role === 'ADMIN')
    if (order.dispute) throw new ApiError(409, 'Спор по этому заказу уже открыт')

    const body = z
      .object({
        subject: z.string().min(5).max(120),
        description: z.string().min(10).max(3000),
      })
      .parse(await request.json())

    const actorRole = order.buyerId === user.id ? 'BUYER' : 'MASTER'

    const dispute = await db.$transaction(async (tx) => {
      const created = await tx.dispute.create({
        data: {
          orderId: order.id,
          openedById: user.id,
          subject: body.subject,
          description: body.description,
          amountAtRiskKopecks: order.totalKopecks,
          status: 'OPEN',
          events: {
            create: [
              {
                actorRole,
                message: `Спор открыт (${actorRole === 'BUYER' ? 'покупателем' : 'кондитером'}): ${body.subject}`,
              },
            ],
          },
        },
      })
      if (order.status !== 'DISPUTED') {
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'DISPUTED',
            events: { create: [{ status: 'DISPUTED', actorRole, message: `Открыт спор: ${body.subject}` }] },
          },
        })
      }
      return created
    })

    const counterpartyId = actorRole === 'BUYER' ? order.confectionerId : order.buyerId
    await notify(counterpartyId, 'Открыт спор', `По заказу ${order.number} открыт спор: ${body.subject}. Средства заблокированы до решения.`, '/')

    return NextResponse.json({ dispute })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите предмет и описание спора (минимум 10 символов)' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// PATCH — сообщение в таймлайн спора или решение (только ADMIN)
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const order = await getOrderWithDispute(id, user.id, user.role === 'ADMIN')
    const dispute = order.dispute
    if (!dispute) throw new ApiError(404, 'Спор не найден')

    const body = z
      .object({
        action: z.enum(['comment', 'resolve_for_buyer', 'resolve_for_seller']),
        message: z.string().max(2000).optional(),
        resolution: z.string().min(5).max(2000).optional(),
      })
      .parse(await request.json())

    const actorRole = order.buyerId === user.id ? 'BUYER' : order.confectionerId === user.id ? 'MASTER' : 'SYSTEM'

    if (body.action === 'comment') {
      if (!body.message) throw new ApiError(400, 'Сообщение не может быть пустым')
      await db.disputeEvent.create({
        data: { disputeId: dispute.id, actorRole, message: body.message },
      })
      return NextResponse.json({ ok: true })
    }

    // решение спора — только администратор платформы
    if (user.role !== 'ADMIN') {
      throw new ApiError(403, 'Решение по спору принимает администратор платформы')
    }
    if (dispute.status !== 'OPEN') throw new ApiError(409, 'Спор уже решён')
    if (!body.resolution) throw new ApiError(400, 'Укажите обоснование решения')

    const forBuyer = body.action === 'resolve_for_buyer'

    const updated = await db.$transaction(async (tx) => {
      // финансовое следствие: возврат покупателю или release средств мастеру
      if (forBuyer && ['PAID', 'ACCEPTED', 'IN_PRODUCTION', 'QUALITY_CHECK', 'READY', 'HANDOVER_PENDING', 'HANDED_OVER', 'DISPUTED'].includes(order.status)) {
        await tx.confectionerProfile.update({
          where: { userId: order.confectionerId },
          data: { escrowKopecks: { decrement: order.masterPayoutKopecks } },
        })
        await recordLedger(tx as Prisma.TransactionClient, {
          businessType: 'DISPUTE_REFUND',
          businessId: dispute.id,
          idempotencyKey: `dispute-refund:${dispute.id}`,
          actorId: user.id,
          metadata: { orderNumber: order.number },
          lines: [
            { accountCode: 'MASTER_ESCROW', direction: 'debit', amountKopecks: order.masterPayoutKopecks, orderId: order.id },
            { accountCode: 'PLATFORM_COMMISSION', direction: 'debit', amountKopecks: order.commissionKopecks, orderId: order.id },
            { accountCode: 'SERVICE_FEE', direction: 'debit', amountKopecks: order.totalKopecks - order.masterPayoutKopecks - order.commissionKopecks, orderId: order.id },
            { accountCode: 'BUYER_PAID', direction: 'credit', amountKopecks: order.totalKopecks, orderId: order.id },
          ],
        })
      }
      if (!forBuyer && order.status === 'DISPUTED') {
        await tx.confectionerProfile.update({
          where: { userId: order.confectionerId },
          data: {
            escrowKopecks: { decrement: order.masterPayoutKopecks },
            balanceKopecks: { increment: order.masterPayoutKopecks },
          },
        })
        await recordLedger(tx as Prisma.TransactionClient, {
          businessType: 'DISPUTE_RELEASE',
          businessId: dispute.id,
          idempotencyKey: `dispute-release:${dispute.id}`,
          actorId: user.id,
          metadata: { orderNumber: order.number },
          lines: [
            { accountCode: 'MASTER_ESCROW', direction: 'debit', amountKopecks: order.masterPayoutKopecks, orderId: order.id },
            { accountCode: 'MASTER_BALANCE', direction: 'credit', amountKopecks: order.masterPayoutKopecks, orderId: order.id },
          ],
        })
      }

      await tx.disputeEvent.create({
        data: { disputeId: dispute.id, actorRole: 'SYSTEM', message: `Решение: ${body.resolution}` },
      })
      const d = await tx.dispute.update({
        where: { id: dispute.id },
        data: {
          status: forBuyer ? 'RESOLVED_FOR_BUYER' : 'RESOLVED_FOR_SELLER',
          resolution: body.resolution,
          resolvedAt: new Date(),
        },
        include: { events: { orderBy: { createdAt: 'asc' } } },
      })
      if (order.status === 'DISPUTED') {
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: forBuyer ? 'CANCELLED' : 'COMPLETED',
            events: {
              create: [
                {
                  status: forBuyer ? 'CANCELLED' : 'COMPLETED',
                  actorRole: 'SYSTEM',
                  message: forBuyer
                    ? 'Спор решён в пользу покупателя, средства возвращены'
                    : 'Спор решён в пользу исполнителя, заказ завершён',
                },
              ],
            },
          },
        })
        if (!forBuyer) {
          await tx.confectionerProfile.update({
            where: { userId: order.confectionerId },
            data: { ordersDone: { increment: 1 } },
          })
        }
      }
      return d
    })

    await notify(order.buyerId, 'Спор решён', `По заказу ${order.number} принято решение по спору.`, '/')
    await notify(order.confectionerId, 'Спор решён', `По заказу ${order.number} принято решение по спору.`, '/')

    return NextResponse.json({ dispute: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Проверьте данные решения' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
