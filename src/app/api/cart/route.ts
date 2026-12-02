import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'

export async function GET() {
  try {
    const user = await requireUser()
    const items = await db.cartItem.findMany({
      where: { userId: user.id },
      include: {
        product: { include: { confectioner: { select: { id: true, name: true, profile: { select: { displayName: true } } } } } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ items })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z.object({ productId: z.string(), qty: z.number().int().min(1).max(50).default(1) }).parse(await request.json())
    const product = await db.product.findUnique({ where: { id: data.productId } })
    if (!product || !product.isActive) throw new ApiError(404, 'Изделие недоступно')

    // в одной корзине допускаем товары разных мастеров: итоговая сумма считается на сервере при checkout
    const existing = await db.cartItem.findUnique({
      where: { userId_productId: { userId: user.id, productId: data.productId } },
    })
    if (existing) {
      await db.cartItem.update({ where: { id: existing.id }, data: { qty: Math.min(50, existing.qty + data.qty) } })
    } else {
      await db.cartItem.create({ data: { userId: user.id, productId: data.productId, qty: data.qty } })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректные данные' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z.object({ itemId: z.string(), qty: z.number().int().min(1).max(50) }).parse(await request.json())
    const item = await db.cartItem.findUnique({ where: { id: data.itemId }, include: { product: true } })
    if (!item || item.userId !== user.id) throw new ApiError(404, 'Позиция корзины не найдена')
    if (!item.product.isActive) throw new ApiError(409, 'Изделие больше недоступно')
    await db.cartItem.update({ where: { id: data.itemId }, data: { qty: data.qty } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректные данные' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const itemId = searchParams.get('itemId')
    if (!itemId) throw new ApiError(400, 'Не указана позиция')
    const item = await db.cartItem.findUnique({ where: { id: itemId } })
    if (!item || item.userId !== user.id) throw new ApiError(404, 'Позиция корзины не найдена')
    await db.cartItem.delete({ where: { id: itemId } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
