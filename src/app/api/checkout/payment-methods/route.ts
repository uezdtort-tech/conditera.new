import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getPlatformSettings } from '@/lib/payments/server'
import { paymentsMode } from '@/lib/payments/config'
import { resolveAvailableMethods, PAYMENT_METHOD_LABELS } from '@/lib/payments/methods'

// Лёгкий публичный агрегатор для чекаута: какие способы оплаты доступны
// у конкретного кондитера (пересечение настроек админа и кондитера).
export async function GET(request: NextRequest) {
  const confectionerId = request.nextUrl.searchParams.get('confectionerId') ?? ''
  const profile = await db.confectionerProfile.findUnique({ where: { userId: confectionerId } })
  if (!profile) return NextResponse.json({ available: {}, defaultMethod: null, labels: {} })
  const settings = await getPlatformSettings()
  const r = resolveAvailableMethods(
    { platformPaymentsEnabled: settings.platformPaymentsEnabled, directBankEnabled: settings.directBankEnabled, directCashEnabled: settings.directCashEnabled },
    { acceptPlatform: profile.acceptPlatform, acceptDirectBank: profile.acceptDirectBank, acceptDirectCash: profile.acceptDirectCash, hasBankDetails: Boolean(profile.bankDetails?.trim()) }
  )
  return NextResponse.json({ available: r.available, defaultMethod: r.defaultMethod, reasons: r.reasons, labels: PAYMENT_METHOD_LABELS, paymentsMode: paymentsMode() })
}
