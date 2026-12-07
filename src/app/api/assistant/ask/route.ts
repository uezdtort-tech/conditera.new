import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import type { Message } from '@prisma/client'
import { db } from '@/lib/db'
import { requireUser, handleApiError, ApiError } from '@/lib/auth'
import { answerQuestion } from '@/lib/rag'

// ИИ-помощник платформы (роль AI_ASSISTANT, rbac-matrix §4.3).
// Ответ на вопрос пользователя по базе знаний (RAG). Если передан requestId —
// ответ публикуется системным сообщением (isSystem = true) в чате заявки.
// Персональные данные других пользователей не выдаются по дизайну роли.

async function assertRequestAccess(user: { id: string }, requestId: string) {
  const req = await db.cakeRequest.findUnique({
    where: { id: requestId },
    include: { offers: { select: { confectionerId: true } } },
  })
  if (!req) throw new ApiError(404, 'Заявка не найдена')
  if (req.buyerId !== user.id && !req.offers.some((o) => o.confectionerId === user.id)) {
    throw new ApiError(403, 'Нет доступа к этой переписке')
  }
  return req
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z
      .object({ question: z.string().min(3).max(1000), requestId: z.string().optional() })
      .parse(await request.json())

    if (data.requestId) await assertRequestAccess(user, data.requestId)

    const result = await answerQuestion(data.question)

    let message: Message | null = null
    if (data.requestId) {
      const prefix = result.llmUsed ? 'ИИ-помощник' : 'ИИ-помощник (по базе знаний)'
      message = await db.message.create({
        data: {
          senderId: null, // системное сообщение: роль AI_ASSISTANT без пользовательской сессии
          requestId: data.requestId,
          text: `${prefix}:\n\n${result.answer}`,
          isSystem: true,
        },
      })
    }

    return NextResponse.json({
      answer: result.answer,
      sources: result.sources,
      llmUsed: result.llmUsed,
      message,
    })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Вопрос слишком короткий или длинный' }, { status: 400 })
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
