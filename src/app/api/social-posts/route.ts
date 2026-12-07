import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, requireRole, handleApiError } from '@/lib/auth'
import { SOCIAL_STATUSES, SOCIAL_CHANNELS } from '@/lib/social'
import { notify } from '@/lib/notify'

// Карточки публикации в соцсети. Конвейер владельца: карточка создаётся
// в проекте → согласование администратора → публикация.
// Автор (кондитер/контент-менеджер) видит свои карточки, админ — все.

const postSchema = z.object({
  targetType: z.enum(['PRODUCT', 'NEWS', 'CUSTOM']),
  targetId: z.string().optional(),
  caption: z.string().min(1).max(3000),
  mediaUrl: z.string().max(500).optional(),
  channels: z.array(z.enum(SOCIAL_CHANNELS)).min(1),
})

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const scope = new URL(request.url).searchParams.get('scope')
    const isAdmin = user.role === 'ADMIN'
    const where =
      isAdmin && scope === 'all'
        ? {}
        : { authorId: user.id }

    const posts = await db.socialPost.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    return NextResponse.json({ posts })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(['CONFECTIONER', 'ADMIN', 'COPYWRITER', 'BLOGGER'])
    const data = postSchema.parse(await request.json())

    const post = await db.socialPost.create({
      data: {
        authorId: user.id,
        targetType: data.targetType,
        targetId: data.targetId ?? null,
        caption: data.caption,
        mediaUrl: data.mediaUrl ?? null,
        channels: JSON.stringify(data.channels),
        status: SOCIAL_STATUSES.ON_REVIEW, // сразу на согласование администратору
      },
    })

    // уведомляем администраторов о новой карточке на согласовании
    const admins = await db.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })
    for (const admin of admins) {
      await notify(admin.id, 'Карточка на согласовании', `${user.name} отправил карточку публикации. Проверьте очередь в админ-панели.`, '/admin?tab=publications')
    }

    return NextResponse.json({ post }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Проверьте карточку: текст, каналы и тип обязательны' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
