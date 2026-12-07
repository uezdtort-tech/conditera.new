import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireUser, handleApiError } from '@/lib/auth'
import { suggestAddress, checkDadataRateLimit } from '@/lib/dadata'

// Подсказки адреса (DaData / fallback-каталог). Только для авторизованных
// пользователей; лимит подсказок — 30 запросов/мин на пользователя.

const querySchema = z.object({ q: z.string().min(1).max(200) })

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const { q, city } = querySchema.extend({ city: z.string().max(100).optional() }).parse({
      q: request.nextUrl.searchParams.get('q') ?? '',
      city: request.nextUrl.searchParams.get('city') ?? undefined,
    })
    if (!checkDadataRateLimit(user.id)) {
      return NextResponse.json({ error: 'Слишком много запросов подсказок — попробуйте через минуту' }, { status: 429 })
    }
    const suggestions = await suggestAddress(q, city, 5)
    return NextResponse.json({ suggestions })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Пустой запрос подсказок' }, { status: 400 })
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
