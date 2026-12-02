'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Separator } from '@/components/ui/separator'
import { api, ApiClientError, formatMoney } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { CartItem } from '@/types'

export function CartView() {
  const { navigate, user, refreshCart } = useApp()
  const [items, setItems] = useState<CartItem[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    api<{ items: CartItem[] }>('/api/cart')
      .then((d) => {
        if (!cancelled) {
          setItems(d.items)
          setFailed(false)
        }
      })
      .catch((err) => {
        if (!cancelled && err instanceof ApiClientError && err.status === 401) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const changeQty = async (itemId: string, qty: number) => {
    if (qty < 1) return
    try {
      await api('/api/cart', { method: 'PATCH', body: { itemId, qty } })
      setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, qty } : it)))
      refreshCart()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось обновить количество')
    }
  }

  const removeItem = async (itemId: string) => {
    try {
      await api(`/api/cart?itemId=${encodeURIComponent(itemId)}`, { method: 'DELETE' })
      setItems((prev) => prev.filter((it) => it.id !== itemId))
      refreshCart()
      toast.success('Товар удалён из корзины')
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось удалить товар')
    }
  }

  const total = items.reduce((sum, it) => sum + it.qty * it.product.priceKopecks, 0)
  const confectionerIds = new Set(items.map((it) => it.product.confectionerId))
  const multiConfectioner = confectionerIds.size > 1

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Корзина</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Войдите, чтобы видеть товары в корзине.</p>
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
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }

  if (failed) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted-foreground">
            Не удалось загрузить корзину. Попробуйте позже.
          </CardContent>
        </Card>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Корзина пуста</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Загляните в каталог — там торты, капкейки и наборы от домашних кондитеров.
            </p>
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
      <h1 className="font-display mb-5 text-2xl font-bold text-foreground">Корзина</h1>

      {multiConfectioner && (
        <Alert className="mb-4 border-warning/40 bg-warning/10 text-foreground">
          <AlertDescription>
            В корзине товары разных кондитеров — заказы оформляются отдельно по каждому кондитеру.
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-3">
        {items.map((it) => {
          const line = it.qty * it.product.priceKopecks
          return (
            <Card key={it.id}>
              <CardContent className="flex gap-3 p-3">
                {it.product.imageUrl ? (
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <img
                      src={it.product.imageUrl}
                      alt={it.product.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-muted text-2xl">
                    🍰
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'product', productId: it.productId })}
                    className="block truncate text-left font-medium text-foreground hover:underline"
                  >
                    {it.product.title}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {it.product.confectioner?.profile?.displayName ?? it.product.confectioner?.name ?? 'Кондитер'}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{formatMoney(it.product.priceKopecks)} / шт.</p>

                  <div className="mt-2 flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onClick={() => changeQty(it.id, it.qty - 1)}
                      disabled={it.qty <= 1}
                    >
                      −
                    </Button>
                    <Input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        if (Number.isFinite(n) && n >= 1) changeQty(it.id, Math.floor(n))
                      }}
                      className="h-8 w-14 text-center"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onClick={() => changeQty(it.id, it.qty + 1)}
                    >
                      +
                    </Button>
                    <span className="ml-auto font-semibold text-primary">{formatMoney(line)}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeItem(it.id)}
                      className="h-8 text-destructive hover:text-destructive"
                    >
                      Удалить
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Separator className="my-5" />

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Товары ({items.length})</span>
            <span className="text-base font-bold text-primary">{formatMoney(total)}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Финальный расчёт с доставкой и сервисным сбором — на оформлении.
          </p>
          <Button
            onClick={() => navigate({ name: 'checkout' })}
            className="h-11 w-full bg-primary hover:bg-primary-hover"
          >
            Оформить заказ
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
