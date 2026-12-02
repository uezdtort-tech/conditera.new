'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { api, ApiClientError } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { postAuthDestination } from '@/lib/roles'
import type { AuthUser } from '@/types'

type Provider = 'yandex' | 'vk' | 'google' | 'apple'

// ---------- Брендовые иконки (inline SVG, без внешних зависимостей) ----------

function YandexIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12.6 2h-2.1C8.3 2 6.9 2.9 6.1 4.4c-.3.6-.4 1.3-.4 2.1 0 .5.1 1.1.2 1.7.1.5.2.9.3 1.2l1.9 7.5c.2.8.5 1.4 1 1.8.5.4 1.2.6 2.1.6h1.1l-2.3-8.7c-.1-.5-.2-.9-.2-1.3 0-.6.1-1.1.3-1.5.5-1.1 1.5-1.7 3-1.9L15.6 19h3.5L13.9 2h-1.3z"
        fill="#FC3F1D"
      />
    </svg>
  )
}

function VkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#0077FF" />
      <path
        d="M12.8 16.4c-4.5 0-7.3-3.1-7.4-8.2h2.3c.1 3.7 1.8 5.3 3.1 5.6V8.2h2.2v3.3c1.3-.1 2.7-1.7 3.2-3.3h2.2c-.3 1.6-1.4 3-2.5 3.8 1.1.7 2.4 2.1 2.9 4.4h-2.4c-.4-1.6-1.6-2.9-3.4-3v3h-.2z"
        fill="#fff"
      />
    </svg>
  )
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" fill="#4285F4" />
      <path d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.5 1.2-4 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" fill="#34A853" />
      <path d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" fill="#FBBC05" />
      <path d="M12 4.7c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-5 6.7-5z" fill="#EA4335" />
    </svg>
  )
}

function AppleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M17.1 12.7c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.8-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.8 1.3 10.3.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.4-.8s2 .8 3.4.8c1.4 0 2.3-1.3 3.2-2.5.7-1 1.3-2.2 1.6-3.4-1.9-.8-3-2.2-3-3.7zM14.4 4.9c.7-.9 1.2-2.1 1.1-3.4-1.1.1-2.4.8-3.1 1.6-.7.8-1.3 2-1.1 3.3 1.2.1 2.4-.6 3.1-1.5z"
        fill="currentColor"
      />
    </svg>
  )
}

// ---------- Кнопки соц. входа ----------

const MAIN_PROVIDERS: Array<{ provider: Provider; label: string; icon: React.ReactNode }> = [
  { provider: 'yandex', label: 'Яндекс ID', icon: <YandexIcon className="h-5 w-5" /> },
  { provider: 'vk', label: 'VK ID', icon: <VkIcon className="h-5 w-5" /> },
  { provider: 'google', label: 'Google', icon: <GoogleIcon className="h-5 w-5" /> },
]

export function SocialAuthButtons({ disabled }: { disabled?: boolean }) {
  const { setUser, loadUser, navigate } = useApp()
  const [pending, setPending] = useState<Provider | null>(null)

  const doSocial = async (provider: Provider, label: string) => {
    setPending(provider)
    try {
      const data = await api<{ user: AuthUser; provider: string; demo: boolean }>('/api/auth/social', {
        method: 'POST',
        body: { provider },
      })
      setUser(data.user)
      await loadUser()
      toast.success(
        data.demo
          ? `Вход через ${data.provider} выполнен (демо-режим OAuth)`
          : `Вход через ${data.provider} выполнен`,
      )
      navigate({ name: postAuthDestination(data.user.role) })
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : `Не удалось войти через ${label}`)
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="mt-5">
      <div className="relative my-4 text-center" role="separator" aria-label="или">
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" aria-hidden />
        <span className="relative z-10 bg-card px-3 text-xs text-muted-foreground">или войдите через</span>
      </div>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Быстрый вход через внешние сервисы">
        {MAIN_PROVIDERS.map((p) => (
          <button
            key={p.provider}
            type="button"
            disabled={disabled || pending !== null}
            onClick={() => void doSocial(p.provider, p.label)}
            aria-label={`Войти через ${p.label}`}
            className="flex h-10 items-center justify-center gap-2 rounded-lg border bg-card text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            {pending === p.provider ? (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent"
                aria-hidden
              />
            ) : (
              p.icon
            )}
            <span className="hidden sm:inline">{p.label}</span>
          </button>
        ))}
      </div>

      {/* Apple ID — по правилам Apple кнопка предлагается на мобильных устройствах */}
      <button
        type="button"
        disabled={disabled || pending !== null}
        onClick={() => void doSocial('apple', 'Apple ID')}
        aria-label="Войти через Apple ID (только на мобильных устройствах)"
        className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-black text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 md:hidden"
      >
        {pending === 'apple' ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
        ) : (
          <AppleIcon className="h-5 w-5" />
        )}
        <span>Продолжить с Apple ID</span>
      </button>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
        Вход через внешние сервисы работает в демо-режиме: подключение OAuth-приложений Яндекс ID, VK ID, Google и
        Apple выполняется на этапе production-развёртывания.
      </p>
    </div>
  )
}
