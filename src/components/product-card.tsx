'use client'

import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { BadgeStar } from '@/components/badges'
import { Button } from '@/components/ui/button'
import { api, ApiClientError, formatMoney, formatRating } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { additionalImageCount } from '@/lib/product-images'
import type { Product } from '@/types'
import { Heart, Images } from 'lucide-react'

const NEW_PRODUCT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
const HIT_ORDERS_THRESHOLD = 15

function formatWeight(weightG?: number | null): string | null {
  if (!weightG || weightG <= 0) return null
  const kg = weightG / 1000
  return `${kg.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} кг`
}

function formatConfectioner(product: Product): string {
  const displayName = product.confectioner?.profile?.displayName ?? product.confectioner?.name
  if (!displayName) return 'Кондитер'
  // displayName может уже содержать тип студии: «Кондитерская «У Ветровой»», «Студия «Сладкий уезд»»
  if (displayName.includes('«')) return displayName
  return `Кондитерская «${displayName}»`
}

export function ProductCard({ product }: { product: Product }) {
  const { navigate, user, refreshCart } = useApp()
  const [adding, setAdding] = useState(false)
  const [favPending, setFavPending] = useState(false)
  const [favorited, setFavorited] = useState(false)

  const isNew = product.createdAt
    ? Date.now() - new Date(Date.parse(product.createdAt)).getTime() < NEW_PRODUCT_WINDOW_MS
    : false
  const isHit = product.ordersCount >= HIT_ORDERS_THRESHOLD
  const badge = isHit ? 'Хит' : isNew ? 'Новинка' : null

  const confectionerName = formatConfectioner(product)
  const isVerified = product.confectioner?.profile?.verified ?? false
  const weight = formatWeight(product.weightG)
  const extraPhotos = additionalImageCount(product)
  const priceLine = product.priceMaxKopecks
    ? `от ${formatMoney(product.priceKopecks)}`
    : formatMoney(product.priceKopecks)

  const openProduct = useCallback(() => {
    navigate({ name: 'product', productId: product.id })
  }, [navigate, product.id])

  const addToCart = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation()
      if (adding) return
      if (!user) {
        toast.info('Войдите, чтобы добавить в корзину')
        navigate({ name: 'auth', mode: 'login' })
        return
      }
      setAdding(true)
      try {
        await api('/api/cart', { method: 'POST', body: { productId: product.id, qty: 1 } })
        toast.success('Добавлено в корзину')
        await refreshCart()
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          toast.info('Войдите, чтобы добавить в корзину')
          navigate({ name: 'auth', mode: 'login' })
        } else {
          toast.error('Не удалось добавить в корзину')
        }
      } finally {
        setAdding(false)
      }
    },
    [adding, user, navigate, product.id, refreshCart],
  )

  const toggleFavorite = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation()
      if (favPending) return
      if (!user) {
        toast.info('Войдите, чтобы сохранять изделия в избранное')
        navigate({ name: 'auth', mode: 'login' })
        return
      }
      setFavPending(true)
      try {
        const d = await api<{ favorited: boolean }>('/api/favorites', {
          method: 'POST',
          body: { productId: product.id },
        })
        setFavorited(d.favorited)
        toast.success(d.favorited ? 'Добавлено в избранное' : 'Убрано из избранного')
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          toast.info('Войдите, чтобы сохранять изделия в избранное')
          navigate({ name: 'auth', mode: 'login' })
        } else {
          toast.error('Не удалось изменить избранное')
        }
      } finally {
        setFavPending(false)
      }
    },
    [favPending, user, navigate, product.id],
  )

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={product.title}
      className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
      onClick={openProduct}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          openProduct()
        }
      }}
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl">🎂</div>
        )}

        {badge ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground shadow-sm">
            {badge}
          </span>
        ) : null}

        {extraPhotos > 0 ? (
          <span className="absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-full bg-card/90 px-2 py-1 text-xs font-medium text-foreground shadow-sm backdrop-blur">
            <Images className="h-3.5 w-3.5" aria-hidden />
            ещё {extraPhotos}
          </span>
        ) : null}

        <button
          type="button"
          aria-label={favorited ? 'Убрать из избранного' : 'Добавить в избранное'}
          aria-pressed={favorited}
          className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-card/90 shadow-sm backdrop-blur transition-colors hover:bg-card"
          onClick={toggleFavorite}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <Heart
            className={`h-4.5 w-4.5 transition-colors ${
              favorited ? 'fill-primary text-primary' : 'text-muted-foreground'
            }`}
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-1 font-semibold text-foreground">{product.title}</h3>
        <p className="line-clamp-1 text-sm text-muted-foreground">
          {confectionerName}
          {isVerified ? ' · проверен' : ''}
        </p>
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <BadgeStar />
          <span>
            {formatRating(product.ratingAvg)} ({product.ratingCount})
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {[weight, product.servings ? `${product.servings} порц.` : null]
            .filter(Boolean)
            .join(' • ') || `Срок изготовления: ${product.leadTimeDays} дн.`}
        </p>
        <p className="mt-1 text-lg font-bold text-foreground">{priceLine}</p>

        <Button
          className="mt-2 h-10 w-full rounded-lg bg-primary text-base font-semibold text-primary-foreground hover:bg-primary-hover"
          disabled={adding}
          onClick={addToCart}
        >
          {adding ? 'Добавляем…' : 'В корзину'}
        </Button>
      </div>
    </article>
  )
}
