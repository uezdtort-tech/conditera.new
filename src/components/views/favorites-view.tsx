'use client'

import { useEffect, useState } from 'react'
import { api, formatMoney } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { Product } from '@/types'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Heart, MapPin, ShoppingBag } from 'lucide-react'

interface FavoriteEntry {
  id: string
  productId: string
  product: Product
}

export function FavoritesView() {
  const { navigate, user, userLoaded } = useApp()
  const [favorites, setFavorites] = useState<FavoriteEntry[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!userLoaded) return
    if (!user) {
      api<{ favorites: FavoriteEntry[] }>('/api/favorites')
        .then((d) => setFavorites(d.favorites))
        .catch(() => setError(true))
      return
    }
    api<{ favorites: FavoriteEntry[] }>('/api/favorites')
      .then((d) => setFavorites(d.favorites))
      .catch(() => setError(true))
  }, [user, userLoaded])

  if (error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center">
        <p className="text-lg font-medium text-foreground">Не удалось загрузить избранное</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate({ name: 'home' })}>
          На главную
        </Button>
      </div>
    )
  }

  if (!favorites) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Skeleton className="h-8 w-56" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72 rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Heart className="mx-auto h-12 w-12 text-primary/40" aria-hidden />
        <p className="mt-4 text-lg font-medium text-foreground">Войдите, чтобы видеть избранное</p>
        <p className="mt-1 text-sm text-muted-foreground">Сохраняйте понравившиеся изделия и возвращайтесь к ним позже.</p>
        <Button className="mt-6 bg-primary hover:bg-primary-hover" onClick={() => navigate({ name: 'auth', mode: 'login' })}>
          Войти
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-foreground">Избранное</h1>
      <p className="mt-1 text-sm text-muted-foreground">Изделия, которые вы сохранили для будущих заказов.</p>

      {favorites.length === 0 ? (
        <div className="mt-12 rounded-xl border border-dashed p-12 text-center">
          <Heart className="mx-auto h-10 w-10 text-primary/40" aria-hidden />
          <p className="mt-3 font-medium text-foreground">В избранном пока пусто</p>
          <p className="mt-1 text-sm text-muted-foreground">Нажимайте на сердечко в карточке изделия, чтобы сохранить его здесь.</p>
          <Button className="mt-6 bg-primary hover:bg-primary-hover" onClick={() => navigate({ name: 'catalog' })}>
            <ShoppingBag className="h-4 w-4" /> Перейти в каталог
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {favorites.map((f) => {
            const p = f.product
            return (
              <article
                key={f.id}
                className="cursor-pointer overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md"
                onClick={() => navigate({ name: 'product', productId: p.id })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') navigate({ name: 'product', productId: p.id })
                }}
                aria-label={p.title}
              >
                <div className="aspect-square bg-muted">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-5xl" aria-hidden>🎂</div>
                  )}
                </div>
                <div className="p-4">
                  <h2 className="line-clamp-1 font-semibold text-foreground">{p.title}</h2>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3" />
                    {p.confectioner?.profile?.displayName ?? 'Кондитер'} · {p.city}
                  </p>
                  <p className="mt-2 font-semibold text-primary">
                    {p.priceMaxKopecks ? `от ${formatMoney(p.priceKopecks)}` : formatMoney(p.priceKopecks)}
                  </p>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
