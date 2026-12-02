'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BadgeStar } from '@/components/badges'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { api } from '@/lib/api-client'
import { formatMoney, formatRating } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { parseProductImages } from '@/lib/product-images'
import type { Product } from '@/types'
import { ArrowLeft, BadgeCheck, Check, Heart, MapPin, ShoppingCart } from 'lucide-react'

export function ProductView({ productId }: { productId: string }) {
  const { navigate, user, refreshCart } = useApp()
  const [product, setProduct] = useState<Product | null>(null)
  const [matchReasons, setMatchReasons] = useState<string[]>([])
  const [error, setError] = useState(false)
  const [activeImage, setActiveImage] = useState(0)
  const [adding, setAdding] = useState(false)
  const [favorited, setFavorited] = useState<boolean | null>(null)
  const [favPending, setFavPending] = useState(false)

  useEffect(() => {
    setProduct(null)
    setError(false)
    api<{ product: Product; matchReasons: string[] }>(`/api/catalog/products/${productId}`)
      .then((d) => {
        setProduct(d.product)
        setMatchReasons(d.matchReasons ?? [])
        setActiveImage(0)
      })
      .catch(() => setError(true))
  }, [productId])

  // состояние избранного для текущего пользователя
  useEffect(() => {
    if (!user) {
      setFavorited(null)
      return
    }
    api<{ favorites: { productId: string }[] }>('/api/favorites')
      .then((d) => setFavorited(d.favorites.some((f) => f.productId === productId)))
      .catch(() => setFavorited(null))
  }, [user, productId])

  const toggleFavorite = useCallback(async () => {
    if (!user) {
      toast.info('Войдите, чтобы сохранять изделия в избранное')
      navigate({ name: 'auth', mode: 'login' })
      return
    }
    setFavPending(true)
    try {
      const d = await api<{ favorited: boolean }>('/api/favorites', {
        method: 'POST',
        body: { productId },
      })
      setFavorited(d.favorited)
      toast.success(d.favorited ? 'Добавлено в избранное' : 'Убрано из избранного')
    } catch {
      toast.error('Не удалось изменить избранное')
    } finally {
      setFavPending(false)
    }
  }, [user, productId, navigate])

  const addToCart = useCallback(async () => {
    if (!user) {
      toast.info('Войдите, чтобы добавить изделие в корзину')
      navigate({ name: 'auth', mode: 'login' })
      return
    }
    setAdding(true)
    try {
      await api('/api/cart', { method: 'POST', body: { productId, qty: 1 } })
      toast.success('Добавлено в корзину')
      await refreshCart()
    } catch {
      toast.error('Не удалось добавить в корзину')
    } finally {
      setAdding(false)
    }
  }, [user, productId, navigate, refreshCart])

  if (error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center">
        <p className="text-lg font-medium text-foreground">Изделие не найдено или недоступно</p>
        <p className="mt-2 text-sm text-muted-foreground">Возможно, оно было снято с продажи.</p>
        <Button
          variant="outline"
          className="mt-6 h-11 border-border text-primary hover:bg-primary-soft"
          onClick={() => navigate({ name: 'catalog' })}
        >
          <ArrowLeft className="h-4 w-4" /> Назад в каталог
        </Button>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="grid gap-8 lg:grid-cols-2">
          <Skeleton className="aspect-square rounded-xl" />
          <div className="space-y-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-11 w-48" />
          </div>
        </div>
      </div>
    )
  }

  const confectionerName =
    product.confectioner?.profile?.displayName ?? product.confectioner?.name ?? 'Кондитер'
  const profile = product.confectioner?.profile
  // Галерея: главное фото + до 6 ракурсов (разрез, вид сбоку/сверху, упаковка, декор)
  const gallery = parseProductImages(product)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <button
        onClick={() => navigate({ name: 'catalog' })}
        className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
        aria-label="Вернуться в каталог"
      >
        <ArrowLeft className="h-4 w-4" /> В каталог
      </button>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Левая колонка: галерея и состав */}
        <div>
          {gallery.length > 1 ? (
            <div className="flex flex-col-reverse gap-3 lg:flex-row">
              {/* Лента ракурсов: слева от главного фото на desktop, под ним на mobile */}
              <div
                role="tablist"
                aria-label="Фотографии изделия"
                className="scrollbar-thin flex shrink-0 gap-2 overflow-x-auto pb-1 lg:w-20 lg:flex-col lg:overflow-y-auto lg:max-h-[560px] lg:pb-0"
              >
                {gallery.map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    type="button"
                    role="tab"
                    aria-selected={i === activeImage}
                    aria-label={`Фото ${i + 1} из ${gallery.length}`}
                    onClick={() => setActiveImage(i)}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors lg:h-20 lg:w-20 ${
                      i === activeImage
                        ? 'border-primary'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`${product.title} — ракурс ${i + 1}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
              <div className="relative flex-1 overflow-hidden rounded-xl bg-muted">
                <img
                  key={gallery[activeImage]}
                  src={gallery[activeImage]}
                  alt={`${product.title} — фото ${activeImage + 1} из ${gallery.length}`}
                  className="aspect-square h-full w-full object-cover"
                />
                <span className="absolute bottom-2 right-2 rounded-full bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-sm">
                  {activeImage + 1} / {gallery.length}
                </span>
              </div>
            </div>
          ) : (
            <div className="aspect-square overflow-hidden rounded-xl bg-muted">
              {product.imageUrl ? (
                // обычный <img>: next/image в проекте не настроен
                <img
                  src={product.imageUrl}
                  alt={product.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-6xl" aria-hidden>🎂</div>
              )}
            </div>
          )}

          <Accordion type="multiple" className="mt-4 rounded-xl border bg-card px-4" defaultValue={['composition']}>
            <AccordionItem value="composition">
              <AccordionTrigger className="text-foreground">Состав</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                {product.composition ?? 'Состав уточняется у кондитера.'}
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="allergens">
              <AccordionTrigger className="text-foreground">Аллергены</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                {product.allergens ?? 'Информация об аллергенах не указана.'}
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="storage">
              <AccordionTrigger className="text-foreground">Условия хранения</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                {product.storage ?? 'Условия хранения уточняются у кондитера.'}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {/* Правая колонка: инфо и покупка */}
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">{product.title}</h1>
          <p className="mt-3 text-2xl font-semibold text-primary">
            {product.priceMaxKopecks
              ? `от ${formatMoney(product.priceKopecks)} до ${formatMoney(product.priceMaxKopecks)}`
              : formatMoney(product.priceKopecks)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <BadgeStar />
            <span className="font-medium">{formatRating(product.ratingAvg)}</span>
            <span className="text-muted-foreground">({product.ratingCount} отзывов)</span>
          </div>

          <p className="mt-4 text-sm text-foreground">{product.description}</p>

          {/* Кондитер */}
          <section className="mt-6 rounded-xl border bg-card p-4" aria-label="О кондитере">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-lg" aria-hidden>
                👩‍🍳
              </div>
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  {confectionerName}
                  {profile?.verified && (
                    <Badge className="bg-primary-soft text-primary hover:bg-primary-soft">
                      <BadgeCheck className="h-3 w-3" /> Проверен
                    </Badge>
                  )}
                </p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" /> {profile?.city ?? product.city}
                  {' · '}рейтинг {formatRating(profile?.ratingAvg ?? 0)} ({profile?.ratingCount ?? 0})
                </p>
              </div>
              {product.confectioner?.id && (
                <button
                  onClick={() => navigate({ name: 'master', masterId: product.confectioner!.id })}
                  className="ml-auto shrink-0 text-xs font-medium text-primary hover:underline"
                >
                  Профиль и все работы →
                </button>
              )}
            </div>
            {profile?.about && <p className="mt-3 text-sm text-muted-foreground">{profile.about}</p>}
          </section>

          {/* Почему подходит */}
          {matchReasons.length > 0 && (
            <section className="mt-4 rounded-xl border border-warning/40 bg-warning/10 p-4" aria-label="Почему предложение подходит">
              <h2 className="text-sm font-semibold text-foreground">Почему это предложение подходит</h2>
              <ul className="mt-2 space-y-1.5">
                {matchReasons.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    {r}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Характеристики */}
          <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Характеристики">
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-xs text-muted-foreground">Вес</p>
              <p className="text-sm font-semibold text-foreground">
                {product.weightG ? `${product.weightG} г` : '—'}
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-xs text-muted-foreground">Порции</p>
              <p className="text-sm font-semibold text-foreground">{product.servings ?? '—'}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-xs text-muted-foreground">Изготовление</p>
              <p className="text-sm font-semibold text-foreground">{product.leadTimeDays} дн.</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-xs text-muted-foreground">Город</p>
              <p className="text-sm font-semibold text-foreground">{product.city}</p>
            </div>
          </section>

          {/* Кнопки */}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              className="h-11 flex-1 bg-primary px-6 hover:bg-primary-hover sm:flex-none"
              onClick={() => void addToCart()}
              disabled={adding}
              aria-label="Добавить в корзину"
            >
              <ShoppingCart className="h-4 w-4" />
              {adding ? 'Добавляем…' : 'В корзину'}
            </Button>
            <Button
              variant="outline"
              className="h-11 flex-1 border-border px-6 text-primary hover:bg-primary-soft hover:text-primary sm:flex-none"
              onClick={() => navigate({ name: 'builder' })}
              aria-label="Оставить заявку кондитеру"
            >
              Оставить заявку кондитеру
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-11 w-11 shrink-0"
              onClick={() => void toggleFavorite()}
              disabled={favPending || favorited === null}
              aria-label={favorited ? 'Убрать из избранного' : 'Добавить в избранное'}
              aria-pressed={favorited ?? false}
              title={favorited ? 'Убрать из избранного' : 'В избранное'}
            >
              <Heart
                className={`h-5 w-5 ${favorited ? 'fill-primary text-primary' : 'text-muted-foreground'}`}
              />
            </Button>
          </div>
        </div>
      </div>

      {/* Отзывы */}
      <section className="mt-12" aria-label="Отзывы покупателей">
        <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">
          Отзывы {product.ratingCount > 0 && <span className="text-muted-foreground">({product.ratingCount})</span>}
        </h2>
        {product.reviews && product.reviews.length > 0 ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {product.reviews.map((r) => (
              <article key={r.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-foreground">{r.buyer?.name ?? 'Покупатель'}</p>
                  <Badge variant="outline" className="border-border text-primary">
                    Подтверждённый заказ
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>Вкус: {r.taste}/5</span>
                  <span>Вид: {r.look}/5</span>
                  <span>Сроки: {r.timing}/5</span>
                </div>
                <p className="mt-2 text-sm text-foreground">{r.comment}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Пока нет отзывов — они появляются только после подтверждённых заказов.
          </p>
        )}
      </section>

      <p className="mt-8 rounded-lg bg-muted px-4 py-3 text-center text-xs text-muted-foreground">
        Финальная цена согласовывается в заказе. Ориентировочная цена не является финальной.
      </p>
    </div>
  )
}
