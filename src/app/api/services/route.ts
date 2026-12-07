import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, handleApiError } from '@/lib/auth'

// Каталог услуг платформы (волна 7): аниматоры, площадки, декор, фото.
// GET — публичный список; POST — поставщик услуг создаёт карточку.

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const kind = searchParams.get('kind') ?? undefined
    const services = await db.service.findMany({
      where: { isActive: true, ...(kind ? { kind } : {}) },
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { id: true, name: true, role: true } },
      },
      take: 100,
    })
    return NextResponse.json({ services })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

const serviceSchema = z.object({
  kind: z.string().min(2).max(50), // реестр kinds: ANIMATOR_PROGRAM, VENUE, DECOR, PHOTO...
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  priceKopecks: z.number().int().min(0).optional(),
  durationMin: z.number().int().min(15).max(24 * 60).optional(),
  city: z.string().max(100).optional(),
})

const SERVICE_PROVIDER_ROLES = ['SUPPLIER', 'VENUE_OWNER', 'ANIMATOR_AGENCY', 'CONFECTIONER', 'ADMIN'] as const

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole([...SERVICE_PROVIDER_ROLES])
    const data = serviceSchema.parse(await request.json())
    const service = await db.service.create({
      data: {
        ownerUserId: user.id,
        kind: data.kind,
        title: data.title,
        description: data.description ?? null,
        priceKopecks: data.priceKopecks ?? 0,
        durationMin: data.durationMin ?? null,
        city: data.city ?? null,
      },
    })
    return NextResponse.json({ service }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Проверьте карточку услуги: тип и название обязательны' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
