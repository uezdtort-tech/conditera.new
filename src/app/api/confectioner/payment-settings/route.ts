// ============================================================================
// Платёжные настройки кондитера.
// GET /api/confectioner/payment-settings — свои настройки + глобальные
//      настройки платформы + итоговая матрица доступности способов
//      (кондитер НЕ может включить способ, отключённый админом: UI показывает
//      причины, PUT игнорирует такие попытки).
// PUT /api/confectioner/payment-settings — реквизиты, инструкция покупателю,
//      согласие принимать способы. Требуется заполненный профиль.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, handleApiError, ApiError } from '@/lib/auth'
import { paymentsMode } from '@/lib/payments/config'
import { getPlatformSettings } from '@/lib/payments/server'
import { resolveAvailableMethods, PAYMENT_METHOD_LABELS } from '@/lib/payments/methods'

const putSchema = z.object({
  bankDetails: z.string().max(500).optional(),
  paymentInstruction: z.string().max(500).optional(),
  acceptPlatform: z.boolean().optional(),
  acceptDirectBank: z.boolean().optional(),
  acceptDirectCash: z.boolean().optional(),
})

function buildResolution(settings: { platformPaymentsEnabled: boolean; directBankEnabled: boolean; directCashEnabled: boolean }, profile: { acceptPlatform: boolean; acceptDirectBank: boolean; acceptDirectCash: boolean; bankDetails: string | null }) {
  const resolution = resolveAvailableMethods(settings, {
    acceptPlatform: profile.acceptPlatform,
    acceptDirectBank: profile.acceptDirectBank,
    acceptDirectCash: profile.acceptDirectCash,
    hasBankDetails: Boolean(profile.bankDetails && profile.bankDetails.trim().length >= 5),
  })
  return {
    available: resolution.available,
    defaultMethod: resolution.defaultMethod,
    reasons: resolution.reasons,
    labels: PAYMENT_METHOD_LABELS,
  }
}

export async function GET() {
  try {
    const user = await requireRole('CONFECTIONER')
    const [profile, settings] = await Promise.all([
      db.confectionerProfile.findUnique({ where: { userId: user.id } }),
      getPlatformSettings(),
    ])
    if (!profile) throw new ApiError(404, 'Сначала заполните профиль кондитера')
    return NextResponse.json({
      settings: {
        bankDetails: profile.bankDetails,
        paymentInstruction: profile.paymentInstruction,
        acceptPlatform: profile.acceptPlatform,
        acceptDirectBank: profile.acceptDirectBank,
        acceptDirectCash: profile.acceptDirectCash,
      },
      platform: {
        platformPaymentsEnabled: settings.platformPaymentsEnabled,
        directBankEnabled: settings.directBankEnabled,
        directCashEnabled: settings.directCashEnabled,
        paymentsMode: paymentsMode(),
      },
      methods: buildResolution(settings, profile),
    })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await requireRole('CONFECTIONER')
    const body = putSchema.parse(await request.json())
    const profile = await db.confectionerProfile.findUnique({ where: { userId: user.id } })
    if (!profile) throw new ApiError(404, 'Сначала заполните профиль кондитера')

    const updated = await db.confectionerProfile.update({
      where: { userId: user.id },
      data: {
        bankDetails: body.bankDetails !== undefined ? body.bankDetails.trim() : undefined,
        paymentInstruction: body.paymentInstruction !== undefined ? body.paymentInstruction.trim() : undefined,
        acceptPlatform: body.acceptPlatform,
        acceptDirectBank: body.acceptDirectBank,
        acceptDirectCash: body.acceptDirectCash,
      },
    })

    const settings = await getPlatformSettings()
    return NextResponse.json({
      settings: {
        bankDetails: updated.bankDetails,
        paymentInstruction: updated.paymentInstruction,
        acceptPlatform: updated.acceptPlatform,
        acceptDirectBank: updated.acceptDirectBank,
        acceptDirectCash: updated.acceptDirectCash,
      },
      methods: buildResolution(settings, updated),
    })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректные платёжные настройки' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
