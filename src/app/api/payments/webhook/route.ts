// ============================================================================
// Webhook YooKassa: POST /api/payments/webhook
//
// Безопасность (YooKassa не подписывает webhook'и — docs.yookassa.ru):
//  1. Опциональный allowlist источника по IP (YOOKASSA_WEBHOOK_IPS, CIDR).
//  2. Тело НИКОГДА не доверяется: из него берётся только id платежа,
//     авторитетное состояние получается re-GET'ом в API YooKassa с нашими
//     ключами (getPayment).
//  3. Зачисление идемпотентно (applyPlatformPaymentSuccess): повторные
//     delivery не создают ни второго эскроу-инкремента, ни второй проводки.
//  4. Любой результат отвечает 200, чтобы провайдер не уводил события в
//     бесконечные retry; ошибка аутентификации источника — 403.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { notify } from '@/lib/notify'
import { paymentsMode, yookassaCredsOrThrow } from '@/lib/payments/config'
import { YooKassaClient } from '@/lib/payments/yookassa'
import { applyPlatformPaymentSuccess, applyPaymentCanceled, applyRefundFinancials } from '@/lib/payments/server'
import { canTransitionPayment, platformRefundAppliesToOrder, type LedgerEntryLike } from '@/lib/payments/order-payment'
import { claimProviderRefund, succeededRefundsTotal, recordRefundJournal, recordPaymentConfirmed } from '@/lib/pm/moment-events'

interface WebhookBody {
  event?: string
  object?: { id?: string; status?: string; payment_id?: string }
}

function ipInCidr(ip: string, cidr: string): boolean {
  if (!cidr.includes('/')) return ip === cidr
  const [range, bitsStr] = cidr.split('/')
  const bits = Number(bitsStr)
  const toInt = (v: string) =>
    v.split('.').reduce((acc, oct) => (acc << 8) + Number(oct), 0) >>> 0
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return (toInt(ip) & mask) === (toInt(range) & mask)
}

function sourceIpAllowed(request: NextRequest): boolean {
  const allowlist = process.env.YOOKASSA_WEBHOOK_IPS?.trim()
  if (!allowlist) return true // allowlist не настроен — полагаемся на re-GET верификацию
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip')?.trim() ??
    ''
  if (!ip) return false
  return allowlist.split(',').some((cidr) => cidr.trim() && ipInCidr(ip, cidr.trim()))
}

