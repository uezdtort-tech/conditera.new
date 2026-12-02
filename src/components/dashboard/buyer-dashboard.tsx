'use client'

// ============ КАБИНЕТ ПОКУПАТЕЛЯ (dashboard-buyer) ============
// Сводный кабинет роли BUYER: обзор, заказы, заявки, избранное, уведомления.
// Данные — из реальных API (без моков): /api/orders, /api/requests,
// /api/favorites, /api/notifications.

import { useMemo, useState } from 'react'
import { Bell, Cake, Heart, Package, ShoppingBag } from 'lucide-react'
import { formatDate, formatMoney, statusLabels } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { CakeRequest, Notification, Order, Product } from '@/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
  { id: 'orders', label: 'Заказы' },
  { id: 'requests', label: 'Заявки' },
  { id: 'favorites', label: 'Избранное' },
  { id: 'notifications', label: 'Уведомления' },
]

const ACTIVE_STATUSES = new Set(['PAID', 'ACCEPTED', 'IN_PRODUCTION', 'QUALITY_CHECK', 'READY', 'HANDOVER_PENDING', 'HANDED_OVER', 'DISPUTED'])

export function BuyerDashboard() {
  const { user, navigate } = useApp()
  const [tab, setTab] = useState('overview')

  const orders = useTabData<{ orders: Order[] }>('orders', tab, '/api/orders?role=buyer')
  const requests = useTabData<{ requests: CakeRequest[] }>('requests', tab, '/api/requests?role=buyer')
  const favorites = useTabData<{ favorites: { id: string; product: Product }[] }>('favorites', tab, '/api/favorites')
  const notifications = useTabData<{ notifications: Notification[]; unread: number }>('notifications', tab, '/api/notifications')

  // Обзор считается из уже загруженных разделов, без отдельного эндпоинта
  const overview = useMemo(() => {
    const o = orders.data?.orders ?? []
    const spent = o
      .filter((x) => x.status !== 'CANCELLED' && x.status !== 'AWAITING_PAYMENT')
      .reduce((sum, x) => sum + x.totalKopecks, 0)
    return {
      total: o.length,
      active: o.filter((x) => ACTIVE_STATUSES.has(x.status)).length,
      spent,
      requestsCount: requests.data?.requests.length ?? null,
      favoritesCount: favorites.data?.favorites.length ?? null,
    }
  }, [orders.data, requests.data, favorites.data])

  if (!user) return null

  return (
    <DashboardShell
      role={user.role}
      title={`Кабинет, ${user.name.split(' ')[0]}`}
      icon={ShoppingBag}
      tabs={TABS}
      activeTab={tab}
      onTabChange={setTab}
    >
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {orders.data ? (
              <>
                <KpiCard label="Заказы" value={String(overview.total)} hint={`${overview.active} активных`} icon={Package} />
                <KpiCard label="Потрачено" value={formatMoney(overview.spent)} hint="по завершённым и активным" icon={ShoppingBag} />
              </>
            ) : (
              <KpiSkeleton count={2} />
            )}
            <KpiCard
              label="Заявки"
              value={requests.data ? String(requests.data.requests.length) : '—'}
              hint="индивидуальные торты"
              icon={Cake}
            />
            <KpiCard
              label="Избранное"
              value={favorites.data ? String(favorites.data.favorites.length) : '—'}
              hint="изделия и кондитеры"
              icon={Heart}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Активные заказы</CardTitle>
            </CardHeader>
            <CardContent>
              {orders.loading ? (
                <LoadingState rows={2} />
              ) : orders.error ? (
                <ErrorState message={orders.error} onRetry={orders.retry} />
              ) : (orders.data?.orders ?? []).filter((o) => ACTIVE_STATUSES.has(o.status)).length === 0 ? (
                <EmptyState
                  title="Активных заказов нет"
                  description="Выберите десерт в каталоге или опишите свой торт в конструкторе."
                  action={<Button onClick={() => navigate({ name: 'catalog' })}>В каталог</Button>}
                />
              ) : (
                <div className="space-y-2">
                  {orders.data!.orders
                    .filter((o) => ACTIVE_STATUSES.has(o.status))
                    .slice(0, 4)
                    .map((o) => (
                      <OrderRow key={o.id} order={o} onOpen={() => navigate({ name: 'order', orderId: o.id })} />
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'orders' && (
        <OrdersSection
          orders={orders.data?.orders ?? null}
          loading={orders.loading}
          error={orders.error}
          onRetry={orders.retry}
          onOpen={(id) => navigate({ name: 'order', orderId: id })}
        />
      )}

      {tab === 'requests' && (
        <RequestsSection
          requests={requests.data?.requests ?? null}
          loading={requests.loading}
          error={requests.error}
          onRetry={requests.retry}
          onOpen={(id) => navigate({ name: 'request', requestId: id })}
          onCreate={() => navigate({ name: 'builder' })}
        />
      )}

      {tab === 'favorites' && (
        <FavoritesSection
          favorites={favorites.data?.favorites ?? null}
          loading={favorites.loading}
          error={favorites.error}
          onRetry={favorites.retry}
          onOpen={(id) => navigate({ name: 'product', productId: id })}
        />
      )}

      {tab === 'notifications' && (
        <NotificationsSection
          notifications={notifications.data?.notifications ?? null}
          loading={notifications.loading}
          error={notifications.error}
          onRetry={notifications.retry}
        />
      )}
    </DashboardShell>
  )
}

// ---------- строки-помощники ----------

function statusBadge(status: string) {
  const variant =
    status === 'COMPLETED'
      ? 'default'
      : status === 'CANCELLED'
        ? 'destructive'
        : status === 'DISPUTED'
          ? 'destructive'
          : 'secondary'
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      {statusLabels[status] ?? status}
    </Badge>
  )
}

function OrderRow({ order, onOpen }: { order: Order; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40"
    >
      <span className="text-sm font-semibold">№ {order.number}</span>
      {statusBadge(order.status)}
      <span className="ml-auto text-sm font-semibold">{formatMoney(order.totalKopecks)}</span>
      <span className="text-xs text-muted-foreground">{formatDate(order.createdAt)}</span>
    </button>
  )
}

function OrdersSection({
  orders,
  loading,
  error,
  onRetry,
  onOpen,
}: {
  orders: Order[] | null
  loading: boolean
  error: string | null
  onRetry: () => void
  onOpen: (id: string) => void
}) {
  const { navigate } = useApp()
  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!orders || orders.length === 0)
    return (
      <EmptyState
        title="Заказов пока нет"
        description="Соберите свой торт в конструкторе или выберите готовое изделие."
        action={<Button onClick={() => navigate({ name: 'builder' })}>Конструктор торта</Button>}
      />
    )
  return (
    <div className="space-y-2">
      {orders.map((o) => (
        <OrderRow key={o.id} order={o} onOpen={() => onOpen(o.id)} />
      ))}
    </div>
  )
}

function RequestsSection({
  requests,
  loading,
  error,
  onRetry,
  onOpen,
  onCreate,
}: {
  requests: CakeRequest[] | null
  loading: boolean
  error: string | null
  onRetry: () => void
  onOpen: (id: string) => void
  onCreate: () => void
}) {
  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!requests || requests.length === 0)
    return (
      <EmptyState
        title="Заявок пока нет"
        description="Опишите торт своей мечты — кондитеры пришлют предложения с ценами."
        action={<Button onClick={onCreate}>Создать заявку</Button>}
      />
    )
  return (
    <div className="space-y-2">
      {requests.map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => onOpen(r.id)}
          className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40"
        >
          <span className="text-sm font-semibold">{r.title}</span>
          <Badge variant={r.status === 'SENT' ? 'secondary' : r.status === 'OFFER_ACCEPTED' ? 'default' : 'outline'}>
            {r.status === 'DRAFT' ? 'Черновик' : r.status === 'SENT' ? 'Отправлена' : r.status === 'OFFER_ACCEPTED' ? 'Есть предложение' : 'Закрыта'}
          </Badge>
          {r.budgetMaxKopecks != null && <span className="ml-auto text-sm">до {formatMoney(r.budgetMaxKopecks)}</span>}
          <span className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>
        </button>
      ))}
    </div>
  )
}

