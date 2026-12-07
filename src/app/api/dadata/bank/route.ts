import { NextRequest, NextResponse } from 'next/server'
import { requireUser, handleApiError } from '@/lib/auth'
import { suggestBank, checkDadataRateLimit } from '@/lib/dadata'

// Банк по БИК (DaData bank / fallback-каталог).

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
    if (!q) return NextResponse.json({ error: 'Укажите БИК или название банка' }, { status: 400 })
    if (!checkDadataRateLimit(user.id)) {
      return NextResponse.json({ error: 'Слишком много запросов подсказок — попробуйте через минуту' }, { status: 429 })
    }
    const suggestions = await suggestBank(q, 5)
    return NextResponse.json({ suggestions })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
