'use client'

import { useEffect, useState } from 'react'
import { Handshake, Search, ShieldCheck, Star, Cake, ChefHat, ArrowRight, ChevronDown, LayoutGrid } from 'lucide-react'
import { ProductCard } from '@/components/product-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { Category, Product } from '@/types'

export function HomeView() {
  const { navigate } = useApp()
  const [q, setQ] = useState('')
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [products, setProducts] = useState<Product[] | null>(null)
  // Категории: первая строка видна, остальные раскрываются при интересе
  // (наведение на секцию) или по кнопке «Все категории» (закрепление, для тач-устройств)
  const [hoverInterest, setHoverInterest] = useState(false)
  const [pinned, setPinned] = useState(false)
  const categoriesOpen = hoverInterest || pinned

  useEffect(() => {
    api<{ categories: Category[] }>('/api/catalog/categories')
      .then((d) => setCategories(d.categories))
      .catch(() => setCategories([]))
    api<{ items: Product[] }>('/api/catalog?limit=8')
      .then((d) => setProducts(d.items))
      .catch(() => setProducts([]))
  }, [])

  const submitSearch = () => {
    navigate({ name: 'catalog', q: q.trim() || undefined })
  }

  return (
    <div>
      {/* Hero — в общей рамке страницы: текст слева, фотография справа */}
      <section
        className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-8"
        aria-label="Главный баннер"
      >
        <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          {/* Текстовая область */}
          <div className="flex flex-col justify-center py-8 lg:py-14 lg:pr-6">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
              Маркетплейс кондитеров и праздничных услуг
            </p>
            <h1 className="font-display mt-3 max-w-2xl text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl">
              Всё сладкое для вашего праздника
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">
              Готовые изделия и торты на заказ от проверенных мастеров —
              с защищённой оплатой и подтверждёнными отзывами.
            </p>
            <form
              className="mt-8 flex max-w-xl gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                submitSearch()
              }}
            >
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Найти торт, капкейки, шоколад…"
                aria-label="Поиск изделий"
                className="h-11 border-input bg-card text-foreground"
              />
              <Button
                type="submit"
                className="h-11 bg-primary hover:bg-primary-hover"
                aria-label="Найти"
              >
                <Search className="h-4 w-4" /> Найти
              </Button>
            </form>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                size="lg"
                className="h-11 bg-primary px-6 text-base hover:bg-primary-hover"
                onClick={() => navigate({ name: 'catalog' })}
              >
                Выбрать изделие <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-11 border-border bg-card px-6 text-base text-foreground hover:bg-muted hover:text-foreground"
                onClick={() => navigate({ name: 'builder' })}
              >
                Собрать свой торт
              </Button>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              <ShieldCheck className="mr-1 inline h-4 w-4 text-success" aria-hidden />
              Безопасная сделка: деньги мастера получает после подтверждения передачи заказа
            </p>
          </div>

          {/* Область фотографии — не выходит за рамку контента */}
          <div className="relative min-h-64 overflow-hidden rounded-2xl border bg-surface-muted lg:min-h-[420px]">
            <img
              src="/hero.png"
              alt="Торт ручной работы с ягодным декором — пример изделия с маркетплейса"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <span className="absolute bottom-3 right-3 rounded-md border border-border bg-card/90 px-2.5 py-1 text-xs font-medium text-muted-foreground">
              Демо-изображение
            </span>
          </div>
        </div>
      </section>

      {/* Категории: первая строка видна, остальные выпадают при наведении на секцию */}
      <section
        className="mx-auto max-w-6xl px-4 py-12"
        aria-label="Популярные категории"
        onMouseEnter={() => setHoverInterest(true)}
        onMouseLeave={() => setHoverInterest(false)}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Популярные категории</h2>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {categories?.length ?? 0} категорий
            </span>
            <Button
              variant="outline"
              className="h-9 border-border px-4 text-sm text-primary hover:bg-primary-soft hover:text-primary"
              onClick={() => setPinned((p) => !p)}
              aria-expanded={categoriesOpen}
              aria-controls="home-categories-grid"
            >
              <LayoutGrid className="h-4 w-4" aria-hidden />
              {categoriesOpen ? 'Свернуть' : 'Все категории'}
              <ChevronDown
                className={`h-4 w-4 transition-transform ${categoriesOpen ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </Button>
          </div>
        </div>
        <div className="relative">
          <div
            id="home-categories-grid"
            className={`mt-6 grid grid-cols-2 gap-3 transition-[max-height] duration-300 ease-in-out sm:grid-cols-3 lg:grid-cols-5 ${
              categoriesOpen ? 'max-h-[1200px]' : 'max-h-24 overflow-hidden'
            }`}
            aria-hidden={!categoriesOpen}
            inert={!categoriesOpen ? true : undefined}
          >
            {categories === null
              ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
              : categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => navigate({ name: 'catalog', category: c.slug })}
                    aria-label={`Категория ${c.name}`}
                    className="flex h-24 items-center gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                  >
                    <span className="text-3xl" aria-hidden>{c.emoji}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">{c.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {c._count?.products ?? 0} изделий
                      </span>
                    </span>
                  </button>
                ))}
          </div>
          {/* мягкое затухание нижнего края — подсказка, что есть ещё */}
          {!categoriesOpen && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-stone-50 to-transparent"
            />
          )}
        </div>
      </section>

      {/* Готовые изделия */}
      <section className="mx-auto max-w-6xl px-4 pb-12" aria-label="Готовые изделия">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Готовые изделия</h2>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {products === null
            ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-square rounded-xl" />)
            : products.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
        <div className="mt-8 text-center">
          <Button
            variant="outline"
            className="h-11 border-border px-8 text-primary hover:bg-primary-soft hover:text-primary"
            onClick={() => navigate({ name: 'catalog' })}
          >
            Смотреть весь каталог
          </Button>
        </div>
      </section>

      {/* Как защищён покупатель */}
      <section className="bg-muted/50 py-12" aria-label="Защита покупателя">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Как защищён покупатель</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <article className="rounded-xl border bg-card p-6">
              <ShieldCheck className="h-8 w-8 text-primary" aria-hidden />
              <h3 className="mt-3 font-semibold text-foreground">Оплата на защищённом счёте</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Деньги резервируются на защищённом счёте маркетплейса и переводятся кондитеру
                только после успешной передачи заказа.
              </p>
            </article>
            <article className="rounded-xl border bg-card p-6">
              <Handshake className="h-8 w-8 text-primary" aria-hidden />
              <h3 className="mt-3 font-semibold text-foreground">Подтверждение кодом</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Передача изделия подтверждается персональным кодом — заказ закрывается,
                только когда вы получили торт и довольны результатом.
              </p>
            </article>
            <article className="rounded-xl border bg-card p-6">
              <Star className="h-8 w-8 text-primary" aria-hidden />
              <h3 className="mt-3 font-semibold text-foreground">Честные отзывы</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Отзывы можно оставить только о подтверждённых заказах — оценки не накручиваются,
                а рейтинг кондитера складывается из 6 критериев.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* CTA баннеры */}
      <section className="mx-auto max-w-6xl px-4 py-12" aria-label="Дополнительные возможности">
        <div className="grid gap-4 md:grid-cols-2">
          <article className="flex flex-col justify-between gap-4 rounded-xl bg-primary p-8 text-white">
            <div>
              <Cake className="h-8 w-8" aria-hidden />
              <h3 className="mt-3 text-xl font-bold">Соберите свой торт</h3>
              <p className="mt-2 text-sm text-white/80">
                Опишите повод, вкусы, бюджет и город — кондитеры пришлют предложения,
                а вы выберете лучшее.
              </p>
            </div>
            <Button
              className="h-11 w-fit bg-primary hover:bg-primary-hover"
              onClick={() => navigate({ name: 'builder' })}
            >
              Начать сборку <ArrowRight className="h-4 w-4" />
            </Button>
          </article>
          <article className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-8">
            <div>
              <ChefHat className="h-8 w-8 text-primary" aria-hidden />
              <h3 className="mt-3 text-xl font-bold text-foreground">Кондитерам</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Продавайте изделия и принимайте заказы: витрина, заказы, выплаты
                и защита сделок — всё в одном кабинете.
              </p>
            </div>
            <Button
              variant="outline"
              className="h-11 w-fit border-border text-primary hover:bg-primary-soft hover:text-primary"
              onClick={() => navigate({ name: 'auth', mode: 'register' })}
            >
              Стать продавцом <ArrowRight className="h-4 w-4" />
            </Button>
          </article>
        </div>
      </section>
    </div>
  )
}
