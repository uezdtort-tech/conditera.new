import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, handleApiError } from '@/lib/auth'
import { ASSIGNABLE_ROLES } from '@/lib/roles'

// GET /api/admin/users?q=&role=&take= — список пользователей платформы.
// Только для ADMIN. Включает профиль кондитера (для верификации) и счётчики.
export async function GET(request: NextRequest) {
  try {
    await requireRole('ADMIN')
    const params = request.nextUrl.searchParams
    const q = params.get('q')?.trim() ?? ''
    const role = params.get('role') ?? ''
    const take = Math.min(Number(params.get('take') ?? 50) || 50, 100)

    const users = await db.user.findMany({
      where: {
        AND: [
          q ? { OR: [{ email: { contains: q } }, { name: { contains: q } }] } : {},
          role ? { role } : {},
        ],
      },
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        city: true,
        role: true,
        createdAt: true,
        profile: {
          select: {
            displayName: true,
            activityType: true,
            verified: true,
            ratingAvg: true,
            ratingCount: true,
            ordersDone: true,
            balanceKopecks: true,
            escrowKopecks: true,
          },
        },
        _count: { select: { orders: true, products: true, sessions: true } },
      },
    })

    return NextResponse.json({ users })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

const patchSchema = z.object({
  userId: z.string().min(1),
  role: z.string().optional(),
  verified: z.boolean().optional(),
})

// PATCH /api/admin/users — смена роли и/или верификации. Только для ADMIN.
// Каждое изменение — уведомление пользователю (Notification).
export async function PATCH(request: NextRequest) {
  try {
    await requireRole('ADMIN')
    const data = patchSchema.parse(await request.json())

    const target = await db.user.findUnique({
      where: { id: data.userId },
      include: { profile: true },
    })
    if (!target) return NextResponse.json({ error: 'Пользователь не найден' }, { status: 404 })

    const notifications: { title: string; text: string }[] = []

    if (data.role !== undefined && data.role !== target.role) {
      if (!(ASSIGNABLE_ROLES as string[]).includes(data.role)) {
        return NextResponse.json({ error: 'Недопустимая роль' }, { status: 400 })
      }
      // безопасно менять роль на кондитера: профиль создаётся при отсутствии
      await db.$transaction(async (tx) => {
        await tx.user.update({ where: { id: target.id }, data: { role: data.role! } })
        if (data.role === 'CONFECTIONER' && !target.profile) {
          await tx.confectionerProfile.create({
            data: { userId: target.id, displayName: target.name, city: target.city ?? 'Москва' },
          })
        }
      })
      notifications.push({
        title: 'Роль аккаунта изменена',
        text: `Администратор установил роль: ${data.role}. Кабинет доступен в меню профиля.`,
      })
    }

    if (data.verified !== undefined && target.profile && target.profile.verified !== data.verified) {
      await db.confectionerProfile.update({
        where: { userId: target.id },
        data: { verified: data.verified },
      })
      notifications.push({
        title: data.verified ? 'Профиль верифицирован' : 'Верификация снята',
        text: data.verified
          ? 'Ваш профиль кондитера подтверждён платформой. Заявки покупателей будут приходить автоматически.'
          : 'Администратор снял верификацию профиля. Проверьте данные профиля в кабинете.',
      })
    }

    for (const n of notifications) {
      await db.notification.create({ data: { userId: target.id, ...n } })
    }

    const updated = await db.user.findUnique({
      where: { id: target.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        profile: { select: { displayName: true, verified: true, activityType: true } },
      },
    })

    return NextResponse.json({ ok: true, user: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
