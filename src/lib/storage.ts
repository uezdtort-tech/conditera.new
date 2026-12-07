// ============ АДАПТЕР ХРАНИЛИЩА ИЗОБРАЖЕНИЙ ============
// Единый интерфейс загрузки изображений с двумя драйверами:
//  - local:    файлы в public/uploads (по умолчанию, для разработки/песочницы)
//  - supabase: Supabase Storage (самодостаточный Docker-стек на локальном ПК
//              или облачный проект), публичный бакет
//
// Переключение — только переменные окружения, без правок кода:
//   STORAGE_DRIVER=supabase
//   SUPABASE_URL=http://<host>:<port>          (например http://127.0.0.1:54321)
//   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
//   SUPABASE_STORAGE_BUCKET=conditera-media    (опционально)
//
// В БД всегда сохраняется только URL — код приложений не завязан на диск.

import { ApiError } from '@/lib/auth'

export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 МБ

export type StorageFolder = 'products' | 'portfolio' | 'orders' | 'avatars' | 'uploads'

export type UploadedFile = {
  /** URL, который сохраняется в БД (Product.imageUrl, OrderMedia.url и т.п.) */
  url: string
  /** Путь внутри хранилища (без бакета) — для удаления/перемещения */
  path: string
}

function storageDriver(): 'local' | 'supabase' {
  return process.env.STORAGE_DRIVER === 'supabase' ? 'supabase' : 'local'
}

function extensionFor(mime: string): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

function randomName(prefix: string, mime: string): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { randomBytes } = require('crypto') as typeof import('crypto')
  return `${prefix}-${randomBytes(6).toString('hex')}.${extensionFor(mime)}`
}

function assertImageMime(mime: string): void {
  if (!ALLOWED_IMAGE_MIME.includes(mime as (typeof ALLOWED_IMAGE_MIME)[number])) {
    throw new ApiError(400, 'Поддерживаются только изображения JPEG, PNG или WebP')
  }
}

function parseDataUrl(dataUrl: string): { mime: string; buffer: Buffer } {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/.exec(dataUrl)
  if (!match) throw new ApiError(400, 'Некорректный формат изображения')
  const mime = match[1]
  assertImageMime(mime)
  const buffer = Buffer.from(match[2], 'base64')
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new ApiError(400, 'Файл слишком большой: максимальный размер 5 МБ')
  }
  return { mime, buffer }
}

// ---------- Драйвер: local (public/uploads) ----------

async function uploadLocal(folder: StorageFolder, prefix: string, mime: string, buffer: Buffer): Promise<UploadedFile> {
  const { writeFile, mkdir } = await import('fs/promises')
  const fileName = randomName(prefix, mime)
  const dir = `public/uploads/${folder}`
  await mkdir(dir, { recursive: true })
  await writeFile(`${dir}/${fileName}`, buffer)
  const path = `${folder}/${fileName}`
  return { url: `/uploads/${path}`, path }
}

// ---------- Драйвер: Supabase Storage ----------

function supabaseConfig(): { url: string; key: string; bucket: string } {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new ApiError(
      500,
      'Supabase Storage не настроен: задайте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY'
    )
  }
  return { url, key, bucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'conditera-media' }
}

async function uploadSupabase(folder: StorageFolder, prefix: string, mime: string, buffer: Buffer): Promise<UploadedFile> {
  const { url, key, bucket } = supabaseConfig()
  const { createClient } = await import('@supabase/supabase-js')
  const supabase = createClient(url, key, { auth: { persistSession: false } })

  const path = `${folder}/${randomName(prefix, mime)}`
  const { error } = await supabase.storage.from(bucket).upload(path, buffer, {
    contentType: mime,
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw new ApiError(500, `Ошибка загрузки в Supabase Storage: ${error.message}`)

  // публичный бакет — прямой URL; для приватных бакетов можно перейти на signed URL
  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return { url: data.publicUrl, path }
}

// ---------- Публичный API ----------

/** Загрузка изображения из data-URL (base64), как их присылает клиент */
export async function uploadImageFromDataUrl(
  dataUrl: string,
  folder: StorageFolder,
  prefix: string
): Promise<UploadedFile> {
  const { mime, buffer } = parseDataUrl(dataUrl)
  return storageDriver() === 'supabase'
    ? uploadSupabase(folder, prefix, mime, buffer)
    : uploadLocal(folder, prefix, mime, buffer)
}

/** Загрузка готового буфера (например, при импорте каталога) */
export async function uploadImageBuffer(
  buffer: Buffer,
  mime: string,
  folder: StorageFolder,
  prefix: string
): Promise<UploadedFile> {
  assertImageMime(mime)
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new ApiError(400, 'Файл слишком большой: максимальный размер 5 МБ')
  }
  return storageDriver() === 'supabase'
    ? uploadSupabase(folder, prefix, mime, buffer)
    : uploadLocal(folder, prefix, mime, buffer)
}

export const storageInfo = {
  driver: storageDriver(),
  supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
  bucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'conditera-media',
}

// ---------- Удаление файлов (синхронизация галереи) ----------

import { storagePathFromUploadUrl, type StorageFolder as FolderType } from './storage-paths'

/**
 * Удаляет загруженный нами файл по URL (local: unlink в public/uploads;
 * supabase: remove из бакета). Чужие/подозрительные URL молча пропускаются —
 * функция возвращает false и не бросает: cleanup не должен ломать запрос.
 */
export async function deleteImageByUrl(url: string, folder: FolderType): Promise<boolean> {
  const path = storagePathFromUploadUrl(url, folder)
  if (!path) return false
  try {
    if (storageDriver() === 'supabase') {
      const { url: baseUrl, key, bucket } = supabaseConfig()
      const { createClient } = await import('@supabase/supabase-js')
      const supabase = createClient(baseUrl, key, { auth: { persistSession: false } })
      const { error } = await supabase.storage.from(bucket).remove([path])
      return !error
    }
    const { unlink } = await import('fs/promises')
    await unlink(`public/uploads/${path}`)
    return true
  } catch {
    // файла нет (ENOENT) или недоступен — для целей cleanup это не ошибка запроса
    return false
  }
}
