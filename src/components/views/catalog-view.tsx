'use client'

import { useCallback, useEffect, useState } from 'react'
import { SlidersHorizontal, ChevronDown, ChefHat, ArrowLeft } from 'lucide-react'
import { ProductCard } from '@/components/product-card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { Category, Product } from '@/types'

const CITIES = ['Москва', 'Санкт-Петербург'] as const

const SORT_OPTIONS = [
  { value: 'popular', label: 'По популярности' },
  { value: 'price_asc', label: 'Сначала дешевле' },
  { value: 'price_desc', label: 'Сначала дороже' },
  { value: 'rating', label: 'По рейтингу' },
  { value: 'new', label: 'Новинки' },
] as const

interface Filters {
  category: string
  q: string
  city: string
  minPrice: string
  maxPrice: string
  guests: string
  sort: string
}

export function CatalogView({
  category,
  q,
  confectionerId,
  confectionerName,
}: {
  category?: string
  q?: string
  confectionerId?: string
  confectionerName?: string
}) {
  const { navigate } = useApp()
  const [categories, setCategories] = useState<Category[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [filters, setFilters] = useState<Filters>({
    category: category ?? '',
    q: q ?? '',
    city: 'all',
    minPrice: '',
    maxPrice: '',
    guests: '',
    sort: 'popular',
  })
  // Фильтр «изделия кондитера» живёт вне панели фильтров: управляется навигацией
  const [masterFilter, setMasterFilter] = useState<{ id: string; name: string } | null>(
    confectionerId ? { id: confectionerId, name: confectionerName ?? 'кондитера' } : null,
  )

  useEffect(() => {
    api<{ categories: Category[] }>('/api/catalog/categories')
      .then((d) => setCategories(d.categories))
      .catch(() => setCategories([]))
  }, [])

  // Синхронизация, если навигация пришла с новыми props
  useEffect(() => {
    setFilters((f) => ({ ...f, category: category ?? '', q: q ?? '' }))
  }, [category, q])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filters.q.trim()) params.set('q', filters.q.trim())
      if (filters.category) params.set('category', filters.category)
      if (filters.city && filters.city !== 'all') params.set('city', filters.city)
      if (masterFilter) params.set('confectionerId', masterFilter.id)
      if (filters.minPrice) params.set('minPrice', filters.minPrice)
      if (filters.maxPrice) params.set('maxPrice', filters.maxPrice)
      if (filters.guests) params.set('guests', filters.guests)
      params.set('sort', filters.sort)
      params.set('limit', '24')
      const data = await api<{ items: Product[]; total: number }>(`/api/catalog?${params.toString()}`)
      setItems(data.items)
      setTotal(data.total)
    } catch {
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [filters, masterFilter])

  useEffect(() => {
    void load()
  }, [load])

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))

  const activeCategory = categories.find((c) => c.slug === filters.category)
  const heading = masterFilter
    ? `Изделия кондитера «${masterFilter.name}»`
    : activeCategory
      ? activeCategory.name
      : filters.q.trim()
        ? `По запросу: «${filters.q.trim()}»`
        : 'Каталог изделий'

  const filterPanel = (
    <div className="space-y-5">
      <div>
        <Label className="mb-2 block text-sm font-semibold text-foreground">Категория</Label>
        <div className="space-y-1">
          <button
            onClick={() => set({ category: '' })}
            aria-label="Все категории"
            className={`w-full rounded-md px-3 py-2 text-left text-sm transition-colors ${
              filters.category === '' ? 'bg-primary-soft font-medium text-primary' : 'text-foreground hover:bg-muted'
            }`}
          >
            Все категории
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => set({ category: c.slug })}
              aria-label={`Категория ${c.name}`}
              className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                filters.category === c.slug
                  ? 'bg-primary-soft font-medium text-primary'
                  : 'text-foreground hover:bg-muted'
              }`}
            >
              <span>{c.emoji} {c.name}</span>
              <span className="text-xs text-muted-foreground">{c._count?.products ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label className="mb-2 block text-sm font-semibold text-foreground">Город</Label>
        <Select value={filters.city} onValueChange={(v) => set({ city: v })}>
          <SelectTrigger className="w-full" aria-label="Выбор города">
            <SelectValue placeholder="Все города" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все города</SelectItem>
            {CITIES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="mb-2 block text-sm font-semibold text-foreground">Цена, ₽</Label>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            placeholder="от"
            value={filters.minPrice}
            onChange={(e) => set({ minPrice: e.target.value })}
            aria-label="Цена от, рублей"
          />
          <Input
            type="number"
            min={0}
            placeholder="до"
            value={filters.maxPrice}
            onChange={(e) => set({ maxPrice: e.target.value })}
            aria-label="Цена до, рублей"
          />
        </div>
      </div>

      <div>
        <Label className="mb-2 block text-sm font-semibold text-foreground">Порций от</Label>
        <Input
          type="number"
          min={1}
          placeholder="например, 10"
          value={filters.guests}
          onChange={(e) => set({ guests: e.target.value })}
          aria-label="Количество порций от"
        />
      </div>
    </div>
  )

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {masterFilter && (
        <button
          onClick={() => navigate({ name: 'master', masterId: masterFilter.id })}
          className="mb-3 flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Вернуться к профилю кондитера
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">{heading}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Найдено: {total} изделий</p>
          {masterFilter && (
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="outline" className="gap-1 border-primary/40 bg-primary-soft text-primary">
                <ChefHat className="h-3.5 w-3.5" aria-hidden /> {masterFilter.name}
              </Badge>
              <button
                onClick={() => setMasterFilter(null)}
                className="text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-primary hover:underline"
                aria-label="Показать изделия всех кондитеров"
              >
                показать всех
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Select value={filters.sort} onValueChange={(v) => set({ sort: v })}>
            <SelectTrigger className="w-[190px]" aria-label="Сортировка">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            className="h-11 border-border md:hidden"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-label={filtersOpen ? 'Скрыть фильтры' : 'Показать фильтры'}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="h-4 w-4" /> Фильтры
            <ChevronDown className={`h-4 w-4 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
          </Button>
        </div>
      </div>

      <div className="mt-6 flex gap-6">
        {/* Фильтры: aside на desktop, collapsible на mobile */}
        <aside className="hidden w-60 shrink-0 md:block" aria-label="Фильтры каталога">
          <div className="rounded-xl border bg-card p-4">{filterPanel}</div>
        </aside>

        <div className="min-w-0 flex-1">
          {filtersOpen && (
            <div className="mb-4 rounded-xl border bg-card p-4 md:hidden" aria-label="Фильтры каталога">
              {filterPanel}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card px-6 py-16 text-center">
              <p className="text-lg font-medium text-foreground">Ничего не нашлось</p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Попробуйте изменить фильтры или соберите свой торт — кондитеры пришлют
                персональные предложения.
              </p>
              <Button
                className="mt-6 h-11 bg-primary px-6 hover:bg-primary-hover"
                onClick={() => navigate({ name: 'builder' })}
              >
                Собрать свой торт
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {items.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