function FavoritesSection({
  favorites,
  loading,
  error,
  onRetry,
  onOpen,
}: {
  favorites: { id: string; product: Product }[] | null
  loading: boolean
  error: string | null
  onRetry: () => void
  onOpen: (id: string) => void
}) {
  const { navigate } = useApp()
  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!favorites || favorites.length === 0)
    return (
      <EmptyState
        title="В избранном пусто"
        description="Нажмите на сердечко у изделия в каталоге, чтобы сохранить его здесь."
        action={<Button onClick={() => navigate({ name: 'catalog' })}>В каталог</Button>}
      />
    )
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {favorites.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onOpen(f.product.id)}
          className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40"
        >
          {f.product.imageUrl ? (
            <img src={f.product.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted">🎂</span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{f.product.title}</span>
            <span className="block text-xs text-muted-foreground">{formatMoney(f.product.priceKopecks)}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

function NotificationsSection({
  notifications,
  loading,
  error,
  onRetry,
}: {
  notifications: Notification[] | null
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  const [read, setRead] = useState(false)

  const markAll = async () => {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    })
    setRead(true)
    onRetry()
  }

  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (!notifications || notifications.length === 0)
    return <EmptyState title="Уведомлений нет" description="Здесь появятся события по заказам и заявкам." />

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={markAll} disabled={read}>
          <Bell className="mr-1.5 h-4 w-4" /> Отметить все прочитанными
        </Button>
      </div>
      <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
        {notifications.map((n) => (
          <div
            key={n.id}
            className={`rounded-lg border bg-card px-3 py-2.5 ${n.read ? 'opacity-70' : 'border-primary/40'}`}
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">{n.title}</span>
              {!n.read && <span className="h-2 w-2 rounded-full bg-primary" aria-label="Непрочитано" />}
              <span className="ml-auto text-xs text-muted-foreground">{formatDate(n.createdAt)}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{n.text}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
