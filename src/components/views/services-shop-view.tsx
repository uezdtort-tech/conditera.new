'use client'

import { useEffect, useState } from 'react'
import { CalendarCheck, Sparkles, UtensilsCrossed, MapPin, ArrowRight } from 'lucide-react'
import { BadgeStar } from '@/components/badges'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, formatRating } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { Product } from '@/types'

// Пороги бейджей — как в карточке товара маркетплейса (product-card.tsx)
const HIT_ORDERS_THRESHOLD = 15
const NEW_PRODUCT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

const SERVICE_TABS = [
  { value: 'services', label: 'Услуги', icon: Sparkles },
  { value: 'venues', label: 'Площадки', icon: MapPin },
  { value: 'animators', label: 'Аниматоры', icon: CalendarCheck },
  { value: 'catering', label: 'Кейтеринг', icon: UtensilsCrossed },
] as const

export function ServicesShopView() {
  const { navigate } = useApp()
  const [tab, setTab] = useState<string>('services')
  const [loaded, setLoaded] = useState<{ tab: string; items: Product[] } | null>(null)

  // «Загружается» — производное состояние: для текущего таба ещё нет данных
  const loading = loaded === null || loaded.tab !== tab
  const items: Product[] | null = loading ? null : loaded.items

  useEffect(() => {
    let cancelled = false
    api<{ items: Product[]; total: number }>(`/api/catalog?category=${tab}&limit=24`)
      .then((d) => {
        if (!cancelled) setLoaded({ tab, items: d.items })
      })
      .catch(() => {
        if (!cancelled) setLoaded({ tab, items: [] })
      })
    return () => {
      cancelled = true
    }
  }, [tab])

  const formatPrice = (p: Product) => {
    const from = (p.priceKopecks / 100).toLocaleString('ru-RU')
    if (p.priceMaxKopecks) {
      return `от ${from} ₽`
    }
    return `${from} ₽`
  }

  const formatSpec = (p: Product) => {
    if (p.servings && p.servings > 0) {
      return `Рассчитано на ${p.servings} персон`
    }
    return `Срок организации: ${p.leadTimeDays} дн.`
  }

  const formatBadge = (p: Product): string | null => {
    if (p.ordersCount >= HIT_ORDERS_THRESHOLD) return 'Хит'
    const isNew = p.createdAt
      ? Date.now() - new Date(Date.parse(p.createdAt)).getTime() < NEW_PRODUCT_WINDOW_MS
      : false
    return isNew ? 'Новинка' : null
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {/* Hero */}
      <section className="rounded-xl bg-muted/50 p-6 sm:p-8" aria-label="Услуги праздника">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
          Всё для события под ключ
        </p>
        <h1 className="font-display mt-2 text-2xl font-bold text-foreground sm:text-3xl">
          Услуги праздника
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Площадки, аниматоры и кейтеринг от проверенных партнёров платформы — в дополнение
          к сладкой части вашего праздника.
        </p>
      </section>

      {/* Табы категорий услуг */}
      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1" aria-label="Категории услуг">
          {SERVICE_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="min-h-11 gap-1.5 px-4 py-2">
              <t.icon className="h-4 w-4" aria-hidden />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Список услуг */}
      <div className="mt-6" aria-live="polite">
        {loading || items === null ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-card px-6 py-16 text-center">
            <Sparkles className="mx-auto h-10 w-10 text-primary" aria-hidden />
            <p className="mt-4 text-lg font-medium text-foreground">Пока ничего не нашлось</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              В этой категории ещё нет предложений. Загляните в другие разделы или опишите
              задачу через тендер — партнёры сами откликнутся.
            </p>
            <Button
              className="mt-6 h-11 bg-primary px-6 hover:bg-primary-hover"
              onClick={() => navigate({ name: 'tenders' })}
            >
              Создать тендер
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((p) => {
              const badge = formatBadge(p)
              const openProduct = () => navigate({ name: 'product', productId: p.id })
              return (
                <article
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Открыть карточку: ${p.title}`}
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
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-primary/10">
                        <Sparkles className="h-10 w-10 text-primary" aria-hidden />
                      </div>
                    )}
                    {badge ? (
                      <span className="absolute left-2.5 top-2.5 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground shadow-sm">
                        {badge}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <h2 className="line-clamp-1 font-semibold text-foreground">{p.title}</h2>
                    <p className="line-clamp-1 text-sm text-muted-foreground">
                      {[p.category?.name, p.city].filter(Boolean).join(' · ')}
                    </p>
                    <div className="flex items-center gap-1 text-sm text-muted-foreground">
                      <BadgeStar />
                      <span>
                        {formatRating(p.ratingAvg)} ({p.ratingCount})
                      </span>
                    </div>
                    <p className="line-clamp-1 text-sm text-muted-foreground">{formatSpec(p)}</p>
                    <p className="mt-1 text-lg font-bold text-foreground">{formatPrice(p)}</p>
                    <Button
                      className="mt-2 h-10 w-full rounded-lg bg-primary text-base font-semibold text-primary-foreground hover:bg-primary-hover"
                      onClick={(e) => {
                        e.stopPropagation()
                        openProduct()
                      }}
                    >
                      Подробнее
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* CTA тендер */}
      <section className="mt-10 flex flex-col items-start gap-4 rounded-xl bg-primary p-8 text-white sm:flex-row sm:items-center sm:justify-between" aria-label="Тендер на организацию события">
        <div>
          <h2 className="text-xl font-bold">Планируете большое событие?</h2>
          <p className="mt-2 max-w-xl text-sm text-white/80">
            Опишите праздник один раз — площадка, аниматоры, кейтеринг и кондитеры пришлют
            свои предложения, а вы выберете лучшие условия.
          </p>
        </div>
        <Button
          variant="outline"
          className="min-h-11 w-fit shrink-0 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
          onClick={() => navigate({ name: 'tenders' })}
        >
          Разместить тендер <ArrowRight className="h-4 w-4" />
        </Button>
      </section>
    </div>
  )
}
