'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Cake, Gift, Layers, PartyPopper } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { ProductCard } from '@/components/product-card'
import type { Product } from '@/types'

const COLLECTIONS = [
  {
    slug: 'holiday-sets',
    title: 'Праздничный набор',
    description: 'Универсальные подборки к дню рождения и семейному торжеству',
    icon: PartyPopper,
  },
  {
    slug: 'gift-boxes',
    title: 'Подарочный бокс',
    description: 'Готовые подарки без выбора начинок и оформления',
    icon: Gift,
  },
  {
    slug: 'candy-bar',
    title: 'Сладкий стол',
    description: 'Комплекты десертов для одного события под ключ',
    icon: Layers,
  },
  {
    slug: 'sets',
    title: 'Детский праздник',
    description: 'Наборы, рассчитанные на компанию детей',
    icon: Cake,
  },
] as const

export function ReadyMadeView() {
  const { navigate } = useApp()
  const [slug, setSlug] = useState<string>('holiday-sets')
  const [items, setItems] = useState<Product[] | null>(null)
  const [loading, setLoading] = useState(true)
  const goodsRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<{ items: Product[]; total: number }>(
        `/api/catalog?category=${slug}&limit=24`
      )
      setItems(data.items)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => {
    void load()
  }, [load])

  const pickCollection = (nextSlug: string) => {
    setSlug(nextSlug)
    requestAnimationFrame(() => {
      goodsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  const activeCollection = COLLECTIONS.find((c) => c.slug === slug)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
          Готовые решения
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Собранные коллекции для поводов любого масштаба — без конструктора и лишних решений.
        </p>
      </div>

      {/* Коллекции */}
      <div
        className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4"
        aria-label="Коллекции готовых решений"
      >
        {COLLECTIONS.map((c) => (
          <button
            key={c.slug}
            onClick={() => pickCollection(c.slug)}
            aria-label={`Коллекция ${c.title}`}
            aria-pressed={slug === c.slug}
            className={`flex min-h-44 flex-col items-start rounded-xl border p-4 text-left transition-all sm:min-h-48 sm:p-6 ${
              slug === c.slug
                ? 'border-primary bg-primary-soft shadow-sm'
                : 'border-border bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md'
            }`}
          >
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                slug === c.slug ? 'bg-primary text-white' : 'bg-primary/10 text-primary'
              }`}
              aria-hidden
            >
              <c.icon className="h-5 w-5" />
            </span>
            <span className="mt-3 font-semibold text-foreground">{c.title}</span>
            <span className="mt-1 text-xs text-muted-foreground sm:text-sm">{c.description}</span>
          </button>
        ))}
      </div>

      {/* Товары выбранной коллекции */}
      <div className="mt-10 scroll-mt-6" ref={goodsRef} aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">
            {activeCollection?.title ?? 'Готовые решения'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {loading ? 'Загрузка…' : items ? `Найдено: ${items.length}` : ''}
          </p>
        </div>

        <div className="mt-6">
          {loading || items === null ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card px-6 py-16 text-center">
              <p className="text-lg font-medium text-foreground">В коллекции пока пусто</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Мастера уже готовят предложения для этой коллекции. Выберите другую коллекцию
                или соберите торт самостоятельно.
              </p>
              <Button
                className="mt-6 h-11 bg-primary px-6 hover:bg-primary-hover"
                onClick={() => navigate({ name: 'builder' })}
              >
                Собрать свой торт
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Чем готовое решение отличается от конструктора */}
      <section
        className="mt-10 grid gap-6 rounded-xl border bg-card p-6 sm:p-8 md:grid-cols-2"
        aria-label="Чем готовое решение отличается от конструктора"
      >
        <div>
          <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">
            Готовое решение или конструктор?
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Готовое решение — это уже собранная коллекция: состав, оформление и цена известны
            заранее, заказ оформляется за пару минут. Подходит, когда времени мало или повод
            простой.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Конструктор — это индивидуальный торт: вы выбираете вкус, начинку, покрытие,
            декор и надпись, а кондитеры предлагают свои варианты и цены.
          </p>
        </div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row md:justify-end">
          <Button
            variant="outline"
            className="h-11 border-border px-6 text-primary hover:bg-primary-soft hover:text-primary"
            onClick={() => navigate({ name: 'catalog' })}
          >
            Открыть каталог
          </Button>
          <Button
            className="h-11 bg-primary px-6 hover:bg-primary-hover"
            onClick={() => navigate({ name: 'builder' })}
          >
            Собрать свой торт <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </section>
    </div>
  )
}
