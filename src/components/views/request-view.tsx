'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { ChatPanel } from '@/components/chat-panel'
import { api, ApiClientError, formatDate, formatMoney, formatRating, statusLabels } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { CakeRequest, RequestOffer } from '@/types'

const REQUEST_STATUS: Record<string, { label: string; badge: string }> = {
  SENT: { label: 'Ждёт предложений', badge: 'border-transparent bg-warning/10 text-foreground' },
  OFFER_ACCEPTED: { label: 'Предложение выбрано', badge: 'border-transparent bg-success/10 text-success' },
  CLOSED: { label: 'Закрыта', badge: 'border-transparent bg-muted text-muted-foreground' },
}

function parseDecorations(json?: string | null): string[] {
  if (!json) return []
  try {
    const parsed: unknown = JSON.parse(json)
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string')
    return []
  } catch {
    return []
  }
}

export function RequestView({ requestId }: { requestId: string }) {
  const navigate = useApp((s) => s.navigate)
  const [request, setRequest] = useState<CakeRequest | null>(null)
  const [acceptedOffer, setAcceptedOffer] = useState<RequestOffer | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const loading = request === null && !loadFailed
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    deliveryType: 'DELIVERY' as 'DELIVERY' | 'PICKUP',
    address: '',
    deliveryDate: '',
    contactName: '',
    contactPhone: '',
  })
  const idempotencyKeyRef = useRef<string | null>(null)

  const getIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-fallback`
    }
    return idempotencyKeyRef.current
  }

  const load = useCallback(async () => {
    try {
      const data = await api<{ request: CakeRequest }>(`/api/requests/${requestId}`)
      setRequest(data.request)
      const acc = (data.request.offers ?? []).find((o) => o.status === 'ACCEPTED')
      setAcceptedOffer(acc ?? null)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось загрузить заявку')
      setLoadFailed(true)
    }
  }, [requestId])

  useEffect(() => {
    load()
  }, [load])

  const closeRequest = async () => {
    setBusy(true)
    try {
      await api(`/api/requests/${requestId}`, { method: 'PATCH', body: { action: 'close' } })
      toast.success('Заявка закрыта')
      await load()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось закрыть заявку')
    } finally {
      setBusy(false)
    }
  }

  const handleOfferAction = async (offerId: string, action: 'accept' | 'decline') => {
    setBusy(true)
    try {
      const data = await api<{ offer?: RequestOffer }>(`/api/requests/${requestId}/offers`, {
        method: 'PATCH',
        body: { offerId, action },
      })
      if (action === 'accept') {
        toast.success('Предложение принято')
        if (data.offer) setAcceptedOffer(data.offer)
        await load()
      } else {
        toast.success('Предложение отклонено')
        await load()
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось выполнить действие')
    } finally {
      setBusy(false)
    }
  }

  const createOrder = async () => {
    if (!acceptedOffer) return
    setBusy(true)
    try {
      const data = await api<{ order: { id: string } }>('/api/orders', {
        method: 'POST',
        body: {
          offerId: acceptedOffer.id,
          deliveryType: form.deliveryType,
          address: form.address,
          deliveryDate: form.deliveryDate,
          contactName: form.contactName,
          contactPhone: form.contactPhone,
          idempotencyKey: getIdempotencyKey(),
        },
      })
      toast.success('Заказ создан!')
      navigate({ name: 'order', orderId: data.order.id })
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось создать заказ')
      // при ошибке генерируем новый ключ для следующей попытки с изменёнными данными
      idempotencyKeyRef.current = null
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!request) {
    return <div className="mx-auto max-w-3xl px-4 py-12 text-center text-muted-foreground">Заявка не найдена</div>
  }

  const meta = REQUEST_STATUS[request.status] ?? { label: request.status, badge: 'border-transparent bg-muted text-foreground' }
  const decorations = parseDecorations(request.decorationsJson)
  const offers = (request.offers ?? []).filter((o) => o.status === 'SENT' && o.priceKopecks > 0)
  const showCheckout = request.status === 'OFFER_ACCEPTED' && acceptedOffer

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-bold text-foreground">{request.title}</h1>
        <Badge className={meta.badge}>{meta.label}</Badge>
      </div>

      {/* Детали заявки */}
      <Card>
        <CardHeader>
          <CardTitle className="text-foreground">Детали заявки</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm text-foreground sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Тип изделия: </span>
            {request.productType}
          </p>
          {request.occasion && (
            <p>
              <span className="text-muted-foreground">Повод: </span>
              {request.occasion}
            </p>
          )}
          {request.eventDate && (
            <p>
              <span className="text-muted-foreground">Дата события: </span>
              {formatDate(request.eventDate)}
            </p>
          )}
          {request.guests != null && (
            <p>
              <span className="text-muted-foreground">Гостей: </span>
              {request.guests}
            </p>
          )}
          {request.quantity != null && (
            <p>
              <span className="text-muted-foreground">Количество: </span>
              {request.quantity} шт
            </p>
          )}
          {request.tiers != null && (
            <p>
              <span className="text-muted-foreground">Ярусов: </span>
              {request.tiers}
            </p>
          )}
          {request.shape && (
            <p>
              <span className="text-muted-foreground">Форма: </span>
              {request.shape}
            </p>
          )}
          {request.baseFlavor && (
            <p>
              <span className="text-muted-foreground">Бисквит: </span>
              {request.baseFlavor}
            </p>
          )}
          {request.filling && (
            <p>
              <span className="text-muted-foreground">Начинка: </span>
              {request.filling}
            </p>
          )}
          {request.coating && (
            <p>
              <span className="text-muted-foreground">Покрытие: </span>
              {request.coating}
            </p>
          )}
          {request.palette && (
            <p>
              <span className="text-muted-foreground">Палитра: </span>
              {request.palette}
            </p>
          )}
          {request.inscription && (
            <p>
              <span className="text-muted-foreground">Надпись: </span>
              {request.inscription}
            </p>
          )}
          {request.allergies && (
            <p className="sm:col-span-2">
              <span className="text-muted-foreground">Аллергии: </span>
              {request.allergies}
            </p>
          )}
          {(request.budgetMinKopecks != null || request.budgetMaxKopecks != null) && (
            <p>
              <span className="text-muted-foreground">Бюджет: </span>
              {request.budgetMinKopecks != null && request.budgetMaxKopecks != null
                ? `${formatMoney(request.budgetMinKopecks)} – ${formatMoney(request.budgetMaxKopecks)}`
                : request.budgetMinKopecks != null
                  ? `от ${formatMoney(request.budgetMinKopecks)}`
                  : `до ${formatMoney(request.budgetMaxKopecks ?? 0)}`}
            </p>
          )}
          {request.estimateKopecks != null && (
            <p className="sm:col-span-2">
              <span className="text-muted-foreground">Оценка конструктора: </span>
              <span className="font-semibold text-primary">~{formatMoney(request.estimateKopecks)}</span>
              <span className="ml-1 text-xs text-muted-foreground">
                — ориентир по каталогу платформы, финальную цену назначает кондитер
              </span>
            </p>
          )}
          <p>
            <span className="text-muted-foreground">Город: </span>
            {request.city}
          </p>
          {request.address && (
            <p>
              <span className="text-muted-foreground">Адрес: </span>
              {request.address}
            </p>
          )}
          <p>
            <span className="text-muted-foreground">Получение: </span>
            {request.deliveryType === 'DELIVERY' ? 'Доставка' : 'Самовывоз'}
          </p>
          {request.comment && (
            <p className="sm:col-span-2">
              <span className="text-muted-foreground">Комментарий: </span>
              {request.comment}
            </p>
          )}
          {decorations.length > 0 && (
            <div className="sm:col-span-2">
              <p className="mb-1 text-muted-foreground">Украшения:</p>
              <ul className="list-inside list-disc text-foreground">
                {decorations.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Закрыть заявку */}
      {request.status === 'SENT' && (
        <Button disabled={busy} variant="outline" onClick={closeRequest} className="border-border text-foreground hover:bg-muted">
          Закрыть заявку
        </Button>
      )}

      {/* Предложения кондитеров */}
      <Card>
        <CardHeader>
          <CardTitle className="text-foreground">Предложения кондитеров</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {offers.length === 0 ? (
            <p className="py-4 text-center text-sm italic text-muted-foreground">
              {acceptedOffer ? 'Предложение уже выбрано' : 'Пока предложений нет — кондитеры уже видят вашу заявку'}
            </p>
          ) : (
            offers.map((offer) => (
              <div key={offer.id} className="rounded-xl border border-border p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">{offer.confectioner?.profile?.displayName ?? 'Кондитер'}</span>
                  {offer.confectioner?.profile?.verified && (
                    <Badge className="border-transparent bg-success/10 text-success">Проверенный</Badge>
                  )}
                  <span className="text-sm text-muted-foreground">★ {formatRating(offer.confectioner?.profile?.ratingAvg ?? 0)}</span>
                </div>
                <p className="text-lg font-bold text-primary">{formatMoney(offer.priceKopecks)}</p>
                {offer.message && <p className="mt-1.5 text-sm text-foreground">{offer.message}</p>}
                {offer.terms && <p className="mt-1 text-xs text-muted-foreground">Условия: {offer.terms}</p>}
                <div className="mt-3 flex gap-2">
                  <Button disabled={busy} onClick={() => handleOfferAction(offer.id, 'accept')} className="bg-primary hover:bg-primary-hover">
                    Принять
                  </Button>
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={() => handleOfferAction(offer.id, 'decline')}
                    className="border-border text-foreground hover:bg-muted"
                  >
                    Отклонить
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Оформление заказа после принятия предложения */}
      {showCheckout && (
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Оформление заказа по выбранному предложению</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Цена предложения: <span className="font-semibold text-foreground">{formatMoney(acceptedOffer.priceKopecks)}</span>. Доставка и
              сервисный сбор добавятся при создании заказа.
            </p>
            <Separator />
            <div className="space-y-2">
              <Label>Способ получения</Label>
              <RadioGroup
                value={form.deliveryType}
                onValueChange={(v) => setForm({ ...form, deliveryType: v as 'DELIVERY' | 'PICKUP' })}
                className="flex gap-4"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="DELIVERY" id="checkout-delivery" />
                  <Label htmlFor="checkout-delivery" className="font-normal">Доставка</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="PICKUP" id="checkout-pickup" />
                  <Label htmlFor="checkout-pickup" className="font-normal">Самовывоз</Label>
                </div>
              </RadioGroup>
            </div>
            {form.deliveryType === 'DELIVERY' && (
              <div className="space-y-2">
                <Label htmlFor="checkout-address">Адрес доставки</Label>
                <Input
                  id="checkout-address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Улица, дом, квартира"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="checkout-date">Дата получения</Label>
              <Input
                id="checkout-date"
                type="date"
                value={form.deliveryDate}
                onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="checkout-name">Контактное лицо</Label>
                <Input
                  id="checkout-name"
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  placeholder="Иван Иванов"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="checkout-phone">Телефон</Label>
                <Input
                  id="checkout-phone"
                  value={form.contactPhone}
                  onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  placeholder="+7 …"
                />
              </div>
            </div>
            <Button
              disabled={
                busy ||
                !form.deliveryDate ||
                !form.contactName.trim() ||
                !form.contactPhone.trim() ||
                (form.deliveryType === 'DELIVERY' && !form.address.trim())
              }
              onClick={createOrder}
              className="w-full bg-primary hover:bg-primary-hover"
            >
              {busy ? 'Создаём заказ…' : 'Создать и перейти к оплате'}
            </Button>
          </CardContent>
        </Card>
      )}

      <ChatPanel requestId={requestId} />
    </div>
  )
}
