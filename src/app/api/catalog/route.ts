import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')?.trim()
  const category = searchParams.get('category')
  const city = searchParams.get('city')
  const confectionerId = searchParams.get('confectionerId') ?? undefined
  const minPrice = searchParams.get('minPrice') ? Number(searchParams.get('minPrice')) : undefined
  const maxPrice = searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : undefined
  const guests = searchParams.get('guests') ? Number(searchParams.get('guests')) : undefined
  const sort = searchParams.get('sort') ?? 'popular' // popular | price_asc | price_desc | rating | new
  const limit = Math.min(60, Number(searchParams.get('limit')) || 24)
  const offset = Number(searchParams.get('offset')) || 0

  const where: Record<string, unknown> = { isActive: true }

  if (category) where.category = { slug: category }
  if (city) where.city = city
  if (confectionerId) where.confectionerId = confectionerId
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.priceKopecks = {
      ...(minPrice !== undefined ? { gte: minPrice * 100 } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice * 100 } : {}),
    }
  }
  if (guests) where.servings = { gte: guests }

  const orderBy =
    sort === 'price_asc' ? { priceKopecks: 'asc' as const }
    : sort === 'price_desc' ? { priceKopecks: 'desc' as const }
    : sort === 'rating' ? { ratingAvg: 'desc' as const }
    : sort === 'new' ? { createdAt: 'desc' as const }
    : { ordersCount: 'desc' as const }

  // intent search: ищем по словам запроса в названии, описании и составе.
  // SQLite сравнивает строки регистрозависимо для кириллицы, поэтому отбор
  // по тексту запроса выполняется в приложении с нормализацией регистра.
  const candidates = await db.product.findMany({
    where,
    include: {
      category: true,
      confectioner: { select: { id: true, name: true, profile: { select: { displayName: true, city: true, verified: true, ratingAvg: true } } } },
    },
    orderBy,
  })

  const words = q ? q.toLowerCase().split(/\s+/).filter((w) => w.length > 1) : []

  const allItems = words.length > 0
    ? candidates.filter((p) => {
        const haystack = [p.title, p.description, p.composition ?? '', p.allergens ?? '', p.category.name]
          .join(' ')
          .toLowerCase()
        return words.some((w) => haystack.includes(w))
      })
    : candidates

  const items = allItems.slice(offset, offset + limit)

  return NextResponse.json({ items, total: allItems.length })
}
