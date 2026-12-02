import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError } from '@/lib/auth'

// GET — список избранных изделий пользователя
export async function GET() {
  try {
    const user = await requireUser()
    const favorites = await db.favorite.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          include: {
            category: { select: { id: true, slug: true, name: true, emoji: true } },
            confectioner: {
              select: {
                id: true,
                name: true,
                profile: { select: { displayName: true, city: true, verified: true, ratingAvg: true, ratingCount: true } },
              },
            },
          },
        },
      },
    })
    return NextResponse.json({ favorites })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// POST — переключение избранного (toggle)
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const { productId } = z.object({ productId: z.string().min(1) }).parse(await request.json())

    const product = await db.product.findUnique({ where: { id: productId } })
    if (!product || !product.isActive) {
      return NextResponse.json({ error: 'Изделие не найдено или недоступно' }, { status: 404 })
    }

    const existing = await db.favorite.findUnique({
      where: { userId_productId: { userId: user.id, productId } },
    })

    if (existing) {
      await db.favorite.delete({ where: { id: existing.id } })
      return NextResponse.json({ favorited: false })
    }

    await db.favorite.create({ data: { userId: user.id, productId } })
    return NextResponse.json({ favorited: true })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
