import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, handleApiError, ApiError } from '@/lib/auth'
import { SOCIAL_STATUSES, canTransition } from '@/lib/social'
import { publishSocialPost } from '@/lib/scheduler'

// Публикация согласованной карточки в выбранные соцсети.
// Допустимые исходные статусы: APPROVED (прямо сейчас) и SCHEDULED (время наступило).
// Каналы без настроенных токенов честно возвращаются как skipped — публикация
// не отмечается, пока ни один канал реально не подтвердил выход поста.

function withCronSecret(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || !secret.trim()) return false
  return request.headers.get('x-cron-secret') === secret
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    let adminId: string | null = null
    try {
      const admin = await requireRole('ADMIN')
      adminId = admin.id
    } catch {
      // доступ без сессии — только планировщик с секретом cron
      if (!withCronSecret(request)) throw new ApiError(403, 'Недостаточно прав для публикации')
    }

    const { id } = await params
    const post = await db.socialPost.findUnique({ where: { id } })
    if (!post) throw new ApiError(404, 'Карточка не найдена')

    const isDueSchedule =
      post.status === SOCIAL_STATUSES.SCHEDULED && post.scheduledAt && post.scheduledAt <= new Date()
    const allowed =
      post.status === SOCIAL_STATUSES.APPROVED || isDueSchedule
    if (!allowed) {
      throw new ApiError(409, `Публикация возможна из статуса APPROVED или SCHEDULED (по времени); сейчас: ${post.status}`)
    }

    const result = await publishSocialPost(id)

    if (!result.published) {
      // ни один канал не подтвердил выход: остаёмся в APPROVED, показываем причины
      return NextResponse.json({
        published: false,
        status: post.status,
        results: result.results,
        note: 'Ни один канал не подтвердил публикацию — проверьте токены каналов (VK/Telegram) в настройках окружения.',
      })
    }

    const updated = await db.socialPost.findUnique({ where: { id } })
    if (adminId && updated?.reviewerId == null) {
      await db.socialPost.update({ where: { id }, data: { reviewerId: adminId } })
    }
    return NextResponse.json({ published: true, post: updated, results: result.results })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message, ...(status === 409 ? {} : {}) }, { status })
  }
}
