// ============ Галерея карточки товара ============
// Один товар = главное фото + до 6 дополнительных ракурсов (разрез, вид сбоку,
// вид сверху, упаковка, текстура, декор). Хранение: `imageUrl` — главное фото,
// `imagesJson` — JSON-массив URL всей галереи (первый элемент дублирует imageUrl).

export const MAX_PRODUCT_IMAGES = 7 // 1 главное + до 6 дополнительных
export const MAX_ADDITIONAL_PRODUCT_IMAGES = MAX_PRODUCT_IMAGES - 1

/**
 * Разбирает галерею товара в упорядоченный список URL (без дублей и пустых значений).
 * Главное фото (`imageUrl`) всегда первым; если в `imagesJson` его не было — добавляем.
 * Безопасен для «мусора» в базе: невалидный JSON или не-строковые элементы игнорируются.
 */
export function parseProductImages(product: {
  imageUrl?: string | null
  imagesJson?: string | null
}): string[] {
  const urls: string[] = []
  if (product.imagesJson) {
    try {
      const parsed: unknown = JSON.parse(product.imagesJson)
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && item.trim()) urls.push(item.trim())
        }
      }
    } catch {
      // повреждённый JSON — откатываемся на imageUrl
    }
  }
  const main = product.imageUrl?.trim()
  if (main && !urls.includes(main)) urls.unshift(main)
  return urls.slice(0, MAX_PRODUCT_IMAGES)
}

/** Количество дополнительных (не главных) фото для бейджа «+N фото» */
export function additionalImageCount(product: {
  imageUrl?: string | null
  imagesJson?: string | null
}): number {
  return Math.max(0, parseProductImages(product).length - 1)
}

/**
 * Синхронизация публикации/удаления файлов галереи (ревизия каталога).
 * Возвращает URL, которые БЫЛИ в старой галерее и НЕ остались в новой и при
 * этом указывают в наше хранилище (/uploads/...) — только такие файлы можно
 * безопасно удалять с диска. Внешние URL (соцсети, CDN кондитера) пропускаем.
 */
export function pickRemovedUploads(oldGallery: string[], newGallery: string[]): string[] {
  const kept = new Set(newGallery)
  const removed: string[] = []
  for (const url of oldGallery) {
    const trimmed = url?.trim()
    if (!trimmed) continue
    if (kept.has(trimmed)) continue
    if (!trimmed.startsWith('/uploads/products/')) continue
    if (!removed.includes(trimmed)) removed.push(trimmed)
  }
  return removed
}
