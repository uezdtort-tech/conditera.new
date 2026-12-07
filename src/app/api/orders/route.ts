import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { DELIVERY_FEE_KOPECKS } from '@/lib/money'
import { calcCommission } from '@/lib/finance/commission'
import { categoryKeyFromSlug, type Tariff } from '@/lib/finance/config'
import { notify } from '@/lib/notify'
import { statusLabel } from '@/lib/order-machine'
import { resolveAvailableMethods, validateMethodForOrder } from '@/lib/payments/methods'
import { sanitizeStructuredAddress } from '@/lib/address'
import { attachMomentToOrder } from '@/lib/pm/moment-events'

// Создание заказа из корзины или из принятого предложения.
// Сервер самостоятельно проверяет наличие, цену и сроки — данные клиента о цене не принимаются.
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z
      .object({
        deliveryType: z.enum(['DELIVERY', 'PICKUP']),
        address: z.string().optional(),
        addressStructured: z.unknown().optional(), // разбор адреса (lib/address) — валидируется сервером
        deliveryDate: z.string().optional(),
        deliverySlot: z.string().optional(),
        contactName: z.string().optional(),
        contactPhone: z.string().optional(),
        comment: z.string().optional(),
        requestId: z.string().optional(), // заказ из принятого предложения
        offerId: z.string().optional(),
        paymentMethod: z.enum(['PLATFORM', 'DIRECT_BANK', 'DIRECT_CASH']).optional(),
        idempotencyKey: z.string().optional(),
        // Personal Moments: связка заказа с событием (каноническая связь —
        // PersonalMomentOrderLink, проекция — metadata.personal_moment)
        personalMomentId: z.string().optional(),
        positionIds: z.array(z.string()).optional(),
      })
      .parse(await request.json())

    // идемпотентность — ДО чтения корзины: повторная отправка того же чекаута
    // (например, после потери ответа) возвращает существующий заказ, а не
    // падает «Корзина пуста» и не запускает новую покупку
    if (data.idempotencyKey) {
      const existing = await db.order.findFirst({ where: { paymentId: data.idempotencyKey, buyerId: user.id } })
      if (existing) return NextResponse.json({ order: existing, idempotent: true })
    }

    let items: { titleSnapshot: string; priceKopecks: number; qty: number; productId?: string; isCustom: boolean }[] = []
    let confectionerId = ''
    let requestId: string | undefined
    let offerId: string | undefined
    let offerWasSent = false
    let masterTariff: Tariff = 'BASIC'
    let categorySlug: string | null = null

    if (data.offerId) {
      // заказ по принятому предложению — коммерческий snapshot фиксируется сервером
      const offer = await db.requestOffer.findUnique({ where: { id: data.offerId }, include: { request: true } })
      if (!offer) throw new ApiError(404, 'Предложение не найдено')
      if (offer.request.buyerId !== user.id) throw new ApiError(403, 'Это предложение адресовано не вам')
      if (offer.status !== 'SENT' && offer.status !== 'ACCEPTED') {
        throw new ApiError(409, 'Предложение уже не действительно')
      }
      requestId = offer.request.id
      offerId = offer.id
      offerWasSent = offer.status === 'SENT'
      confectionerId = offer.confectionerId
      items = [{ titleSnapshot: offer.request.title, priceKopecks: offer.priceKopecks, qty: 1, isCustom: true }]
      const offerMaster = await db.user.findUnique({
        where: { id: confectionerId },
        include: { profile: { select: { tariff: true } } },
      })
      masterTariff = (offerMaster?.profile?.tariff as Tariff) ?? 'BASIC'
    } else {
      const cartItems = await db.cartItem.findMany({
        where: { userId: user.id },
        include: {
          product: {
            include: {
              confectioner: { select: { id: true, profile: { select: { minOrderKopecks: true, tariff: true } } } },
              category: { select: { slug: true } },
            },
          },
        },
      })
      if (cartItems.length === 0) throw new ApiError(400, 'Корзина пуста')
      if (cartItems.length > 1) {
        // заказ оформляется отдельно по каждому мастеру (разные правила исполнения)
        const byMaster = new Map<string, number>()
        for (const ci of cartItems) byMaster.set(ci.product.confectionerId, (byMaster.get(ci.product.confectionerId) ?? 0) + ci.product.priceKopecks * ci.qty)
        const singleMaster = byMaster.size === 1
        if (!singleMaster) {
          return NextResponse.json(
            { error: 'В корзине товары разных кондитеров. Оформите заказы по каждому мастеру отдельно.' },
            { status: 409 }
          )
        }
      }
      for (const ci of cartItems) {
        if (!ci.product.isActive) throw new ApiError(409, `Изделие «${ci.product.title}» больше недоступно`)
        items.push({ titleSnapshot: ci.product.title, priceKopecks: ci.product.priceKopecks, qty: ci.qty, productId: ci.productId, isCustom: false })
        confectionerId = ci.product.confectionerId
        categorySlug = ci.product.category?.slug ?? null
        masterTariff = (ci.product.confectioner.profile?.tariff as Tariff) ?? 'BASIC'
      }
      // проверка минимального заказа мастера
      const master = await db.user.findUnique({ where: { id: confectionerId }, include: { profile: { select: { minOrderKopecks: true, tariff: true } } } })
      const itemsTotal = items.reduce((s, i) => s + i.priceKopecks * i.qty, 0)
      if (master?.profile && itemsTotal < master.profile.minOrderKopecks) {
        throw new ApiError(409, 'Сумма меньше минимального заказа кондитера')
      }
    }

    // серверный расчёт сумм в копейках
    // Канон-расчёт финансовой модели (§2): комиссия — по тарифу кондитера и
    // категории, сервисный сбор — от payable после скидки (Gap F1 закрыт).
    const itemsTotal = items.reduce((s, i) => s + i.priceKopecks * i.qty, 0)
    const deliveryFee = data.deliveryType === 'DELIVERY' ? DELIVERY_FEE_KOPECKS : 0
    const calc = calcCommission({
      itemsTotalKopecks: itemsTotal,
      discountKopecks: 0, // промо-скидки подключаются вместе с PromoCode (Gap F3 модели готовы)
      tariff: masterTariff,
      category: categoryKeyFromSlug(categorySlug),
      segment: 'B2C',
    })
    const serviceFee = calc.serviceFeeKopecks
    const total = itemsTotal + deliveryFee + serviceFee
    const commission = calc.commissionKopecks
    const masterPayout = calc.masterPayoutKopecks

    // ---- Способ оплаты: пересечение настроек админа и кондитера ----
    const paymentSettings = await db.platformSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    })
    const masterProfile = await db.confectionerProfile.findUnique({
      where: { userId: confectionerId },
    })
    if (!masterProfile) throw new ApiError(404, 'Профиль кондитера не найден')

    const resolution = resolveAvailableMethods(
      {
        platformPaymentsEnabled: paymentSettings.platformPaymentsEnabled,
        directBankEnabled: paymentSettings.directBankEnabled,
        directCashEnabled: paymentSettings.directCashEnabled,
      },
      {
        acceptPlatform: masterProfile.acceptPlatform,
        acceptDirectBank: masterProfile.acceptDirectBank,
        acceptDirectCash: masterProfile.acceptDirectCash,
        hasBankDetails: Boolean(masterProfile.bankDetails && masterProfile.bankDetails.trim().length >= 5),
      }
    )
    const chosen = data.paymentMethod ?? resolution.defaultMethod
    if (!chosen) throw new ApiError(409, 'Кондитер не принимает ни одного способа оплаты')
    const check = validateMethodForOrder(chosen, resolution)
    if (!check.ok) throw new ApiError(409, check.reason ?? 'Способ оплаты недоступен')

    const number = `CD-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1000).toString(36).toUpperCase()}`

    // связка с Personal Moments готовится вне транзакции, исполняется внутри:
    // сбой связи = сбой заказа, половинчатых состояний не остаётся
    let momentSnapshot: Array<{ positionId: string; title: string; qty: number; priceKopecks: number }> | null = null

    const order = await db.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          number,
          buyerId: user.id,
          confectionerId,
          status: 'AWAITING_PAYMENT',
          itemsTotalKopecks: itemsTotal,
          deliveryFeeKopecks: deliveryFee,
          serviceFeeKopecks: serviceFee,
          totalKopecks: total,
          commissionKopecks: commission,
          masterPayoutKopecks: masterPayout,
          deliveryType: data.deliveryType,
          address: data.deliveryType === 'DELIVERY' ? data.address : null,
          addressJson: (() => {
            // структурный адрес пишется только для доставки; неразбираемый — просто строка
            if (data.deliveryType !== 'DELIVERY') return null
            const structured = sanitizeStructuredAddress(data.addressStructured)
            return structured ? JSON.stringify(structured) : null
          })(),
          deliveryDate: data.deliveryDate ? new Date(data.deliveryDate) : null,
          deliverySlot: data.deliverySlot,
          contactName: data.contactName,
          contactPhone: data.contactPhone,
          comment: data.comment,
          requestId,
          paymentId: data.idempotencyKey,
          paymentMethod: chosen,
          paymentStatus: 'UNPAID',
          items: { create: items },
          events: {
            create: [{ status: 'AWAITING_PAYMENT', actorRole: 'SYSTEM', message: 'Заказ создан, ожидает оплаты' }],
          },
        },
        include: { items: true },
      })

      if (data.personalMomentId) {
        try {
          const attached = await attachMomentToOrder(tx, {
            orderId: created.id,
            buyerId: user.id,
            amountKopecks: total,
            momentId: data.personalMomentId,
            positionIds: data.positionIds,
          })
          momentSnapshot = attached.snapshot
        } catch (pmError) {
          if (pmError instanceof Error && pmError.message === 'PM_NOT_FOUND') throw new ApiError(404, 'Событие праздника не найдено')
          if (pmError instanceof Error && pmError.message === 'PM_OWNER_MISMATCH') throw new ApiError(403, 'Это событие принадлежит другому пользователю')
          throw pmError
        }
      }

      if (!data.offerId) {
        // корзина очищается только после успешного создания заказа
        await tx.cartItem.deleteMany({ where: { userId: user.id } })
      } else if (offerId && offerWasSent) {
        // заказ создан напрямую по предложению — фиксируем его как принятое
        await tx.requestOffer.update({ where: { id: offerId }, data: { status: 'ACCEPTED' } })
        if (requestId) await tx.cakeRequest.update({ where: { id: requestId }, data: { status: 'OFFER_ACCEPTED' } })
      }

      // ordersCount — производный счётчик каталога, единственный писатель — чекаут:
      // без него сортировки «популярное» в каталоге и у мастера были бы произвольными
      const countedIds = [...new Set(created.items.map((i) => i.productId).filter((v): v is string => !!v))]
      for (const pid of countedIds) {
        await tx.product.update({ where: { id: pid }, data: { ordersCount: { increment: 1 } } })
      }
      return created
    })

    // уведомление кондитеру — различить маршруты оплаты
    const paymentNote =
      chosen === 'PLATFORM'
        ? `Заказ ${order.number} ждёт оплаты через платформу.`
        : chosen === 'DIRECT_BANK'
          ? `Заказ ${order.number}: покупатель оплатит банковским переводом по вашим реквизитам. Подтвердите получение после поступления денег.`
          : `Заказ ${order.number}: покупатель заплатит наличными при передаче. Подтвердите получение при выдаче.`
    await notify(confectionerId, 'Новый заказ', paymentNote, '/')
    await notify(user.id, 'Заказ создан', `Заказ ${order.number} (${statusLabel(order.status)}) создан. Завершите оплату.`, '/')

    return NextResponse.json({
      order,
      ...(data.personalMomentId ? { personalMoment: { momentId: data.personalMomentId, positions: momentSnapshot ?? [] } } : {}),
    })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Проверьте данные оформления' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const role = searchParams.get('role') ?? 'buyer'
    const status = searchParams.get('status')

    const where: Record<string, unknown> = role === 'master' ? { confectionerId: user.id } : { buyerId: user.id }
    if (status) where.status = status

    const orders = await db.order.findMany({
      where,
      include: {
        buyer: { select: { id: true, name: true } },
        confectioner: { select: { id: true, name: true, profile: { select: { displayName: true } } } },
        items: true,
        review: { select: { id: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ orders })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
