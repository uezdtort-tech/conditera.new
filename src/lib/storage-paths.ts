// ============ ПУТИ ХРАНИЛИЩА (чистая логика, без зависимостей) ============
// Отделено от storage.ts, чтобы логика путей была тестируемой без алиасов
// и сетевых драйверов. Правило ревизии: удалять можно ТОЛЬКО файлы, которые
// мы сами загрузили в /uploads/<folder>/<имя.расширение>.

export type StorageFolder = 'products' | 'portfolio' | 'orders' | 'avatars' | 'uploads'

/**
 * Извлекает путь внутри хранилища из URL/пути загрузки с защитой от выхода за
 * пределы папки: допускаются ТОЛЬКО /uploads/<folder>/<имя файла> (или путь
 * <folder>/<имя>). Возвращает null для внешних URL и подозрительных путей.
 */
export function storagePathFromUploadUrl(
  url: string,
  folder: StorageFolder
): string | null {
  if (!url) return null
  const clean = url.split('?')[0]?.split('#')[0]?.trim() ?? ''
  if (!clean.startsWith('/uploads/')) return null
  const relative = clean.slice('/uploads/'.length)
  // ожидаем ровно folder/имя.имя
  const parts = relative.split('/')
  if (parts.length !== 2 || parts[0] !== folder) return null
  const name = parts[1]
  if (!name || name.startsWith('.') || name.includes('/') || name.includes('\\')) return null
  if (name.includes('..') || name.includes('\0')) return null
  if (!/^[A-Za-z0-9._-]+$/.test(name)) return null
  return relative
}
