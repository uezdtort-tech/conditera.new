/**
 * In-memory rate limiter (скользящее окно).
 *
 * Достаточно для одного Node-процесса этой сборки; при переходе на
 * PostgreSQL/горизонтальное масштабирование заменить на Redis-бэкенд
 * (интерфейс limiter.check() сохраняется).
 */

const WINDOW_MS = 60_000

interface Bucket {
  hits: number[]
}

const buckets = new Map<string, Bucket>()
let lastCleanup = Date.now()

function cleanup(now: number) {
  if (now - lastCleanup < WINDOW_MS) return
  lastCleanup = now
  for (const [key, bucket] of buckets) {
    bucket.hits = bucket.hits.filter((t) => now - t < WINDOW_MS)
    if (bucket.hits.length === 0) buckets.delete(key)
  }
}

export interface RateLimitResult {
  allowed: boolean
  retryAfterSec: number
  remaining: number
}

export function rateLimit(key: string, limit: number, windowMs = WINDOW_MS): RateLimitResult {
  const now = Date.now()
  cleanup(now)

  const bucket = buckets.get(key) ?? { hits: [] }
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs)

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0]
    buckets.set(key, bucket)
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
      remaining: 0,
    }
  }

  bucket.hits.push(now)
  buckets.set(key, bucket)
  return { allowed: true, retryAfterSec: 0, remaining: limit - bucket.hits.length }
}

/** IP клиента из заголовков шлюза (учитываем цепочку прокси) */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? 'unknown'
}
