import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, handleApiError } from '@/lib/auth'

// GET /api/admin/overview — сводка платформы для кабинета админа.
// Реальные агрегаты из БД, без моков. Только для ADMIN.
export async function GET() {
  try {
    await requireRole('ADMIN')

    const [usersByRole, totalProducts, activeProducts, ordersByStatus, ordersTotal, finance, disputesOpen, pendingVerifications, payoutsByStatus] =
      await Promise.all([
        db.user.groupBy({ by: ['role'], _count: { _all: true } }),
        db.product.count(),
        db.product.count({ where: { isActive: true } }),
        db.order.groupBy({ by: ['status'], _count: { _all: true } }),
        db.order.count(),
        db.order.aggregate({
          _sum: { totalKopecks: true, commissionKopecks: true, masterPayoutKopecks: true },
          where: { status: { notIn: ['CANCELLED', 'AWAITING_PAYMENT'] } },
        }),
        db.dispute.count({ where: { status: 'OPEN' } }),
        db.confectionerProfile.count({ where: { verified: false } }),
        db.payout.groupBy({ by: ['status'], _count: { _all: true } }),
      ])

    // эскроу и балансы кондитеров — из профилей (факт по модели ConfectionerProfile)
    const balances = await db.confectionerProfile.aggregate({
      _sum: { balanceKopecks: true, escrowKopecks: true },
    })

    return NextResponse.json({
      usersByRole: usersByRole.map((g) => ({ role: g.role, count: g._count._all })),
      usersTotal: usersByRole.reduce((s, g) => s + g._count._all, 0),
      products: { total: totalProducts, active: activeProducts },
      orders: {
        total: ordersTotal,
        byStatus: ordersByStatus.map((g) => ({ status: g.status, count: g._count._all })),
      },
      finance: {
        gmvKopecks: finance._sum.totalKopecks ?? 0,
        commissionKopecks: finance._sum.commissionKopecks ?? 0,
        masterPayoutKopecks: finance._sum.masterPayoutKopecks ?? 0,
        escrowKopecks: balances._sum.escrowKopecks ?? 0,
        confectionerBalanceKopecks: balances._sum.balanceKopecks ?? 0,
      },
      disputesOpen,
      pendingVerifications,
      payoutsByStatus: payoutsByStatus.map((g) => ({ status: g.status, count: g._count._all })),
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
