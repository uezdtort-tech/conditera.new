// ============ ПРОИЗВОДСТВЕННАЯ КАРТА НАЧИНКИ (публично) ============
// GET /api/fillings/[id] — полная карта из «Начинки.xlsx»: состав по
// компонентам с граммовками и шаги технологического процесса.
// Возвращает 404, если начинка не найдена или карта не заполнена.

import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const filling = await db.filling.findUnique({
      where: { id },
      select: { id: true, name: true, composition: true, technology: true, cardJson: true, isActive: true },
    })
    if (!filling || !filling.isActive) {
      return NextResponse.json({ error: 'Начинка не найдена' }, { status: 404 })
    }

    let card: unknown = null
    if (filling.cardJson) {
      try {
        card = JSON.parse(filling.cardJson)
      } catch {
        card = null
      }
    }

    return NextResponse.json({
      filling: {
        id: filling.id,
        name: filling.name,
        composition: filling.composition,
        technology: filling.technology,
        card,
      },
    })
  } catch (error) {
    console.error('GET /api/fillings/[id] failed:', error)
    return NextResponse.json({ error: 'Не удалось загрузить производственную карту' }, { status: 500 })
  }
}