export async function POST(request: NextRequest) {
  try {
    if (!sourceIpAllowed(request)) {
      return NextResponse.json({ error: 'Источник не разрешён' }, { status: 403 })
    }

    const body = (await request.json().catch(() => ({}))) as WebhookBody

    // ---- refund.succeeded: возврат провайдера (полный или частичный) ----
    if (body.event === 'refund.succeeded') {
      const providerRefundId = body.object?.id
      const providerPaymentId = body.object?.payment_id
      if (!providerRefundId || !providerPaymentId) {
        return NextResponse.json({ ok: true, ignored: 'refund без id' })
      }
      const payment = await db.payment.findUnique({
        where: { providerPaymentId },
        include: { order: true },
      })
      if (!payment) return NextResponse.json({ ok: true, ignored: 'платёж возврата не найден' })
      if (!platformRefundAppliesToOrder(payment.order as never)) {
        return NextResponse.json({ ok: true, ignored: 'заказ не принимает возврат' })
      }

      const mode = paymentsMode()
      // авторитетное состояние возврата у провайдера (тело не доверяется)
      let refundAmountKopecks = 0
      if (mode === 'live') {
        const client = new YooKassaClient(yookassaCredsOrThrow())
        const refund = await client.getRefund(providerRefundId)
        if (refund.payment_id !== providerPaymentId) {
          return NextResponse.json({ ok: true, ignored: 'несовпадение платежа возврата' })
        }
        if (refund.status !== 'succeeded') {
          return NextResponse.json({ ok: true, ignored: `возврат не подтверждён: ${refund.status}` })
        }
        refundAmountKopecks = Math.round(Number(refund.amount.value) * 100)
      } else {
        // sandbox: возвраты инициируются локальным маршрутом — webhook игнорируем
        return NextResponse.json({ ok: true, ignored: 'sandbox: возврат создаётся локально' })
      }

      const prior = await succeededRefundsTotal(db, payment.id)
      const remaining = payment.amountKopecks - prior
      if (refundAmountKopecks <= 0 || refundAmountKopecks > remaining) {
        return NextResponse.json({ ok: true, ignored: 'недопустимая сумма возврата' })
      }

      const originalTx = await db.financialTransaction.findFirst({
        where: { businessType: 'ORDER_PAYMENT', businessId: payment.order.id },
        include: { entries: { select: { accountCode: true, direction: true, amountKopecks: true } } },
      })
      if (!originalTx || originalTx.entries.length === 0) {
        console.error('[webhook] ORDER_PAYMENT не найден для возврата', providerRefundId)
        return NextResponse.json({ ok: false }, { status: 500 }) // провайдер повторит доставку
      }

      const outcome = await db.$transaction(async (tx) => {
        // claim по providerRefundId: повторная доставка не создаёт вторую компенсацию
        const claim = await claimProviderRefund(tx, {
          paymentId: payment.id,
          providerRefundId,
          amountKopecks: refundAmountKopecks,
        })
        if (!claim.created) return { duplicate: true as const }
        const financials = await applyRefundFinancials(tx, {
          paymentId: payment.id,
          order: payment.order as never,
          amountKopecks: refundAmountKopecks,
          providerRefundId,
          priorSucceededKopecks: prior,
          originalPaymentEntries: originalTx.entries as LedgerEntryLike[],
        })
        const journal = await recordRefundJournal(tx, {
          orderId: payment.order.id,
          paidKopecks: payment.amountKopecks,
          priorSucceededKopecks: prior,
          providerRefundId,
          refundAmountKopecks,
        })
        return { duplicate: false as const, financials, journal }
      })

      if (outcome.duplicate) return NextResponse.json({ ok: true, duplicate: true })

      const isFull = outcome.journal.state.isFull
      await notify(
        payment.order.buyerId,
        isFull ? 'Возврат выполнен' : 'Частичный возврат выполнен',
        isFull
          ? `Оплата заказа ${payment.order.number} возвращена полностью.`
          : `По заказу ${payment.order.number} возвращено ${(refundAmountKopecks / 100).toFixed(2)} ₽ (всего ${(outcome.journal.state.accumulatedKopecks / 100).toFixed(2)} ₽).`,
        `/orders/${payment.order.id}`
      )
      return NextResponse.json({
        ok: true,
        applied: true,
        refund: { providerRefundId, amountKopecks: refundAmountKopecks, isFull },
      })
    }

    const providerPaymentId = body.object?.id
    if (!providerPaymentId) {
      return NextResponse.json({ ok: true, ignored: 'нет id платежа' })
    }

    const local = await db.payment.findUnique({
      where: { providerPaymentId },
      include: { order: { include: { items: true } } },
    })
    if (!local) {
      // платёж создан вне платформы (или БД отстаёт) — отвечаем, чтобы не ретраилось вечно
      return NextResponse.json({ ok: true, ignored: 'платёж не найден' })
    }

    const mode = paymentsMode()
    if (mode === 'disabled') {
      return NextResponse.json({ ok: true, ignored: 'платёжный контур отключён' })
    }

    // ---- авторитетное состояние провайдера ----
    let providerStatus: 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled'
    if (mode === 'sandbox') {
      // sandbox (dev-only): состояние приходит из локального подтверждения
      providerStatus = body.object?.status === 'succeeded' ? 'succeeded' : 'canceled'
    } else {
      const client = new YooKassaClient(yookassaCredsOrThrow())
      const authoritative = await client.getPayment(providerPaymentId)
      // защита от чужого платежа: metadata.orderId должен совпадать с локальным
      if (authoritative.metadata?.orderId !== local.orderId) {
        console.error(`[webhook] mismatch orderId для ${providerPaymentId}`)
        return NextResponse.json({ ok: true, ignored: 'несовпадение заказа' })
      }
      providerStatus = authoritative.status
    }

    // ---- переходы ----
    if (providerStatus === 'succeeded') {
      if (!canTransitionPayment(local.status as 'PENDING', 'SUCCEEDED')) {
        return NextResponse.json({ ok: true, duplicate: true })
      }
      const result = await db.$transaction(async (tx) => {
        const applied = await applyPlatformPaymentSuccess(tx, local.order as never, local.id, null, 'webhook')
        if (!applied.applied) return applied
        // история Personal Moments: дедуп по id операции провайдера —
        // повторная доставка webhook не создаст дубля события
        await recordPaymentConfirmed(tx, {
          orderId: local.order.id,
          providerPaymentId: local.providerPaymentId ?? local.id,
        })
        return applied
      })
      if (!result.applied) {
        return NextResponse.json({ ok: true, duplicate: result.duplicate, reason: result.reason })
      }
      await notify(
        local.order.buyerId,
        'Оплата получена',
        `Заказ ${local.order.number} оплачен. Кондитер получил уведомление и приступает к заказу.`,
        `/orders/${local.order.id}`
      )
      await notify(
        local.order.confectionerId,
        'Заказ оплачен покупателем',
        `Заказ ${local.order.number} оплачен через платформу. Средства в эскроу — подтвердите заказ.`,
        `/orders/${local.order.id}`
      )
      return NextResponse.json({ ok: true, applied: true })
    }

    if (providerStatus === 'canceled') {
      if (!canTransitionPayment(local.status as 'PENDING', 'CANCELED')) {
        return NextResponse.json({ ok: true, duplicate: true })
      }
      const result = await db.$transaction((tx) => applyPaymentCanceled(tx, local.id))
      if (result.applied) {
        await notify(
          local.order.buyerId,
          'Платёж отменён',
          `Попытка оплаты заказа ${local.order.number} не завершена. Можно оплатить повторно.`,
          `/orders/${local.order.id}`
        )
      }
      return NextResponse.json({ ok: true, applied: result.applied })
    }

    return NextResponse.json({ ok: true, ignored: `событие без перехода: ${body.event ?? providerStatus}` })
  } catch (error) {
    // 500 только на реальные внутренние ошибки — провайдер сделает retry
    console.error('[webhook] YooKassa error:', error)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
