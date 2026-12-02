import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * Персональная карточка кондитера:
 * профиль + активные изделия (портфолио) + отзывы покупателей.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  const master = await db.user.findFirst({
    where: { id, role: 'CONFECTIONER', profile: { isNot: null } },
    select: {
      id: true,
      name: true,
      city: true,
      createdAt: true,
      profile: {
        select: {
          displayName: true, city: true, verified: true, ratingAvg: true, ratingCount: true,
          ordersDone: true, about: true, avatarUrl: true, deliveryRadiusKm: true,
          minOrderKopecks: true, activityType: true,
        },
      },
    },
  })

  if (!master) {
    return NextResponse.json({ error: 'Кондитер не найден' }, { status: 404 })
  }

  const products = await db.product.findMany({
    where: { confectionerId: id, isActive: true },
    include: {
      category: true,
      confectioner: { select: { id: true, name: true, profile: { select: { displayName: true, city: true, verified: true, ratingAvg: true } } } },
    },
    orderBy: { ordersCount: 'desc' },
  })

  const reviews = await db.review.findMany({
    where: { confectionerId: id },
    include: {
      buyer: { select: { id: true, name: true } },
      product: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 12,
  })

  // Средние оценки по критериям — для карточки «как пишет кондитер»
  const criteriaKeys = ['taste', 'look', 'accuracy', 'communication', 'timing', 'deliveryScore'] as const
  const criteriaAvg = Object.fromEntries(
    criteriaKeys.map((k) => [
      k,
      reviews.length > 0
        ? Math.round((reviews.reduce((sum, r) => sum + r[k], 0) / reviews.length) * 10) / 10
        : 0,
    ]),
  )

  return NextResponse.json({ master, products, reviews, criteriaAvg })
}
