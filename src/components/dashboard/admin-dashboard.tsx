'use client'

// ============ КАБИНЕТ АДМИНИСТРАТОРА (dashboard-admin) ============
// Управление платформой: обзор, пользователи и роли, верификация
// кондитеров, споры, финансовый ledger. Данные — /api/admin/* (ADMIN-only).

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  LayoutDashboard,
  ScrollText,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { formatDateTime, formatMoney } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { ASSIGNABLE_ROLES, ROLE_REGISTRY, roleLabel } from '@/lib/roles'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Switch } from '@/components/ui/switch'
import {
  DashboardShell,
  EmptyState,
  ErrorState,
  KpiCard,
  KpiSkeleton,
  LoadingState,
  useTabData,
} from '@/components/dashboard/shared'

const TABS = [
  { id: 'overview', label: 'Обзор' },
  { id: 'users', label: 'Пользователи' },
  { id: 'verifications', label: 'Верификация' },
  { id: 'publications', label: 'Публикации' },
  { id: 'disputes', label: 'Споры' },
  { id: 'finance', label: 'Финансы' },
  { id: 'settings', label: 'Платежи' },
]

interface AdminUser {
  id: string
  email: string
  name: string
  phone?: string | null
  city?: string | null
  role: string
  createdAt: string
  profile?: {
    displayName: string
    activityType: string
    verified: boolean
    ratingAvg: number
    ratingCount: number
    ordersDone: number
    balanceKopecks: number
    escrowKopecks: number
  } | null
  _count: { orders: number; products: number; sessions: number }
}

interface AdminOverview {
  usersByRole: { role: string; count: number }[]
  usersTotal: number
  products: { total: number; active: number }
  orders: { total: number; byStatus: { status: string; count: number }[] }
  finance: {
    gmvKopecks: number
    commissionKopecks: number
    masterPayoutKopecks: number
    escrowKopecks: number
    confectionerBalanceKopecks: number
  }
  disputesOpen: number
  pendingVerifications: number
  payoutsByStatus: { status: string; count: number }[]
}

interface AdminDispute {
  id: string
  subject: string
  description: string
  amountAtRiskKopecks: number
  status: string
  resolution?: string | null
  createdAt: string
  order: {
    id: string
    number: string
    status: string
    totalKopecks: number
    buyer: { id: string; name: string }
    confectioner: { id: string; name: string }
  }
  openedBy: { id: string; name: string; role: string }
}

interface LedgerSummary {
  summary: Record<string, { debitKopecks: number; creditKopecks: number; entries: number }>
  transactions: {
    id: string
    businessType: string
    status: string
    idempotencyKey: string
    createdAt: string
    entries: { accountCode: string; direction: string; amountKopecks: number }[]
  }[]
}

const DISPUTE_LABELS: Record<string, string> = {
  OPEN: 'Открыт',
  RESOLVED_FOR_BUYER: 'Решён в пользу покупателя',
  RESOLVED_FOR_SELLER: 'Решён в пользу кондитера',
  CLOSED: 'Закрыт',
}

const ACCOUNT_LABELS: Record<string, string> = {
  BUYER_ESCROW: 'Эскроу покупателя',
  MASTER_ESCROW: 'Эскроу кондитера',
  MASTER_BALANCE: 'Баланс кондитера',
  PLATFORM_COMMISSION: 'Комиссия платформы',
  SERVICE_FEE: 'Сервисный сбор',
  BUYER_PAID: 'Оплачено покупателем',
  EXTERNAL_PAYOUT: 'Внешние выплаты',
}

