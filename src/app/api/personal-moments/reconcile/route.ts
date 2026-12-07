import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireRole, handleApiError } from '@/lib/auth'
import { reconcilePersonalMomentOrders } from '@/lib/pm/reconcile'

// Серверная сверка Order ↔ Personal Moments (только ADMIN; также вызывается
// кроном наблюдаемости). Идемпотентна: восстанавливает отсутствующую связь и
// событие order_created, НЕ создаёт второй заказ; при отсутствии позиций
// использует серверный снимок либо помечает заказ reconciliationRequired.

const schema = z.object({ orderId: z.string().optional() })

export async function POST(request: NextRequest) {
  try {
    await requireRole('ADMIN')
    const { orderId } = schema.parse(await request.json().catch(() => ({})))
    const report = await reconcilePersonalMomentOrders(orderId ? { orderId } : {})
    return NextResponse.json({ ok: true, report })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'orderId должен быть строкой' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
