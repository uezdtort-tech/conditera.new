import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'

// Закупки кондитера у поставщика (волна 7). Резервы остатков: заказ резервирует
// количество (reservedQty), подтверждение поставщика фиксирует, доставка
// списывает со склада (StockJournal CONSUME). Отмена освобождает резерв.
// Журнал движения склада пишется по одному суммарному RELEASE/CONSUME на действие.

const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  rows: z
    .array(z.object({ itemId: z.string().min(1), qty: z.number().int().min(1).max(100000) }))
    .min(1)
    .max(50),
})

export async function GET() {
  try {
    const user = await requireRole(['CONFECTIONER', 'SUPPLIER', 'ADMIN'])
    const orders = await db.purchaseOrder.findMany({
      where: user.role === 'SUPPLIER' ? { supplierId: user.id } : { buyerId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { rows: true },
      take: 100,
    })
    return NextResponse.json({ orders })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(['CONFECTIONER', 'ADMIN'])
    const data = purchaseSchema.parse(await request.json())

    const duplicateIds = data.rows.map((r) => r.itemId).filter((id, i, arr) => arr.indexOf(id) !== i)
    if (duplicateIds.length > 0) {
      throw new ApiError(400, 'DUPLICATE_ROW: товар указан в нескольких строках закупки')
    }

    const supplier = await db.user.findUnique({ where: { id: data.supplierId }, select: { id: true, name: true, role: true } })
    if (!supplier) throw new ApiError(404, 'Поставщик не найден')

    const items = await db.supplierItem.findMany({
      where: { id: { in: data.rows.map((r) => r.itemId) }, supplierId: data.supplierId },
    })
    if (items.length !== new Set(data.rows.map((r) => r.itemId)).size) {
      throw new ApiError(404, 'Часть товаров не найдена у этого поставщика')
    }

    // проверка остатков-резервов: доступно = stockQty - reservedQty
    const shortages: string[] = []
    for (const row of data.rows) {
      const item = items.find((i) => i.id === row.itemId) as (typeof items)[number]
      if (!item.isActive) shortages.push(`${item.title}: товар снят с продажи`)
      const available = item.stockQty - item.reservedQty
      if (row.qty > available) {
        shortages.push(`${item.title}: недостаточно остатка (доступно ${available} ${item.unit})`)
      }
    }
    if (shortages.length > 0) throw new ApiError(409, `Недостаточно остатка: ${shortages.join('; ')}`)

    const purchase = await db.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.create({
        data: {
          buyerId: user.id,
          supplierId: data.supplierId,
          status: 'RESERVED',
          totalKopecks: data.rows.reduce((sum, r) => {
            const item = items.find((i) => i.id === r.itemId) as (typeof items)[number]
            return sum + item.priceKopecks * r.qty
          }, 0),
        },
      })
      for (const row of data.rows) {
        const item = items.find((i) => i.id === row.itemId) as (typeof items)[number]
        await tx.purchaseRow.create({
          data: {
            orderId: order.id,
            itemId: item.id,
            titleSnapshot: item.title,
            unitSnapshot: item.unit,
            priceKopecks: item.priceKopecks,
            qty: row.qty,
          },
        })
        await tx.supplierItem.update({ where: { id: item.id }, data: { reservedQty: { increment: row.qty } } })
        await tx.stockJournal.create({
          data: { orderId: order.id, itemId: item.id, direction: 'RESERVE', qty: row.qty, note: `Резерв под закупку (${item.title})` },
        })
      }
      return order
    })

    await notify(
      data.supplierId,
      'Новая закупка с резервом',
      `Кондитер зарезервировал ${data.rows.length} товар(ов). Подтвердите заказ поставщика.`,
      '/cabinet'
    )

    const created = await db.purchaseOrder.findUnique({ where: { id: purchase.id }, include: { rows: true } })
    return NextResponse.json({ order: created }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Укажите поставщика и строки закупки' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