export function AdminDashboard() {
  const { user, navigate } = useApp()
  const [tab, setTab] = useState('overview')

  const overview = useTabData<AdminOverview>('overview', tab, '/api/admin/overview')
  const disputes = useTabData<{ disputes: AdminDispute[] }>('disputes', tab, '/api/admin/disputes')
  const ledger = useTabData<LedgerSummary>('finance', tab, '/api/admin/ledger')
  const paymentSettings = useTabData<PlatformPaymentSettings>('settings', tab, '/api/admin/settings')

  if (!user) return null

  return (
    <DashboardShell
      role={user.role}
      title="Управление платформой"
      icon={LayoutDashboard}
      tabs={TABS}
      activeTab={tab}
      onTabChange={setTab}
    >
      {tab === 'overview' && (
        <OverviewTab
          data={overview.data}
          loading={overview.loading}
          error={overview.error}
          onRetry={overview.retry}
        />
      )}
      {tab === 'users' && <UsersTab />}
      {tab === 'verifications' && <VerificationsTab onDone={() => overview.retry()} />}
      {tab === 'publications' && <PublicationsTab onDone={() => overview.retry()} />}
      {tab === 'disputes' && (
        <DisputesTab
          disputes={disputes.data?.disputes ?? null}
          loading={disputes.loading}
          error={disputes.error}
          onRetry={disputes.retry}
          onOpenOrder={(id) => navigate({ name: 'order', orderId: id })}
        />
      )}
      {tab === 'finance' && (
        <LedgerTab
          data={ledger.data}
          loading={ledger.loading}
          error={ledger.error}
          onRetry={ledger.retry}
        />
      )}
      {tab === 'settings' && (
        <SettingsTab
          data={paymentSettings.data}
          loading={paymentSettings.loading}
          error={paymentSettings.error}
          onRetry={paymentSettings.retry}
          reload={paymentSettings.retry}
        />
      )}
    </DashboardShell>
  )
}

// ---------- Обзор ----------

