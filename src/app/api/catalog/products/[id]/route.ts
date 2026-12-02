import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { handleApiError, ApiError } from '@/lib/auth'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const product = await db.product.findUnique({
      where: { id },
      include: {
        category: true,
        confectioner: {
          select: {
            id: true, name: true, city: true,
            profile: { select: { displayName: true, about: true, city: true, verified: true, ratingAvg: true, ratingCount: true, minOrderKopecks: true, deliveryRadiusKm: true, avatarUrl: true } },
          },
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { buyer: { select: { name: true } } },
        },
      },
    })
    if (!product || !product.isActive) throw new ApiError(404, 'Изделие не найдено')

    // объяснение соответствия намерению (3.4 ТЗ): почему предложение подходит
    const matchReasons: string[] = []
    if (product.ratingAvg >= 4.5) matchReasons.push(`Высокий рейтинг ${product.ratingAvg.toFixed(1)} по подтверждённым отзывам`)
    if (product.ordersCount > 0) matchReasons.push(`Выполнено заказов: ${product.ordersCount}`)
    if (product.confectioner.profile?.verified) matchReasons.push('Кондитер прошёл проверку платформы')
    if (product.leadTimeDays <= 2) matchReasons.push(`Короткий срок изготовления — ${product.leadTimeDays} дн.`)

    return NextResponse.json({ product, matchReasons })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
