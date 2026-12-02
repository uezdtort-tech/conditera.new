import { cookies, headers } from 'next/headers'
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { db } from './db'
import type { User } from '@prisma/client'

const SESSION_COOKIE = 'conditera_session'
const SESSION_TTL_DAYS = 30

// ---------- пароли (scrypt, без внешних зависимостей) ----------

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const candidate = scryptSync(password, salt, 64)
  const original = Buffer.from(hash, 'hex')
  if (candidate.length !== original.length) return false
  return timingSafeEqual(candidate, original)
}

// ---------- сессии ----------

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000)
  await db.session.create({ data: { token, userId, expiresAt } })
  const cookieStore = await cookies()
  // Превью-панель открывает приложение в cross-origin iframe: там браузер
  // принимает только SameSite=None + Secure (HTTPS-шлюз). На localhost — Lax.
  const forwardedProto = (await headers())
    .get('x-forwarded-proto')
    ?.split(',')[0]
    .trim()
  const isHttps = forwardedProto === 'https'
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    path: '/',
    expires: expiresAt,
  })
  return token
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (token) {
    await db.session.deleteMany({ where: { token } })
  }
  cookieStore.delete(SESSION_COOKIE)
}

export async function getCurrentUser(): Promise<(User & { profile: import('@prisma/client').ConfectionerProfile | null }) | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null
  const session = await db.session.findUnique({
    where: { token },
    include: { user: { include: { profile: true } } },
  })
  if (!session) return null
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {})
    return null
  }
  return session.user
}

// серверная проверка прав: не доверяем данным клиента
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser()
  if (!user) throw new ApiError(401, 'Требуется авторизация')
  return user
}

// Роли сверяются с реестром src/lib/roles.ts. Допустима как одна роль,
// так и набор (пользователь должен иметь хотя бы одну из перечисленных).
export async function requireRole(role: string | string[]): Promise<User> {
  const user = await requireUser()
  const allowed = Array.isArray(role) ? role : [role]
  if (!allowed.includes(user.role)) throw new ApiError(403, 'Недостаточно прав для этого действия')
  return user
}

// ---------- ошибки API ----------

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function handleApiError(error: unknown): { error: string; status: number } {
  if (error instanceof ApiError) {
    return { error: error.message, status: error.status }
  }
  // Конкурентная запись в SQLite (гонка запросов): P1008 — таймаут сокета, P2034 — конфликт транзакции
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    ((error as { code?: string }).code === 'P1008' ||
      (error as { code?: string }).code === 'P2034')
  ) {
    return { error: 'База данных занята, повторите действие через мгновение', status: 503 }
  }
  console.error('[api] необработанная ошибка:', error)
  return { error: 'Внутренняя ошибка сервера', status: 500 }
}
