// ============ КАТАЛОГ НАЧИНОК ИЗ БД (серверный модуль) ============
// Начинки — отдельная таблица Filling: у одного кондитера может быть 50+
// видов, статический список в коде не масштабируется. Платформенный
// справочник (confectionerId = null) читается с 30-секундным кэшем,
// чтобы не грузить БД на каждом расчёте оценки.
// Статический BUILDER_FILLINGS остаётся fallback'ом и частью контракта
// клиент/сервер: идентификаторы статики валидируются и без БД.

import { db } from '@/lib/db'
import { BUILDER_FILLINGS, type CatalogFilling } from '@/lib/builder-options'

const CACHE_TTL_MS = 30_000

let cache: { at: number; data: CatalogFilling[] } | null = null

function parseJsonArray(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((v): v is string => typeof v === 'string')
  } catch {
    return []
  }
}

/** Платформенный каталог активных начинок (кэш 30 сек). */
export async function getFillingsCatalog(): Promise<CatalogFilling[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.data

  const rows = await db.filling.findMany({
    where: { isActive: true, confectionerId: null },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  })

  const data: CatalogFilling[] = rows.map((r) => ({
    id: r.id,
    label: r.name,
    description: r.description ?? undefined,
    price: r.priceKopecks,
    flavorGroup: r.flavorGroup,
    colorCode: r.colorCode,
    variants: parseJsonArray(r.variantsJson),
    bases: parseJsonArray(r.basesJson),
    composition: r.composition ?? undefined,
    technology: r.technology ?? undefined,
  }))

  cache = { at: Date.now(), data }
  return data
}

/** Инвалидация кэша после изменений каталога (админ/кабинет кондитера). */
export function invalidateFillingsCatalog(): void {
  cache = null
}

/** Поиск начинки по id: сначала статический каталог, затем БД. */
export async function findFillingById(id: string | null | undefined): Promise<CatalogFilling | undefined> {
  if (!id) return undefined
  const staticFilling = BUILDER_FILLINGS.find((f) => f.id === id)
  if (staticFilling) return { ...staticFilling, variants: [], bases: [] }
  const catalog = await getFillingsCatalog()
  return catalog.find((f) => f.id === id)
}
