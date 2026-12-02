import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { uploadImageFromDataUrl, type StorageFolder } from '@/lib/storage'

// Загрузка изображения кондитером через адаптер хранилища (local / Supabase Storage).
// Клиент присылает base64 data-URL; в ответе — URL для сохранения в галерее изделия
// (главное фото + до 6 ракурсов) или в портфолио.

const uploadSchema = z.object({
  dataUrl: z.string().min(1, 'Изображение не передано'),
  folder: z.enum(['products', 'portfolio']).default('products'),
})

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    if (user.role !== 'CONFECTIONER' && user.role !== 'ADMIN') {
      throw new ApiError(403, 'Загружать изображения могут кондитеры')
    }
    const data = uploadSchema.parse(await request.json())
    const file = await uploadImageFromDataUrl(data.dataUrl, data.folder as StorageFolder, 'img')
    return NextResponse.json({ url: file.url, path: file.path })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? 'Некорректные данные' },
        { status: 400 }
      )
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
