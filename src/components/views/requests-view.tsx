'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { api, formatDate, formatMoney } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { CakeRequest } from '@/types'

const REQUEST_STATUS: Record<string, { label: string; badge: string }> = {
  SENT: { label: 'Ждёт предложений', badge: 'border-transparent bg-warning/10 text-foreground' },
  OFFER_ACCEPTED: { label: 'Предложение выбрано', badge: 'border-transparent bg-success/10 text-success' },
  CLOSED: { label: 'Закрыта', badge: 'border-transparent bg-muted text-muted-foreground' },
}

export function RequestsView() {
  const { navigate, user, userLoaded } = useApp()
  const [requests, setRequests] = useState<CakeRequest[] | null>(null)
  const loading = user != null && requests === null

  useEffect(() => {
    if (!user) return
    let cancelled = false
    api<{ requests: CakeRequest[] }>('/api/requests?role=buyer')
      .then((data) => {
        if (!cancelled) setRequests(data.requests)
      })
      .catch(() => {
        if (!cancelled) {
          toast.error('Не удалось загрузить заявки')
          setRequests([])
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
        <h1 className="font-display mb-3 text-2xl font-bold text-foreground">Мои заявки</h1>
        <p className="mb-6 text-muted-foreground">Войдите, чтобы отправлять заявки на индивидуальные торты и получать предложения кондитеров.</p>
        <Button onClick={() => navigate({ name: 'auth', mode: 'login' })} className="bg-primary hover:bg-primary-hover">
          Войти
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-foreground">Мои заявки</h1>

      {loading ? (
        <>
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </>
      ) : (requests ?? []).length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
            <p className="text-muted-foreground">Заявок нет</p>
            <Button onClick={() => navigate({ name: 'builder' })} className="bg-primary hover:bg-primary-hover">
              Собрать свой торт
            </Button>
          </CardContent>
        </Card>
      ) : (
        (requests ?? []).map((request) => {
          const meta = REQUEST_STATUS[request.status] ?? { label: request.status, badge: 'border-transparent bg-muted text-foreground' }
          const offerCount = (request.offers ?? []).filter((o) => o.status === 'SENT').length
          return (
            <Card key={request.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-foreground">{request.title}</h2>
                  <Badge className={meta.badge}>{meta.label}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                  <span>{request.productType}</span>
                  {request.eventDate && <span>Событие: {formatDate(request.eventDate)}</span>}
                  {request.guests != null && <span>Гостей: {request.guests}</span>}
                  {(request.budgetMinKopecks != null || request.budgetMaxKopecks != null) && (
                    <span>
                      Бюджет: {formatMoney(request.budgetMinKopecks ?? 0)} – {formatMoney(request.budgetMaxKopecks ?? 0)}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted-foreground">
                    Предложений: <span className="font-semibold text-foreground">{offerCount}</span>
                  </span>
                  <Button
                    onClick={() => navigate({ name: 'request', requestId: request.id })}
                    variant="outline"
                    className="border-border text-foreground hover:bg-muted"
                  >
                    Открыть
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
