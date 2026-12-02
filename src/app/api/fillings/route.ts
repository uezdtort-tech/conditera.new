// ============ КАТАЛОГ НАЧИНОК (публичный) ============
// Платформенный справочник для конструктора: у кондитера может быть 50+
// видов, каталог живёт в БД (таблица Filling). Клиент получает тот же
// формат, что и серверный прайсинг (CatalogFilling), поэтому оценка
// в UI и на сервере считается по одним данным.

import { NextResponse } from 'next/server'
import { getFillingsCatalog } from '@/lib/fillings-catalog'

export async function GET() {
  try {
    const fillings = await getFillingsCatalog()
    return NextResponse.json({ fillings })
  } catch (error) {
    console.error('GET /api/fillings failed:', error)
    // 500 — клиент переключится на статический fallback-каталог
    return NextResponse.json({ error: 'Не удалось загрузить каталог начинок' }, { status: 500 })
  }
}
