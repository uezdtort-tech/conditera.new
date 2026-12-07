import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'

// Действия по закупке (волна 7):
//  - cancel            — закупщик-кондитер: резерв освобождается (одна запись RELEASE)
//  - supplier_confirm  — ТОЛЬКО поставщик: RESERVED → SUPPLIER_CONFIRMED
//  - confirm_delivery  — ТОЛЬКО поставщик: списание со склада (одна запись CONSUME);
//                        повторная доставка отклоняется (BAD_STATUS)

const actionSchema = z.object({
  action: z.enum(['cancel', 'supplier_confirm', 'confirm_delivery']),
  reason: z.string().max(500).optional(),
})

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const { action } = actionSchema.parse(await request.json())

    const order = await db.purchaseOrder.findUnique({ where: { id }, include: { rows: true } })
    if (!order) throw new ApiError(404, 'Закупка не найдена')

    const totalQty = order.rows.reduce((s, r) => s + r.qty, 0)

    if (action === 'cancel') {
      if (order.buyerId !== user.id) throw new ApiError(403, 'Отменить закупку может только закупщик')
      if (order.status === 'DELIVERED') throw new ApiError(409, 'BAD_STATUS: закупка уже доставлена — оформите возврат')
      if (order.status === 'CANCELLED') return NextResponse.json({ order }) // идемпотентно

      const updated = await db.$transaction(async (tx) => {
        for (const row of order.rows) {
          await tx.supplierItem.update({ where: { id: row.itemId }, data: { reservedQty: { decrement: row.qty } } })
        }
        // одна суммарная запись RELEASE на отмену
        await tx.stockJournal.create({
          data: { orderId: order.id, direction: 'RELEASE', qty: totalQty, note: `Резерв освобождён (отмена закупки)` },
        })
        return tx.purchaseOrder.update({ where: { id: order.id }, data: { status: 'CANCELLED' } })
      })
      await notify(order.supplierId, 'Закупка отменена', `Закупка отменена закупщиком; резерв освобождён.`, '/cabinet')
      return NextResponse.json({ order: updated })
    }

    // действия поставщика
    if (order.supplierId !== user.id) {
      throw new ApiError(403, 'Действие доступно только поставщику')
    }

    if (action === 'supplier_confirm') {
      if (order.status !== 'RESERVED') {
        throw new ApiError(409, `BAD_STATUS: подтверждение доступно для закупки в статусе RESERVED (сейчас ${order.status})`)
      }
      const updated = await db.purchaseOrder.update({
        where: { id: order.id },
        data: { status: 'SUPPLIER_CONFIRMED' },
        include: { rows: true },
      })
      await notify(order.buyerId, 'Закупка подтверждена поставщиком', 'Поставщик подтвердил заказ — ожидайте доставку.', '/cabinet')
      return NextResponse.json({ order: updated })
    }

    // confirm_delivery
    if (order.status !== 'SUPPLIER_CONFIRMED') {
      throw new ApiError(409, `BAD_STATUS: доставка доступна для закупки в статусе SUPPLIER_CONFIRMED (сейчас ${order.status})`)
    }
    const delivered = await db.$transaction(async (tx) => {
      for (const row of order.rows) {
        await tx.supplierItem.update({
          where: { id: row.itemId },
          data: { stockQty: { decrement: row.qty }, reservedQty: { decrement: row.qty } },
        })
      }
      // одна суммарная запись CONSUME на доставку
      await tx.stockJournal.create({
        data: { orderId: order.id, direction: 'CONSUME', qty: totalQty, note: 'Доставка подтверждена — склад списан' },
      })
      return tx.purchaseOrder.update({ where: { id: order.id }, data: { status: 'DELIVERED' } })
    })
    await notify(order.buyerId, 'Закупка доставлена', 'Поставщик подтвердил доставку — остатки списаны со склада.', '/cabinet')
    return NextResponse.json({ order: delivered })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Неизвестное действие закупки' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
