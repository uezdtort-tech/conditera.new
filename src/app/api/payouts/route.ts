import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, requireRole, handleApiError, ApiError } from '@/lib/auth'
import { recordLedger, payoutLines } from '@/lib/ledger'
import { notify } from '@/lib/notify'

const MIN_PAYOUT_KOPECKS = 50000 // 500 ₽ — минимальная сумма выплаты

function maskDestination(destination: string): string {
  const digits = destination.replace(/\D/g, '')
  if (digits.length >= 4) return `**** ${digits.slice(-4)}`
  return '****'
}

// GET — список выплат кондитера
export async function GET() {
  try {
    const user = await requireUser()
    const payouts = await db.payout.findMany({
      where: { confectionerId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    const profile = await db.confectionerProfile.findUnique({ where: { userId: user.id } })
    return NextResponse.json({
      payouts,
      balanceKopecks: profile?.balanceKopecks ?? 0,
      escrowKopecks: profile?.escrowKopecks ?? 0,
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// POST — запрос выплаты. Сервер проверяет доступный остаток и идемпотентность.
// Выплата создаётся в статусе REQUESTED: списание баланса происходит атомарно,
// проводки ledger записываются в той же транзакции БД.
export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('CONFECTIONER')
    const body = z
      .object({
        amountKopecks: z.number().int().positive(),
        destination: z.string().min(4).max(120),
        idempotencyKey: z.string().min(8).max(100),
      })
      .parse(await request.json())

    if (body.amountKopecks < MIN_PAYOUT_KOPECKS) {
      throw new ApiError(400, `Минимальная сумма выплаты — ${MIN_PAYOUT_KOPECKS / 100} ₽`)
    }

    const existing = await db.payout.findUnique({ where: { idempotencyKey: body.idempotencyKey } })
    if (existing && existing.confectionerId === user.id) {
      return NextResponse.json({ payout: existing, idempotent: true })
    }

    const payout = await db.$transaction(async (tx) => {
      const profile = await tx.confectionerProfile.findUnique({ where: { userId: user.id } })
      if (!profile) throw new ApiError(404, 'Профиль кондитера не найден')
      if (profile.balanceKopecks < body.amountKopecks) {
        throw new ApiError(409, 'Сумма выплаты превышает доступный остаток')
      }
      await tx.confectionerProfile.update({
        where: { userId: user.id },
        data: { balanceKopecks: { decrement: body.amountKopecks } },
      })
      const created = await tx.payout.create({
        data: {
          confectionerId: user.id,
          amountKopecks: body.amountKopecks,
          status: 'REQUESTED',
          destination: maskDestination(body.destination),
          idempotencyKey: body.idempotencyKey,
        },
      })
      await recordLedger(tx, {
        businessType: 'PAYOUT',
        businessId: created.id,
        idempotencyKey: `payout:${created.id}`,
        actorId: user.id,
        metadata: { destination: maskDestination(body.destination) },
        lines: payoutLines({ payoutId: created.id, amountKopecks: body.amountKopecks }),
      })
      return created
    })

    return NextResponse.json({ payout })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Проверьте данные выплаты' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// PATCH — отмена запроса выплаты кондитером (средства возвращаются компенсирующей проводкой)
export async function PATCH(request: NextRequest) {
  try {
    const user = await requireRole('CONFECTIONER')
    const { payoutId } = z.object({ payoutId: z.string().min(1) }).parse(await request.json())

    const result = await db.$transaction(async (tx) => {
      const payout = await tx.payout.findUnique({ where: { id: payoutId } })
      if (!payout) throw new ApiError(404, 'Выплата не найдена')
      if (payout.confectionerId !== user.id) throw new ApiError(403, 'Это не ваша выплата')
      if (payout.status !== 'REQUESTED') {
        throw new ApiError(409, 'Отменить можно только выплату в статусе «Запрошена»')
      }
      await tx.confectionerProfile.update({
        where: { userId: user.id },
        data: { balanceKopecks: { increment: payout.amountKopecks } },
      })
      const updated = await tx.payout.update({
        where: { id: payout.id },
        data: { status: 'CANCELLED', processedAt: new Date() },
      })
      await recordLedger(tx, {
        businessType: 'PAYOUT_CANCEL',
        businessId: payout.id,
        idempotencyKey: `payout-cancel:${payout.id}`,
        actorId: user.id,
        metadata: {},
        lines: [
          { accountCode: 'EXTERNAL_PAYOUT', direction: 'debit', amountKopecks: payout.amountKopecks, payoutId: payout.id },
          { accountCode: 'MASTER_BALANCE', direction: 'credit', amountKopecks: payout.amountKopecks, payoutId: payout.id },
        ],
      })
      return updated
    })

    await notify(user.id, 'Выплата отменена', `Запрос выплаты на ${result.amountKopecks / 100} ₽ отменён, средства возвращены в баланс.`, '/')

    return NextResponse.json({ payout: result })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
