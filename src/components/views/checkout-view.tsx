'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { api, ApiClientError, formatMoney } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { savePendingCheckout, clearPendingCheckout, loadLastPendingCheckout, fetchCheckoutState } from '@/lib/pm/checkout-key'
import type { CartItem, Order } from '@/types'

const DELIVERY_SLOTS = ['09:00–12:00', '12:00–15:00', '15:00–18:00', '18:00–21:00']

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'idem-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function tomorrowISO(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function CheckoutView() {
  const { navigate, user, refreshCart } = useApp()
  const idempotencyKey = useRef<string>('')
  if (!idempotencyKey.current) idempotencyKey.current = uuid()

  // надёжность чекаута: ключ операции сохраняется ДО подтверждённого результата —
  // после перезагрузки вкладки заказ можно восстановить, а не покупать заново
  useEffect(() => {
    const key = idempotencyKey.current
    savePendingCheckout(key)
    // незавершённый прошлый чекаут: предложить восстановление существующего заказа
    const pending = loadLastPendingCheckout()
    if (pending && pending.key !== key) {
      fetchCheckoutState({ key: pending.key }).then((state) => {
        if (state?.recovered && state.order) {
          setRecoveredOrder({
            number: state.order.number,
            orderId: state.order.id,
            confirmationUrl: state.payment?.confirmationUrl ?? null,
            pendingKey: pending.key,
          })
        }
      }).catch(() => undefined)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [items, setItems] = useState<CartItem[] | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  // восстановление незавершённого чекаута после перезагрузки
  const [recoveredOrder, setRecoveredOrder] = useState<{
    number: string
    orderId: string
    confirmationUrl: string | null
    pendingKey: string
  } | null>(null)
  const [methods, setMethods] = useState<{
    available: Record<string, boolean>
    defaultMethod: string | null
    reasons: Record<string, string>
    labels: Record<string, string>
  } | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<string | null>(null)
  const [form, setForm] = useState({
    deliveryType: 'DELIVERY' as 'DELIVERY' | 'PICKUP',
    address: '',
    deliveryDate: '',
    deliverySlot: '',
    contactName: '',
    contactPhone: '',
    comment: '',
  })

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  // Загрузка выведена из состояния: пользователь не задан — загрузки нет
  const loading = user != null && items === null

  useEffect(() => {
    if (!user) return
    let cancelled = false
    api<{ items: CartItem[] }>('/api/cart')
      .then((d) => {
        if (!cancelled) setItems(d.items)
      })
      .catch((err) => {
        if (!cancelled && err instanceof ApiClientError && err.status === 401) {
          navigate({ name: 'auth' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [user])

  // Расчёт до подтверждения (ТЗ 3.7)
  const fees = useMemo(() => {
    const itemsTotal = (items ?? []).reduce((sum, it) => sum + it.qty * it.product.priceKopecks, 0)
    const deliveryFee = form.deliveryType === 'DELIVERY' ? 30000 : 0
    const serviceFee = Math.max(3000, Math.round(itemsTotal * 0.03))
    return { itemsTotal, deliveryFee, serviceFee, total: itemsTotal + deliveryFee + serviceFee }
  }, [items, form.deliveryType])

  const confectionerIds = new Set((items ?? []).map((it) => it.product.confectionerId))
  const multiConfectioner = confectionerIds.size > 1
  const confectionerId = confectionerIds.size === 1 ? [...confectionerIds][0] : null

  // доступные способы оплаты (пересечение настроек админа и кондитера)
  useEffect(() => {
    setMethods(null)
    setPaymentMethod(null)
    if (!confectionerId || multiConfectioner) return
    fetch(`/api/checkout/payment-methods?confectionerId=${encodeURIComponent(confectionerId)}`)
      .then((r) => r.json())
      .then((j) => {
        setMethods(j)
        if (j?.defaultMethod) setPaymentMethod(j.defaultMethod)
      })
      .catch(() => setMethods(null))
  }, [confectionerId, multiConfectioner])

  const submit = async () => {
    if (form.deliveryType === 'DELIVERY' && !form.address.trim()) {
      toast.error('Укажите адрес доставки')
      return
    }
    setSubmitting(true)
    setOrderError(null)
    try {
      const data = await api<{ order: Order }>('/api/orders', {
        method: 'POST',
        body: {
          deliveryType: form.deliveryType,
          address: form.deliveryType === 'DELIVERY' ? form.address.trim() || undefined : undefined,
          deliveryDate: form.deliveryDate || undefined,
          deliverySlot: form.deliverySlot || undefined,
          contactName: form.contactName.trim() || undefined,
          contactPhone: form.contactPhone.trim() || undefined,
          comment: form.comment.trim() || undefined,
          paymentMethod: paymentMethod ?? undefined,
          idempotencyKey: idempotencyKey.current,
        },
      })
      // ключ подтверждён результатом — очистка pending-состояния
      clearPendingCheckout(idempotencyKey.current)
      await refreshCart()
      toast.success('Заказ создан')
      navigate({ name: 'order', orderId: data.order.id })
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 401) {
          toast.error('Войдите, чтобы оформить заказ')
          navigate({ name: 'auth' })
        } else {
          setOrderError(err.message)
          toast.error(err.message)
        }
      } else {
        toast.error('Не удалось оформить заказ')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Оформление заказа</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Войдите, чтобы оформить заказ.</p>
            <Button
              onClick={() => navigate({ name: 'auth' })}
              className="h-11 w-full bg-primary hover:bg-primary-hover"
            >
              Войти
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 px-4 py-6">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (items === null || items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Корзина пуста</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Добавьте изделия из каталога, чтобы оформить заказ.</p>
            <Button
              onClick={() => navigate({ name: 'catalog' })}
              className="h-11 w-full bg-primary hover:bg-primary-hover"
            >
              В каталог
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="font-display mb-5 text-2xl font-bold text-foreground">Оформление заказа</h1>

      {recoveredOrder && (
        <Alert className="mb-4 border-primary/40 bg-primary/10 text-foreground">
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Найден незавершённый заказ <b>{recoveredOrder.number}</b> — новая покупка не требуется.
            </span>
            <span className="flex shrink-0 gap-2">
              {recoveredOrder.confirmationUrl && (
                <Button size="sm" onClick={() => { window.location.href = recoveredOrder.confirmationUrl as string }}>
                  Продолжить оплату
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => navigate({ name: 'order', orderId: recoveredOrder.orderId })}>
                Перейти в заказ
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { clearPendingCheckout(recoveredOrder.pendingKey); setRecoveredOrder(null) }}>
                Оформить новый
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      )}

      {multiConfectioner && (
        <Alert className="mb-4 border-warning/40 bg-warning/10 text-foreground">
          <AlertDescription>
            В корзине товары разных кондитеров — заказы оформляются отдельно по каждому кондитеру.
          </AlertDescription>
        </Alert>
      )}

      {orderError && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{orderError}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-foreground">Доставка и контакт</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Способ получения</Label>
            <RadioGroup
              value={form.deliveryType}
              onValueChange={(v) => set('deliveryType', v as 'DELIVERY' | 'PICKUP')}
              className="flex flex-col gap-2 sm:flex-row sm:gap-6"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="DELIVERY" id="co-delivery" />
                <Label htmlFor="co-delivery" className="font-normal">Доставка курьером</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="PICKUP" id="co-pickup" />
                <Label htmlFor="co-pickup" className="font-normal">Самовывоз</Label>
              </div>
            </RadioGroup>
          </div>
          {form.deliveryType === 'DELIVERY' && (
            <div className="space-y-2">
              <Label htmlFor="co-address">Адрес доставки *</Label>
              <Input
                id="co-address"
                value={form.address}
                onChange={(e) => set('address', e.target.value)}
                placeholder="ул. Садовая, 1, кв. 2"
              />
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="co-date">Дата доставки</Label>
              <Input
                id="co-date"
                type="date"
                min={tomorrowISO()}
                value={form.deliveryDate}
                onChange={(e) => set('deliveryDate', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Интервал</Label>
              <Select value={form.deliverySlot} onValueChange={(v) => set('deliverySlot', v)}>
                <SelectTrigger className="h-11 w-full">
                  <SelectValue placeholder="Выберите интервал" />
                </SelectTrigger>
                <SelectContent>
                  {DELIVERY_SLOTS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="co-name">Контактное лицо</Label>
              <Input
                id="co-name"
                value={form.contactName}
                onChange={(e) => set('contactName', e.target.value)}
                placeholder="Иван Иванов"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="co-phone">Телефон</Label>
              <Input
                id="co-phone"
                type="tel"
                value={form.contactPhone}
                onChange={(e) => set('contactPhone', e.target.value)}
                placeholder="+7 …"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="co-comment">Комментарий к заказу</Label>
            <Textarea
              id="co-comment"
              value={form.comment}
              onChange={(e) => set('comment', e.target.value)}
              placeholder="Позвонить заранее, код домофона…"
              rows={3}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-foreground">Ваш заказ</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {items.map((it) => (
            <div key={it.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="text-muted-foreground">
                {it.product.title} × {it.qty}
              </span>
              <span className="shrink-0 font-medium text-primary">
                {formatMoney(it.qty * it.product.priceKopecks)}
              </span>
            </div>
          ))}
          <Separator className="my-3" />
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Товары</span>
            <span>{formatMoney(fees.itemsTotal)}</span>
          </div>
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Доставка</span>
            <span>{fees.deliveryFee > 0 ? formatMoney(fees.deliveryFee) : '—'}</span>
          </div>
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Сервисный сбор</span>
            <span>{formatMoney(fees.serviceFee)}</span>
          </div>
          <Separator className="my-3" />
          <div className="flex items-baseline justify-between">
            <span className="font-medium text-primary">Итого</span>
            <span className="text-2xl font-bold text-primary">{formatMoney(fees.total)}</span>
          </div>
        </CardContent>
      </Card>

      {/* выбор способа оплаты */}
      {!multiConfectioner && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-foreground">Способ оплаты</CardTitle>
          </CardHeader>
          <CardContent>
            {methods === null ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <p className="text-xs text-muted-foreground">Загружаем доступные способы оплаты…</p>
              </div>
            ) : (
              <div className="space-y-2">
                {(['PLATFORM', 'DIRECT_BANK', 'DIRECT_CASH'] as const).map((m) => {
                  const enabled = methods.available?.[m]
                  return (
                    <label
                      key={m}
                      className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${
                        paymentMethod === m && enabled ? 'border-primary bg-primary-soft/40' : 'border-border'
                      } ${enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        className="mt-0.5"
                        disabled={!enabled}
                        checked={paymentMethod === m}
                        onChange={() => setPaymentMethod(m)}
                      />
                      <span>
                        <span className="font-medium text-foreground">{methods.labels?.[m] ?? m}</span>
                        {!enabled && methods.reasons?.[m] && (
                          <span className="block text-xs text-muted-foreground">{methods.reasons[m]}</span>
                        )}
                      </span>
                    </label>
                  )
                })}
                {paymentMethod === 'DIRECT_BANK' && (
                  <p className="text-xs text-muted-foreground">
                    Реквизиты кондитера и назначение платежа появятся на странице заказа после оформления.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Button
        onClick={submit}
        disabled={submitting || (!multiConfectioner && (methods === null || !paymentMethod))}
        className="mt-5 h-11 w-full bg-primary hover:bg-primary-hover"
      >
        {submitting ? 'Оформляем…' : `Подтвердить заказ · ${formatMoney(fees.total)}`}
      </Button>

      <p className="mt-4 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
        Оплата через платформу резервируется на защищённом счёте сделки и передаётся кондитеру после подтверждения получения.
        Прямые платежи идут напрямую кондитеру, минуя платформу.
      </p>
    </div>
  )
}
