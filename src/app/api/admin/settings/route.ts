// ============================================================================
// Глобальные платёжные настройки — только ADMIN.
// GET  /api/admin/settings — текущие настройки + режим контура + журнал
//      последних изменений.
// PATCH /api/admin/settings — переключение тумблеров. Каждое изменённое
//      значение пишется в SettingAuditLog (scope PAYMENT_METHODS).
// Отключение метода влияет только на НОВЫЕ заказы; существующие заказы
// (в т.ч. ожидающие оплаты) сохраняют выбранный способ.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, handleApiError } from '@/lib/auth'
import { paymentsMode } from '@/lib/payments/config'
import { getPlatformSettings } from '@/lib/payments/server'

const patchSchema = z.object({
  platformPaymentsEnabled: z.boolean().optional(),
  directBankEnabled: z.boolean().optional(),
  directCashEnabled: z.boolean().optional(),
})

const KEYS = ['platformPaymentsEnabled', 'directBankEnabled', 'directCashEnabled'] as const

export async function GET() {
  try {
    await requireRole('ADMIN')
    const [settings, audit] = await Promise.all([
      getPlatformSettings(),
      db.settingAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { actor: { select: { name: true, email: true } } },
      }),
    ])
    return NextResponse.json({
      settings: {
        platformPaymentsEnabled: settings.platformPaymentsEnabled,
        directBankEnabled: settings.directBankEnabled,
        directCashEnabled: settings.directCashEnabled,
        updatedAt: settings.updatedAt,
      },
      paymentsMode: paymentsMode(), // live | sandbox | disabled — без секретов
      audit,
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireRole('ADMIN')
    const body = patchSchema.parse(await request.json())
    const changes = KEYS.filter((k) => body[k] !== undefined)
    if (changes.length === 0) {
      return NextResponse.json({ error: 'Не передано ни одного изменения' }, { status: 400 })
    }

    const result = await db.$transaction(async (tx) => {
      const current = await tx.platformSettings.upsert({
        where: { id: 'default' },
        create: { id: 'default' },
        update: {},
      })
      // Prisma не принимает undefined-значения: собираем data явно
      const data: Record<string, boolean | string | undefined> = { updatedById: admin.id }
      for (const key of changes) data[key] = body[key] as boolean
      const updated = await tx.platformSettings.update({
        where: { id: 'default' },
        data,
      })
      const auditRows = changes.map((key) => ({
        scope: 'PAYMENT_METHODS',
        key,
        oldValue: JSON.stringify(current[key]),
        newValue: JSON.stringify(updated[key]),
        actorId: admin.id,
      }))
      await tx.settingAuditLog.createMany({ data: auditRows })
      return { updated, auditRows }
    })

    return NextResponse.json({
      settings: {
        platformPaymentsEnabled: result.updated.platformPaymentsEnabled,
        directBankEnabled: result.updated.directBankEnabled,
        directCashEnabled: result.updated.directCashEnabled,
        updatedAt: result.updated.updatedAt,
      },
      changed: result.auditRows.map((r) => ({ key: r.key, from: r.oldValue, to: r.newValue })),
    })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректные значения настроек' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
