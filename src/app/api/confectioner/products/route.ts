import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { MAX_PRODUCT_IMAGES, parseProductImages, pickRemovedUploads } from '@/lib/product-images'
import { deleteImageByUrl } from '@/lib/storage'

// Галерея карточки: images[0] — главное фото, дальше до 6 ракурсов (разрез,
// вид сбоку/сверху, упаковка, текстура, декор). Хранится в imagesJson.
const gallerySchema = z
  .array(z.string().min(1))
  .max(MAX_PRODUCT_IMAGES, `Максимум ${MAX_PRODUCT_IMAGES} фото: главное + 6 ракурсов`)

const productSchema = z.object({
  categoryId: z.string(),
  title: z.string().min(3).max(120),
  description: z.string().min(10, 'Опишите изделие подробнее'),
  composition: z.string().optional(),
  allergens: z.string().optional(),
  price: z.number().int().min(1, 'Укажите цену'), // рубли → копейки
  priceMax: z.number().int().optional(),
  weightG: z.number().int().optional(),
  servings: z.number().int().optional(),
  leadTimeDays: z.number().int().min(0).max(60).default(2),
  storage: z.string().optional(),
  imageUrl: z.string().optional(),
  images: gallerySchema.optional(),
  city: z.string().min(2),
  isActive: z.boolean().default(true),
})

/** Нормализация галереи: главное фото первым, без дублей, лимит 7 */
function normalizeGallery(images: string[] | undefined, imageUrl: string | undefined): string[] {
  const urls: string[] = []
  for (const u of [...(images ?? []), ...(imageUrl && !images?.includes(imageUrl) ? [imageUrl] : [])]) {
    const trimmed = u.trim()
    if (trimmed && !urls.includes(trimmed)) urls.push(trimmed)
  }
  return urls.slice(0, MAX_PRODUCT_IMAGES)
}

export async function GET() {
  try {
    const user = await requireUser()
    const products = await db.product.findMany({
      where: { confectionerId: user.id },
      include: { category: true },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ products })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    if (user.role !== 'CONFECTIONER') throw new ApiError(403, 'Создавать изделия может только кондитер')
    const data = productSchema.parse(await request.json())
    const gallery = normalizeGallery(data.images, data.imageUrl)
    const product = await db.product.create({
      data: {
        confectionerId: user.id,
        categoryId: data.categoryId,
        title: data.title,
        description: data.description,
        composition: data.composition,
        allergens: data.allergens,
        priceKopecks: data.price * 100,
        priceMaxKopecks: data.priceMax ? data.priceMax * 100 : null,
        weightG: data.weightG,
        servings: data.servings,
        leadTimeDays: data.leadTimeDays,
        storage: data.storage,
        imageUrl: gallery[0] ?? null,
        imagesJson: gallery.length ? JSON.stringify(gallery) : null,
        city: data.city,
        isActive: data.isActive,
      },
    })
    return NextResponse.json({ product })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? 'Некорректные данные' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z
      .object({
        id: z.string(),
        isActive: z.boolean().optional(),
        price: z.number().int().optional(),
        title: z.string().min(3).max(120).optional(),
        description: z.string().min(10).optional(),
        images: gallerySchema.optional(),
      })
      .parse(await request.json())
    const product = await db.product.findUnique({ where: { id: data.id } })
    if (!product) throw new ApiError(404, 'Изделие не найдено')
    if (product.confectionerId !== user.id) throw new ApiError(403, 'Редактировать можно только свои изделия')

    const gallery = normalizeGallery(data.images, undefined)
    const oldGallery = data.images ? parseProductImages(product) : []
    const updated = await db.product.update({
      where: { id: data.id },
      data: {
        isActive: data.isActive,
        title: data.title,
        description: data.description,
        priceKopecks: data.price !== undefined ? data.price * 100 : undefined,
        ...(data.images
          ? {
              imageUrl: gallery[0] ?? null,
              imagesJson: gallery.length ? JSON.stringify(gallery) : null,
            }
          : {}),
      },
    })

    // синхронизация удаления файлов: заменённые фото не остаются на диске.
    // Cleanup вне транзакции и не ломает запрос при сбое хранилища.
    if (data.images) {
      const removed = pickRemovedUploads(oldGallery, gallery)
      for (const url of removed) await deleteImageByUrl(url, 'products')
    }

    return NextResponse.json({ product: updated })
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
    const id = searchParams.get('id')
    if (!id) throw new ApiError(400, 'Не указано изделие')
    const product = await db.product.findUnique({ where: { id } })
    if (!product) throw new ApiError(404, 'Изделие не найдено')
    if (product.confectionerId !== user.id) throw new ApiError(403, 'Удалять можно только свои изделия')
    // не удаляем физически, если были заказы — сохраняем коммерческую историю
    const used = await db.orderItem.findFirst({ where: { productId: id } })
    if (used) {
      await db.product.update({ where: { id }, data: { isActive: false } })
      return NextResponse.json({ archived: true })
    }
    await db.product.delete({ where: { id } })
    return NextResponse.json({ deleted: true })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
