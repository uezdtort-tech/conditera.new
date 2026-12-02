import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, handleApiError } from '@/lib/auth'

// GET /api/admin/ledger — журнал финансовых транзакций (двойная запись).
// Только для ADMIN: сводка по счетам + последние транзакции с проводками.
export async function GET(request: NextRequest) {
  try {
    await requireRole('ADMIN')
    const take = Math.min(Number(request.nextUrl.searchParams.get('take') ?? 50) || 50, 100)

    const [entriesByAccount, transactions] = await Promise.all([
      db.financialLedgerEntry.groupBy({
        by: ['accountCode', 'direction'],
        _sum: { amountKopecks: true },
        _count: { _all: true },
      }),
      db.financialTransaction.findMany({
        orderBy: { createdAt: 'desc' },
        take,
        include: {
          entries: { select: { accountCode: true, direction: true, amountKopecks: true } },
        },
      }),
    ])

    // компактная сводка: код счёта → обороты debit/credit
    const summary: Record<string, { debitKopecks: number; creditKopecks: number; entries: number }> = {}
    for (const g of entriesByAccount) {
      const row = (summary[g.accountCode] ??= { debitKopecks: 0, creditKopecks: 0, entries: 0 })
      if (g.direction === 'debit') row.debitKopecks += g._sum.amountKopecks ?? 0
      else row.creditKopecks += g._sum.amountKopecks ?? 0
      row.entries += g._count._all
    }

    return NextResponse.json({ summary, transactions })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
