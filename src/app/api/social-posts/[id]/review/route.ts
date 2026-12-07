import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, handleApiError, ApiError } from '@/lib/auth'
import { SOCIAL_STATUSES, canTransition } from '@/lib/social'
import { notify } from '@/lib/notify'

// Согласование карточки публикации администратором:
// approve → APPROVED, reject → REJECTED (с комментарием), schedule → SCHEDULED.

const reviewSchema = z.object({
  action: z.enum(['approve', 'reject', 'schedule']),
  comment: z.string().max(1000).optional(),
  scheduledAt: z.string().optional(), // для action=schedule
})

const STATUS_TEXT: Record<string, string> = {
  APPROVED: 'согласована',
  REJECTED: 'отклонена',
  SCHEDULED: 'запланирована',
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole('ADMIN')
    const { id } = await params
    const data = reviewSchema.parse(await request.json())

    const post = await db.socialPost.findUnique({ where: { id } })
    if (!post) throw new ApiError(404, 'Карточка не найдена')

    const target =
      data.action === 'approve'
        ? SOCIAL_STATUSES.APPROVED
        : data.action === 'reject'
          ? SOCIAL_STATUSES.REJECTED
          : SOCIAL_STATUSES.SCHEDULED

    if (!canTransition(post.status, target)) {
      throw new ApiError(409, `Переход ${post.status} → ${target} недопустим`)
    }
    if (target === SOCIAL_STATUSES.SCHEDULED && !data.scheduledAt) {
      throw new ApiError(400, 'Укажите время публикации (scheduledAt)')
    }

    const updated = await db.socialPost.update({
      where: { id },
      data: {
        status: target,
        reviewerId: post.reviewerId, // сохраняется от последнего решения до публикации
        reviewComment: data.comment ?? post.reviewComment,
        reviewedAt: new Date(),
        scheduledAt: target === SOCIAL_STATUSES.SCHEDULED ? new Date(data.scheduledAt as string) : post.scheduledAt,
      },
    })

    await notify(
      post.authorId,
      `Карточка ${STATUS_TEXT[target]}`,
      data.comment ? `Комментарий администратора: ${data.comment}` : 'Проверьте статус карточки в кабинете.',
      '/cabinet?tab=social',
    )

    return NextResponse.json({ post: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Некорректное действие согласования' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
