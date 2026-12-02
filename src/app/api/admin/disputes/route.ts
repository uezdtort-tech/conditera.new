import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, handleApiError } from '@/lib/auth'

// GET /api/admin/disputes — список споров для кабинета админа.
// Решение по спору принимается через PATCH /api/orders/[id]/dispute.
export async function GET() {
  try {
    await requireRole('ADMIN')

    const disputes = await db.dispute.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 50,
      include: {
        order: {
          select: {
            id: true,
            number: true,
            status: true,
            totalKopecks: true,
            buyer: { select: { id: true, name: true } },
            confectioner: { select: { id: true, name: true } },
          },
        },
        openedBy: { select: { id: true, name: true, role: true } },
      },
    })

    return NextResponse.json({ disputes })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
