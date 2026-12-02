import { NextRequest, NextResponse } from 'next/server'

/**
 * Защита уровня фреймворка:
 *
 * 1. CSRF (Origin-based): все мутирующие запросы (POST/PUT/PATCH/DELETE)
 *    принимаются только с того же origin, откуда запущено приложение.
 *    Клиент всегда ходит по относительным путям, поэтому совпадение
 *    гарантировано; запросы без Origin (curl, нативные клиенты) не отклоняются
 *    — для них авторизация/валидация действует на уровне API-роутов.
 *
 * 2. Security-заголовки. NB: frame-ancestors/X-Frame-Options намеренно
 *    НЕ ставятся — приложение легитимно встраивается в iframe превью-панели.
 */

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true // без Origin (non-browser клиент) — не CSRF-вектор

  // Дополнительный сигнал браузера: cross-site запросы блокируем сразу
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && !['same-origin', 'same-site', 'none'].includes(fetchSite)) {
    return false
  }

  try {
    const originUrl = new URL(origin)
    const host = request.headers.get('host')
    // Origin должен указывать на тот же host, что принял запрос
    return originUrl.host === host
  } catch {
    return false
  }
}

export function middleware(request: NextRequest) {
  if (MUTATING.has(request.method) && !isSameOrigin(request)) {
    return NextResponse.json(
      { error: 'Запрос отклонён: несовпадение origin (CSRF-защита)' },
      { status: 403 },
    )
  }

  const response = NextResponse.next()
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('X-DNS-Prefetch-Control', 'off')
  return response
}

export const config = {
  matcher: [
    // применяем ко всем путям, кроме статики Next.js
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp|woff2?)$).*)',
  ],
}
