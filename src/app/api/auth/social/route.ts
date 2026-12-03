import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { createSession, hashPassword, handleApiError, ApiError } from '@/lib/auth'
import { rateLimit, clientIp } from '@/lib/rate-limit'

/**
 * Демо-режим OAuth (Яндекс ID, VK ID, Google, Apple ID).
 *
 * Реальная схема требует client_id/client_secret у каждого провайдера и
 * redirect_uri. В этой сборке (demo) эндпоинт имитирует успешный колбэк
 * провайдера: находит или создаёт аккаунт, привязанный к провайдеру,
 * и открывает сессию. При передаче email/name от провайдера
 * используется именно он (upsert по email).
 */

const providerEnum = z.enum(['yandex', 'vk', 'google', 'apple'])

const socialSchema = z.object({
  provider: providerEnum,
  email: z.string().email('Некорректный email от провайдера').optional(),
  name: z.string().min(1).max(120).optional(),
})

const PROVIDER_META: Record<z.infer<typeof providerEnum>, { label: string; domain: string; defaultName: string }> = {
  yandex: { label: 'Яндекс ID', domain: 'ya.conditera.ru', defaultName: 'Гость Яндекс ID' },
  vk: { label: 'VK ID', domain: 'vk.conditera.ru', defaultName: 'Гость VK ID' },
  google: { label: 'Google', domain: 'google.conditera.ru', defaultName: 'Гость Google' },
  apple: { label: 'Apple ID', domain: 'apple.conditera.ru', defaultName: 'Гость Apple ID' },
}

export async function POST(request: NextRequest) {
  try {
    // Ограничение частоты: 10 соц. входов в минуту на IP
    const rl = rateLimit(`social:${clientIp(request)}`, 10)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Слишком много попыток. Повторите через ${rl.retryAfterSec} с.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
      )
    }
    const data = socialSchema.parse(await request.json())
    const meta = PROVIDER_META[data.provider]

    // Email, «возвращённый провайдером», иначе стабильный демо-адрес провайдера
    const email = (data.email ?? `${data.provider}@${meta.domain}`).toLowerCase()
    const name = data.name?.trim() || meta.defaultName

    let user = await db.user.findUnique({ where: { email }, include: { profile: true } })
    if (!user) {
      user = await db.user.create({
        data: {
          email,
          name,
          role: 'BUYER',
          city: '',
          passwordHash: hashPassword(`${data.provider}-oauth-${Date.now()}`),
          pdnConsentAt: new Date(), // согласие зафиксировано на UI перед входом через соцсеть
        },
        include: { profile: true },
      })
    }

    await createSession(user.id)
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        city: user.city,
        profile: user.profile,
      },
      provider: meta.label,
      demo: true,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ApiError(400, error.issues[0]?.message ?? 'Некорректные данные')
    }
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
