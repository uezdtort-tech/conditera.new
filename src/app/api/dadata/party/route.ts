import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireUser, handleApiError } from '@/lib/auth'
import { suggestParty, checkDadataRateLimit } from '@/lib/dadata'

// Контрагент по ИНН (DaData party / fallback с проверкой контрольного числа).
// legalFormShort: «ООО» для юрлиц, «ИП» для индивидуальных предпринимателей;
// statusLabel: «Действующая» | «Ликвидирована».

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser()
    const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
    if (!q) return NextResponse.json({ error: 'Укажите ИНН или название' }, { status: 400 })
    if (!checkDadataRateLimit(user.id)) {
      return NextResponse.json({ error: 'Слишком много запросов подсказок — попробуйте через минуту' }, { status: 429 })
    }
    const suggestions = await suggestParty(q, 5)
    return NextResponse.json({ suggestions })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
