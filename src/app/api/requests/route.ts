import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { notify } from '@/lib/notify'
import { calculateBuilderPrice, validateBuilderConfig } from '@/lib/builder-pricing'
import { findFillingById, getFillingsCatalog } from '@/lib/fillings-catalog'
import {
  getBuilderBase,
  getBuilderCoating,
  getBuilderDecoration,
  getBuilderDietary,
  getBuilderProductType,
} from '@/lib/builder-options'

const MAX_MASTERS_PER_REQUEST = 5 // базовый лимит адресатов на одну заявку

const requestSchema = z.object({
  title: z.string().min(3, 'Кратко назовите изделие').max(120),
  productType: z.enum(['ТОРТ', 'БЕНТО', 'КАПКЕЙКИ', 'ПИРОЖНЫЕ', 'НАБОР', 'СЛАДКИЙ_СТОЛ', 'ВЫПЕЧКА', 'ШОКОЛАД']),
  occasion: z.string().optional(),
  eventDate: z.string().optional(),
  guests: z.number().int().min(1).max(500).optional(),
  quantity: z.number().int().min(1).max(999).optional(),
  tiers: z.number().int().min(1).max(6).optional(),
  // Идентификаторы из каталога конструктора (builder-options) — валидируются fail-closed
  base: z.string().optional(),
  filling: z.string().optional(),
  coating: z.string().optional(),
  dietaryIds: z.array(z.string()).max(6, 'Не более 6 ограничений питания').optional(),
  decorIds: z.array(z.string()).max(10, 'Не более 10 элементов декора').optional(),
  shape: z.string().optional(),
  baseFlavor: z.string().optional(),
  palette: z.string().optional(),
  inscription: z.string().max(100).optional(),
  decorations: z.array(z.object({ name: z.string().max(80), position: z.string().max(40), scale: z.string().max(20) })).max(5, 'Не более пяти декоративных элементов').optional(),
  allergies: z.string().max(500).optional(),
  budgetMin: z.number().int().min(0).optional(), // в рублях от клиента → конвертируем в копейки
  budgetMax: z.number().int().min(0).optional(),
  city: z.string().min(2, 'Укажите город'),
  address: z.string().optional(),
  deliveryType: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
  references: z.array(z.string()).optional(),
  comment: z.string().max(2000).optional(),
  masterIds: z.array(z.string()).max(MAX_MASTERS_PER_REQUEST, `Не более ${MAX_MASTERS_PER_REQUEST} исполнителей на одну заявку`).optional(),
})

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = requestSchema.parse(await request.json())

    // ---- Каталог конструктора: fail-closed валидация + серверный пересчёт ----
    // Клиентская цена не принимается вовсе: оценка считается только здесь,
    // по тому же каталогу, что и в UI (принцип «клиентская цена — оценка»).
    const pt = getBuilderProductType(data.productType)
    if (!pt) throw new ApiError(422, 'Неизвестный тип изделия')

    // начинки — из БД-каталога (45+ видов): допустимые id и доплаты
    const fillingsCatalog = await getFillingsCatalog()

    const pricingConfig = {
      productType: data.productType,
      base: data.base ?? null,
      filling: data.filling ?? null,
      coating: data.coating ?? null,
      fillingsCatalog,
      decorationIds: data.decorIds ?? [],
      customDecorations: (data.decorations ?? []).map((d) => d.name),
      dietaryIds: data.dietaryIds ?? [],
      servings: data.guests ?? null,
      quantity: data.quantity ?? null,
    }
    const validation = validateBuilderConfig(pricingConfig)
    if (!validation.ok) throw new ApiError(422, validation.error)
    const estimateKopecks = calculateBuilderPrice(pricingConfig)
    if (estimateKopecks == null) throw new ApiError(422, 'Не удалось рассчитать оценку изделия')

    // id → человекочитаемые значения для отображения (совместимо с cabinet/заявками)
    const baseLabel = getBuilderBase(data.base)?.label ?? data.baseFlavor ?? null
    const fillingLabel = (await findFillingById(data.filling))?.label ?? null
    const coatingLabel = getBuilderCoating(data.coating)?.label ?? null
    const shapeLabel = data.shape

    // декор каталога + свободные пожелания → единый список
    const decorEntries = [
      ...(data.decorIds ?? []).map((id) => {
        const d = getBuilderDecoration(id)
        return { name: d?.label ?? id, position: '', scale: '100' }
      }),
      ...(data.decorations ?? []),
    ].slice(0, 10)

    // диетические ограничения → текст в allergies (совместимо с существующей карточкой)
    const dietaryLabels = (data.dietaryIds ?? [])
      .map((id) => getBuilderDietary(id)?.label)
      .filter((x): x is string => !!x)
    const allergiesText = [...dietaryLabels, data.allergies?.trim()].filter((x): x is string => !!x).join(', ') || null

    // PIECES-типы: guests — для расчёта порций не нужен, количество отдельно
    const servingsValue = pt.unit === 'SERVINGS' ? data.guests ?? pt.defaultServings : null
    const quantityValue = pt.unit === 'PIECES' ? data.quantity ?? pt.defaultQuantity : null

    let targets: string[]
    if (data.masterIds && data.masterIds.length > 0) {
      // адресная заявка
      targets = data.masterIds
    } else {
      // массовый подбор: до 5 подходящих проверенных кондитеров в городе
      const masters = await db.user.findMany({
        where: { role: 'CONFECTIONER', profile: { verified: true } },
        orderBy: { profile: { ratingAvg: 'desc' } },
        take: MAX_MASTERS_PER_REQUEST,
        select: { id: true },
      })
      targets = masters.map((m) => m.id)
    }
    if (targets.length === 0) throw new ApiError(409, 'Не найдено подходящих исполнителей. Попробуйте позже.')

    const req = await db.$transaction(async (tx) => {
      const created = await tx.cakeRequest.create({
        data: {
          buyerId: user.id,
          title: data.title,
          productType: data.productType,
          occasion: data.occasion,
          eventDate: data.eventDate ? new Date(data.eventDate) : null,
          guests: servingsValue,
          quantity: quantityValue,
          tiers: data.tiers,
          shape: shapeLabel,
          baseFlavor: baseLabel,
          filling: fillingLabel,
          coating: coatingLabel,
          palette: data.palette,
          inscription: data.inscription,
          decorationsJson: decorEntries.length > 0 ? JSON.stringify(decorEntries) : null,
          allergies: allergiesText,
          budgetMinKopecks: data.budgetMin ? data.budgetMin * 100 : null,
          budgetMaxKopecks: data.budgetMax ? data.budgetMax * 100 : null,
          estimateKopecks,
          city: data.city,
          address: data.address,
          deliveryType: data.deliveryType,
          referencesJson: data.references ? JSON.stringify(data.references) : null,
          comment: data.comment,
          status: 'SENT',
        },
      })
      // приглашения всем адресатам
      await tx.requestOffer.createMany({
        data: targets.map((masterId) => ({
          requestId: created.id,
          confectionerId: masterId,
          priceKopecks: 0,
          message: '— заявка приглашает предложить условия —',
          status: 'INVITED',
        })),
      })
      return created
    })

    for (const masterId of targets) {
      await notify(masterId, 'Новая заявка', `Покупатель ищет исполнителя: «${data.title}».`, '/')
    }
    await notify(user.id, 'Заявка отправлена', `Заявка «${data.title}» отправлена ${targets.length} кондитерам.`, '/')

    return NextResponse.json({ request: req, invited: targets.length })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? 'Некорректные данные' }, { status: 400 })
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

    const where: Record<string, unknown> = role === 'master' ? { offers: { some: { confectionerId: user.id } } } : { buyerId: user.id }
    if (status) where.status = status

    const requests = await db.cakeRequest.findMany({
      where,
      include: {
        buyer: { select: { id: true, name: true, city: true } },
        offers: {
          include: { confectioner: { select: { id: true, name: true, profile: { select: { displayName: true, ratingAvg: true, verified: true } } } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ requests })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
