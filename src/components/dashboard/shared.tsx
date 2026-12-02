'use client'

// ============ КАРКАС КАБИНЕТОВ (DashboardShell) ============
// Техконтракт: единая шапка (заголовок + метка роли) + вкладки + контент.
// Используется всеми кабинетами: buyer-dashboard, admin-dashboard,
// dashboard-extra; кабинет кондитера подключает VerificationStatusBanner и
// EmptyState из этого модуля.

import { useEffect, useState, type ReactNode } from 'react'
import { AlertCircle, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useApp } from '@/lib/store'
import { ROLE_REGISTRY, roleLabel, type AppRole } from '@/lib/roles'

export interface DashboardTab {
  id: string
  label: string
}

interface DashboardShellProps {
  role: AppRole
  title: string
  subtitle?: string
  icon?: LucideIcon
  tabs?: DashboardTab[]
  activeTab?: string
  onTabChange?: (tabId: string) => void
  children: ReactNode
}

export function DashboardShell({ role, title, subtitle, icon: Icon, tabs, activeTab, onTabChange, children }: DashboardShellProps) {
  const def = ROLE_REGISTRY[role]
  return (
    <section aria-label={title} className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      <div className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50 via-stone-50 to-rose-50 dark:border-amber-900/40 dark:from-amber-950/40 dark:via-stone-900 dark:to-rose-950/40 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          {Icon && (
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100 sm:text-2xl">{title}</h1>
              <Badge variant={def.status === 'implemented' ? 'default' : 'secondary'} className="shrink-0">
                {roleLabel(role)}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {subtitle ?? def.description}
            </p>
          </div>
        </div>

        {tabs && tabs.length > 0 && (
          <nav aria-label="Разделы кабинета" className="mt-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange?.(t.id)}
                aria-current={activeTab === t.id ? 'page' : undefined}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === t.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-white/70 text-stone-600 hover:bg-white hover:text-stone-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        )}
      </div>

      <div className="mt-5">{children}</div>
    </section>
  )
}

// ---------- KPI-карточка ----------

interface KpiCardProps {
  label: string
  value: string
  hint?: string
  icon?: LucideIcon
}

export function KpiCard({ label, value, hint, icon: Icon }: KpiCardProps) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        {Icon && <Icon className="h-4 w-4 text-primary" aria-hidden />}
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      </div>
      <p className="mt-2 text-xl font-bold text-stone-900 sm:text-2xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

// ---------- состояния ----------

interface EmptyStateProps {
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
        <p className="font-medium text-stone-900">{title}</p>
        {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
        {action && <div className="mt-2">{action}</div>}
      </CardContent>
    </Card>
  )
}

export function LoadingState({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="Загрузка">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  )
}

export function KpiSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="border-red-200 bg-red-50/50">
      <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center">
        <AlertCircle className="h-5 w-5 shrink-0 text-red-600" aria-hidden />
        <p className="flex-1 text-sm text-red-800">{message}</p>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry}>
            Повторить
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

// ---------- гейт кабинета (не авторизован) ----------

export function CabinetLoginGate({ title, description }: { title: string; description: string }) {
  const { navigate } = useApp()
  return (
    <section className="mx-auto w-full max-w-md px-4 py-16">
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-lg font-semibold text-stone-900">{title}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
          <Button className="mt-2" onClick={() => navigate({ name: 'auth', mode: 'login' })}>
            Войти
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}

// ---------- баннер верификации (В-9) ----------

export function VerificationStatusBanner({ verified }: { verified: boolean }) {
  const { navigate } = useApp()
  if (verified) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="text-sm font-medium text-emerald-900">
          Профиль верифицирован — заявки покупателей приходят автоматически, бейдж «Проверен» показывается в каталоге.
        </p>
      </div>
    )
  }
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="text-sm font-medium text-amber-900">
        Профиль на проверке: администрация платформы подтверждает данные вручную. До верификации брони в заявку
        не приходят автоматически.
      </p>
      <button
        type="button"
        onClick={() => navigate({ name: 'cabinet', tab: 'profile' })}
        className="mt-2 text-sm font-medium text-amber-900 underline underline-offset-2 hover:no-underline"
      >
        Заполнить профиль →
      </button>
    </div>
  )
}

// ---------- хук ленивой загрузки раздела кабинета ----------

// Загружает данные, когда раздел активен; повтор запроса — по attempt.
export function useTabData<T>(tab: string, activeTab: string, url: string): {
  data: T | null
  loading: boolean
  error: string | null
  retry: () => void
} {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (tab !== activeTab) return
    let cancelled = false
    const run = async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(url)
        const json = (await res.json()) as T & { error?: string }
        if (!res.ok) throw new Error(json.error || 'Не удалось загрузить данные')
        if (!cancelled) setData(json)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Не удалось загрузить данные')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [tab, activeTab, url, attempt])

  return { data, loading, error, retry: () => setAttempt((a) => a + 1) }
}
