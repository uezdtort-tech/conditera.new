import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireUser, handleApiError } from '@/lib/auth'

// Финансы мастера: каждая сумма связана с первичными заказами
export async function GET() {
  try {
    const user = await requireUser()
    const profile = await db.confectionerProfile.findUnique({ where: { userId: user.id } })
    const orders = await db.order.findMany({
      where: { confectionerId: user.id },
      select: {
        id: true, number: true, status: true, totalKopecks: true,
        itemsTotalKopecks: true, commissionKopecks: true, masterPayoutKopecks: true, createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    const paid = orders.filter((o) => !['AWAITING_PAYMENT', 'CANCELLED'].includes(o.status))
    const revenue = paid.reduce((s, o) => s + o.itemsTotalKopecks, 0)
    const commission = paid.reduce((s, o) => s + o.commissionKopecks, 0)

    return NextResponse.json({
      profile: profile ? {
        balanceKopecks: profile.balanceKopecks,
        escrowKopecks: profile.escrowKopecks,
        ratingAvg: profile.ratingAvg,
        ratingCount: profile.ratingCount,
        ordersDone: profile.ordersDone,
      } : null,
      revenueKopecks: revenue,
      commissionKopecks: commission,
      expectedPayoutKopecks: paid
        .filter((o) => !['COMPLETED'].includes(o.status))
        .reduce((s, o) => s + o.masterPayoutKopecks, 0),
      orders,
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