function OverviewTab({
  data,
  loading,
  error,
  onRetry,
}: {
  data: AdminOverview | null
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  if (loading) return <KpiSkeleton />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Пользователи" value={String(data.usersTotal)} hint="все роли платформы" icon={Users} />
        <KpiCard label="GMV" value={formatMoney(data.finance.gmvKopecks)} hint="оплаченные заказы" icon={Banknote} />
        <KpiCard
          label="Комиссия платформы"
          value={formatMoney(data.finance.commissionKopecks)}
          hint={`выплаты мастерам: ${formatMoney(data.finance.masterPayoutKopecks)}`}
          icon={ScrollText}
        />
        <KpiCard
          label="В эскроу"
          value={formatMoney(data.finance.escrowKopecks)}
          hint={`балансы кондитеров: ${formatMoney(data.finance.confectionerBalanceKopecks)}`}
          icon={ShieldAlert}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Заказы по статусам ({data.orders.total})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {data.orders.byStatus.length === 0 ? (
              <p className="text-sm text-muted-foreground">Заказов ещё нет</p>
            ) : (
              data.orders.byStatus
                .slice()
                .sort((a, b) => b.count - a.count)
                .map((s) => (
                  <Badge key={s.status} variant="secondary">
                    {s.status}: {s.count}
                  </Badge>
                ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Требует внимания</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="flex items-center gap-2">
              <BadgeCheck className="h-4 w-4 text-amber-600" />
              Профилей на верификации: <strong>{data.pendingVerifications}</strong>
            </p>
            <p className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              Открытых споров: <strong>{data.disputesOpen}</strong>
            </p>
            <p className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Пользователей по ролям:{' '}
              {data.usersByRole
                .slice()
                .sort((a, b) => b.count - a.count)
                .map((r) => `${roleLabel(r.role)} — ${r.count}`)
                .join(', ')}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ---------- Пользователи и роли ----------

function UsersTab() {
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [saving, setSaving] = useState<string | null>(null)

  const url = useMemo(() => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (roleFilter !== 'all') params.set('role', roleFilter)
    const s = params.toString()
    return `/api/admin/users${s ? `?${s}` : ''}`
  }, [q, roleFilter])

  const { data, loading, error, retry } = useTabData<{ users: AdminUser[] }>('users', 'users', url)
  const [query, setQuery] = useState(q)

  const changeRole = async (userId: string, role: string) => {
    setSaving(userId)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role }),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(json.error || 'Не удалось изменить роль')
      toast.success('Роль изменена, пользователь уведомлён')
      retry()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Ошибка')
    } finally {
      setSaving(null)
    }
  }

  const toggleVerified = async (userId: string, verified: boolean) => {
    setSaving(userId)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, verified }),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(json.error || 'Не удалось изменить верификацию')
      toast.success(verified ? 'Верификация выдана' : 'Верификация снята')
      retry()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Ошибка')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setQ(query)
          }}
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по имени или email"
            aria-label="Поиск пользователей"
          />
          <Button type="submit" variant="outline">
            Найти
          </Button>
        </form>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-full sm:w-56" aria-label="Фильтр по роли">
            <SelectValue placeholder="Все роли" />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            <SelectItem value="all">Все роли</SelectItem>
            {ASSIGNABLE_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_REGISTRY[r].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={retry} />
      ) : !data || data.users.length === 0 ? (
        <EmptyState title="Пользователи не найдены" description="Измените условия поиска или фильтр роли." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="max-h-96 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Пользователь</TableHead>
                    <TableHead className="hidden sm:table-cell">Активность</TableHead>
                    <TableHead>Роль</TableHead>
                    <TableHead>Верификация</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <p className="text-xs text-muted-foreground">
                          заказов: {u._count.orders} · изделий: {u._count.products}
                        </p>
                        {u.profile && (
                          <p className="text-xs text-muted-foreground">
                            баланс: {formatMoney(u.profile.balanceKopecks)} · эскроу: {formatMoney(u.profile.escrowKopecks)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Select value={u.role} onValueChange={(r) => void changeRole(u.id, r)} disabled={saving === u.id}>
                          <SelectTrigger className="w-44" aria-label={`Роль ${u.name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="max-h-72">
                            {ASSIGNABLE_ROLES.map((r) => (
                              <SelectItem key={r} value={r}>
                                {ROLE_REGISTRY[r].label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        {u.profile ? (
                          <Button
                            size="sm"
                            variant={u.profile.verified ? 'secondary' : 'outline'}
                            disabled={saving === u.id}
                            onClick={() => void toggleVerified(u.id, !u.profile!.verified)}
                          >
                            {u.profile.verified ? 'Проверен — снять' : 'На проверке — выдать'}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ---------- Верификация кондитеров ----------

function VerificationsTab({ onDone }: { onDone: () => void }) {
  const { data, loading, error, retry } = useTabData<{ users: AdminUser[] }>('verifications', 'verifications', '/api/admin/users?role=CONFECTIONER&take=100')
  const [saving, setSaving] = useState<string | null>(null)

  const pending = (data?.users ?? []).filter((u) => u.profile && !u.profile.verified)
  const verified = (data?.users ?? []).filter((u) => u.profile?.verified)

  const setVerified = async (userId: string, verified: boolean) => {
    setSaving(userId)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, verified }),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(json.error || 'Не удалось изменить верификацию')
      toast.success(verified ? 'Профиль верифицирован' : 'Верификация снята')
      retry()
      onDone()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Ошибка')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">На проверке ({pending.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState rows={2} />
          ) : error ? (
            <ErrorState message={error} onRetry={retry} />
          ) : pending.length === 0 ? (
            <EmptyState title="Очередь пуста" description="Непроверенных профилей кондитеров нет." />
          ) : (
            <div className="space-y-2">
              {pending.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{u.profile!.displayName}</p>
                    <p className="text-xs text-muted-foreground">
                      {u.name} · {u.email} · {u.city ?? '—'}
                    </p>
                  </div>
                  <Button size="sm" disabled={saving === u.id} onClick={() => void setVerified(u.id, true)}>
                    <BadgeCheck className="mr-1.5 h-4 w-4" /> Верифицировать
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Проверенные ({verified.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState rows={2} />
          ) : verified.length === 0 ? (
            <EmptyState title="Проверенных профилей нет" />
          ) : (
            <div className="space-y-2">
              {verified.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{u.profile!.displayName}</p>
                    <p className="text-xs text-muted-foreground">
                      {u.city ?? '—'} · заказов: {u.profile!.ordersDone} · рейтинг {u.profile!.ratingAvg.toFixed(1)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving === u.id}
                    onClick={() => void setVerified(u.id, false)}
                  >
                    Снять верификацию
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ---------- Споры ----------

// ---------- Публикации в соцсети: согласование карточек ----------

interface AdminSocialPost {
  id: string
  authorId: string
  author?: { id: string; name: string }
  targetType: string
  caption: string
  mediaUrl?: string | null
  channels: string
  status: string
  scheduledAt?: string | null
  reviewComment?: string | null
  externalUrls?: string | null
  createdAt: string
}

const POST_STATUS_BADGE: Record<string, { text: string; className: string }> = {
  DRAFT: { text: 'Черновик', className: 'bg-muted text-muted-foreground' },
  ON_REVIEW: { text: 'На согласовании', className: 'bg-amber-100 text-amber-800' },
  APPROVED: { text: 'Согласована', className: 'bg-green-100 text-green-800' },
  REJECTED: { text: 'Отклонена', className: 'bg-red-100 text-red-700' },
  SCHEDULED: { text: 'Запланирована', className: 'bg-blue-100 text-blue-800' },
  PUBLISHED: { text: 'Опубликована', className: 'bg-primary/10 text-primary' },
}

function PublicationsTab({ onDone }: { onDone: () => void }) {
  const { data, loading, error, retry } = useTabData<{ posts: AdminSocialPost[] }>('publications', 'publications', '/api/social-posts?scope=all')
  const [busy, setBusy] = useState<string | null>(null)
  const [scheduleFor, setScheduleFor] = useState<string | null>(null)
  const [scheduleAt, setScheduleAt] = useState('')

  const posts = data?.posts ?? []
  const pending = posts.filter((p) => p.status === 'ON_REVIEW')

  const act = async (id: string, action: 'approve' | 'reject' | 'publish' | 'schedule', comment?: string) => {
    setBusy(id)
    try {
      if (action === 'publish') {
        const res = await fetch(`/api/social-posts/${id}/publish`, { method: 'POST' })
        const json = (await res.json()) as { published?: boolean; note?: string; error?: string; results?: Array<{ channel: string; ok: boolean; skipped?: boolean; reason?: string; url?: string }> }
        if (!res.ok) throw new Error(json.error || 'Не удалось опубликовать')
        if (json.published) {
          toast.success('Карточка опубликована')
        } else {
          const reasons = (json.results ?? []).map((r) => `${r.channel}: ${r.reason}`).join('; ')
          toast.warning(`Каналы не настроены. ${reasons || json.note || ''}`)
        }
      } else {
        const res = await fetch(`/api/social-posts/${id}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            action === 'schedule'
              ? { action, scheduledAt: scheduleAt ? new Date(scheduleAt).toISOString() : undefined }
              : { action, comment },
          ),
        })
        const json = (await res.json()) as { error?: string }
        if (!res.ok) throw new Error(json.error || 'Не удалось изменить статус')
        toast.success(action === 'approve' ? 'Карточка согласована' : action === 'reject' ? 'Карточка отклонена' : 'Публикация запланирована')
      }
      setScheduleFor(null)
      setScheduleAt('')
      retry()
      onDone()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Сбой действия')
    } finally {
      setBusy(null)
    }
  }

  if (loading) return <LoadingState rows={4} />
  if (error) return <ErrorState message={error} onRetry={retry} />

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Конвейер публикаций: карточка автора → согласование здесь → выход в соцсети (сразу или по расписанию планировщиком).
      </p>

      {pending.length === 0 ? (
        <EmptyState title="Очередь пуста" description="Новых карточек на согласовании нет." />
      ) : (
        pending.map((p) => {
          const badge = POST_STATUS_BADGE[p.status]
          let channels: string[] = []
          try {
            channels = JSON.parse(p.channels) as string[]
          } catch {}
          return (
            <Card key={p.id}>
              <CardHeader className="pb-2">
                <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge?.className}`}>{badge?.text ?? p.status}</span>
                  <span className="text-muted-foreground">{p.author?.name ?? p.authorId}</span>
                  <span className="text-xs text-muted-foreground">· {formatDateTime(p.createdAt)} · {channels.join(', ')}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="whitespace-pre-wrap break-words text-sm">{p.caption}</p>
                {p.mediaUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.mediaUrl} alt="Карточка публикации" className="max-h-44 rounded-lg border" />
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy === p.id} onClick={() => act(p.id, 'approve')}>
                    <BadgeCheck className="mr-1 h-4 w-4" /> Согласовать
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === p.id}
                    onClick={() => {
                      const comment = window.prompt('Комментарий автору (необязательно):') ?? undefined
                      void act(p.id, 'reject', comment || undefined)
                    }}
                  >
                    <ShieldAlert className="mr-1 h-4 w-4" /> Отклонить
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy === p.id} onClick={() => setScheduleFor(scheduleFor === p.id ? null : p.id)}>
                    Запланировать
                  </Button>
                  <Button size="sm" disabled={busy === p.id} onClick={() => act(p.id, 'approve').then(() => act(p.id, 'publish'))}>
                    <ScrollText className="mr-1 h-4 w-4" /> Согласовать и опубликовать
                  </Button>
                </div>
                {scheduleFor === p.id && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} className="w-60" />
                    <Button size="sm" disabled={busy === p.id || !scheduleAt} onClick={() => act(p.id, 'schedule')}>
                      Отложить на выбранное время
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })
      )}

      {posts.some((p) => p.status !== 'ON_REVIEW') && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">История карточек</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Автор</TableHead>
                  <TableHead>Статус</TableHead>
                  <TableHead>Каналы</TableHead>
                  <TableHead>Обновлено</TableHead>
                  <TableHead>Действие</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {posts.filter((p) => p.status !== 'ON_REVIEW').map((p) => {
                  const badge = POST_STATUS_BADGE[p.status]
                  let channels: string[] = []
                  try {
                    channels = JSON.parse(p.channels) as string[]
                  } catch {}
                  const urls = p.externalUrls ? (JSON.parse(p.externalUrls) as Record<string, string>) : {}
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="text-xs">{p.author?.name ?? p.authorId}</TableCell>
                      <TableCell>
                        <span className={`rounded-full px-2 py-0.5 text-xs ${badge?.className}`}>{badge?.text ?? p.status}</span>
                      </TableCell>
                      <TableCell className="text-xs">
                        {channels.join(', ')}
                        {Object.values(urls).length > 0 && (
                          <>
                            <br />
                            {Object.entries(urls).map(([ch, url]) => (
                              <a key={ch} href={url} target="_blank" rel="noreferrer" className="text-xs text-primary underline">{ch}</a>
                            ))}
                          </>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatDateTime(p.createdAt)}</TableCell>
                      <TableCell>
                        {p.status === 'APPROVED' && (
                          <Button size="sm" variant="outline" disabled={busy === p.id} onClick={() => act(p.id, 'publish')}>
                            Опубликовать
                          </Button>
                        )}
                        {p.status === 'SCHEDULED' && (
                          <span className="text-xs text-muted-foreground">
                            {p.scheduledAt ? `выход: ${formatDateTime(p.scheduledAt)}` : 'ожидает времени'}
                          </span>
                        )}
                        {p.status === 'REJECTED' && p.reviewComment && (
                          <span className="text-xs text-red-700">{p.reviewComment}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ---------- Платёжные способы платформы (платёжная волна) ----------

interface PlatformPaymentSettings {
  settings: {
    platformPaymentsEnabled: boolean
    directBankEnabled: boolean
    directCashEnabled: boolean
    updatedAt: string
  }
  paymentsMode: 'live' | 'sandbox' | 'disabled'
  audit: {
    id: string
    key: string
    oldValue: string | null
    newValue: string | null
    createdAt: string
    actor?: { name: string; email: string } | null
  }[]
}

const SETTING_LABELS: Record<string, string> = {
  platformPaymentsEnabled: 'Оплата через платформу (YooKassa)',
  directBankEnabled: 'Прямые банковские переводы кондитеру',
  directCashEnabled: 'Наличные при передаче',
}

const MODE_LABELS: Record<string, string> = {
  live: 'Боевой контур YooKassa подключён',
  sandbox: 'SANDBOX (dev): имитация подтверждения',
  disabled: 'Оплата через платформу не настроена (нет ключей)',
}

function SettingsTab({
  data,
  loading,
  error,
  onRetry,
  reload,
}: {
  data: PlatformPaymentSettings | null
  loading: boolean
  error: string | null
  onRetry: () => void
  reload: () => void
}) {
  const [pending, setPending] = useState<string | null>(null)
  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null

  const toggle = async (key: string, value: boolean) => {
    setPending(key)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(json.error || 'Не удалось сохранить настройку')
      toast.success(`${SETTING_LABELS[key]}: ${value ? 'включено' : 'отключено'}`)
      reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Ошибка')
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Способы оплаты</CardTitle>
          <CardDescription>{MODE_LABELS[data.paymentsMode]}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(['platformPaymentsEnabled', 'directBankEnabled', 'directCashEnabled'] as const).map((key) => (
            <div key={key} className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium text-foreground">{SETTING_LABELS[key]}</p>
                <p className="text-xs text-muted-foreground">
                  Отключение влияет только на новые заказы; созданные заказы сохраняют способ.
                </p>
              </div>
              <Switch
                checked={data.settings[key]}
                disabled={pending === key}
                onCheckedChange={(v) => void toggle(key, v)}
                aria-label={SETTING_LABELS[key]}
              />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Кондитеры управляют своими настройками только в рамках разрешённых
            здесь способов. Отключённый админом способ кондитер включить не может.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">История изменений</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.audit.length === 0 ? (
            <EmptyState title="Изменений пока нет" description="Включите или отключите способ оплаты — событие появится здесь." />
          ) : (
            <div className="max-h-72 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Когда</TableHead>
                    <TableHead>Настройка</TableHead>
                    <TableHead>Было</TableHead>
                    <TableHead>Стало</TableHead>
                    <TableHead>Кто</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.audit.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-muted-foreground">{formatDateTime(a.createdAt)}</TableCell>
                      <TableCell>{SETTING_LABELS[a.key] ?? a.key}</TableCell>
                      <TableCell>{a.oldValue === 'true' ? 'вкл' : a.oldValue === 'false' ? 'выкл' : '—'}</TableCell>
                      <TableCell className="font-semibold">{a.newValue === 'true' ? 'вкл' : a.newValue === 'false' ? 'выкл' : '—'}</TableCell>
                      <TableCell className="text-muted-foreground">{a.actor?.name ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function DisputesTab({
  disputes,
  loading,
  error,
  onRetry,
  onOpenOrder,
}: {
  disputes: AdminDispute[] | null
  loading: boolean
  error: string | null
  onRetry: () => void
  onOpenOrder: (id: string) => void
}) {
  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!disputes || disputes.length === 0)
    return <EmptyState title="Споров нет" description="Все сделки прошли без разногласий." />

  return (
    <div className="space-y-2">
      {disputes.map((d) => (
        <Card key={d.id}>
          <CardContent className="p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">{d.subject}</span>
              <Badge variant={d.status === 'OPEN' ? 'destructive' : 'secondary'}>
                {DISPUTE_LABELS[d.status] ?? d.status}
              </Badge>
              <span className="ml-auto text-sm font-semibold">{formatMoney(d.amountAtRiskKopecks)}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{d.description}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Заказ № {d.order.number}</span>
              <span>Покупатель: {d.order.buyer.name}</span>
              <span>Кондитер: {d.order.confectioner.name}</span>
              <span>Открыл: {d.openedBy.name}</span>
              <span>{formatDateTime(d.createdAt)}</span>
              <Button size="sm" variant="outline" className="ml-auto" onClick={() => onOpenOrder(d.order.id)}>
                Открыть заказ
              </Button>
            </div>
            {d.resolution && <p className="mt-2 rounded bg-muted p-2 text-xs">Решение: {d.resolution}</p>}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ---------- Финансы (ledger) ----------

function LedgerTab({
  data,
  loading,
  error,
  onRetry,
}: {
  data: LedgerSummary | null
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null

  const summaryRows = Object.entries(data.summary)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Обороты по счетам (двойная запись)</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {summaryRows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Проводок пока нет</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Счёт</TableHead>
                  <TableHead className="text-right">Дебет</TableHead>
                  <TableHead className="text-right">Кредит</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Проводок</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summaryRows.map(([code, row]) => (
                  <TableRow key={code}>
                    <TableCell className="font-medium">{ACCOUNT_LABELS[code] ?? code}</TableCell>
                    <TableCell className="text-right">{formatMoney(row.debitKopecks)}</TableCell>
                    <TableCell className="text-right">{formatMoney(row.creditKopecks)}</TableCell>
                    <TableCell className="hidden text-right sm:table-cell">{row.entries}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Последние транзакции</CardTitle>
        </CardHeader>
        <CardContent>
          {data.transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Транзакций пока нет</p>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {data.transactions.map((t) => (
                <div key={t.id} className="rounded-lg border px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{t.businessType}</span>
                    <Badge variant={t.status === 'COMPLETED' ? 'secondary' : 'outline'}>{t.status}</Badge>
                    <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(t.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.entries
                      .map((e) => `${ACCOUNT_LABELS[e.accountCode] ?? e.accountCode}: ${e.direction === 'debit' ? '+' : '−'}${formatMoney(e.amountKopecks)}`)
                      .join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
