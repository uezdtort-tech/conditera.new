'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { api, ApiClientError, formatDate, formatMoney, statusLabels } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { Order } from '@/types'

const ACTIVE_STATUSES = ['AWAITING_PAYMENT', 'PAID', 'ACCEPTED', 'IN_PRODUCTION', 'QUALITY_CHECK', 'READY', 'HANDOVER_PENDING', 'HANDED_OVER', 'DISPUTED']

function statusBadgeClass(status: string): string {
  if (status === 'COMPLETED') return 'bg-success/10 text-success border-transparent'
  if (status === 'CANCELLED' || status === 'DISPUTED') return 'bg-destructive/10 text-destructive border-transparent'
  if (ACTIVE_STATUSES.includes(status)) return 'bg-warning/10 text-foreground border-transparent'
  return 'bg-muted text-foreground border-transparent'
}

export function OrdersView() {
  const { navigate, user, userLoaded } = useApp()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const loading = user != null && orders === null

  useEffect(() => {
    if (!user) return
    let cancelled = false
    api<{ orders: Order[] }>('/api/orders?role=buyer')
      .then((data) => {
        if (!cancelled) setOrders(data.orders)
      })
      .catch(() => {
        if (!cancelled) {
          toast.error('Не удалось загрузить заказы')
          setOrders([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [user])

  if (!userLoaded) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="font-display mb-3 text-2xl font-bold text-foreground">Ваши заказы</h1>
        <p className="mb-6 text-muted-foreground">Войдите в аккаунт, чтобы видеть свои заказы и следить за их выполнением.</p>
        <Button onClick={() => navigate({ name: 'auth', mode: 'login' })} className="bg-primary hover:bg-primary-hover">
          Войти
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-foreground">Мои заказы</h1>

      {loading ? (
        <>
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </>
      ) : (orders ?? []).length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
            <p className="text-muted-foreground">Заказов пока нет</p>
            <Button onClick={() => navigate({ name: 'catalog' })} className="bg-primary hover:bg-primary-hover">
              В каталог
            </Button>
          </CardContent>
        </Card>
      ) : (
        (orders ?? []).map((order) => (
          <Card key={order.id}>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-foreground">Заказ {order.number}</h2>
                <Badge className={statusBadgeClass(order.status)}>{statusLabels[order.status] ?? order.status}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-foreground">
                {order.items.map((i) => i.titleSnapshot).join(', ') || '—'}
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                <span>
                  Итого: <span className="font-semibold text-foreground">{formatMoney(order.totalKopecks)}</span>
                </span>
                <span>от {formatDate(order.createdAt)}</span>
                {order.confectioner?.profile?.displayName && <span>Кондитер: {order.confectioner.profile.displayName}</span>}
              </div>
              <Button
                onClick={() => navigate({ name: 'order', orderId: order.id })}
                variant="outline"
                className="border-border text-foreground hover:bg-muted"
              >
                Открыть
              </Button>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
