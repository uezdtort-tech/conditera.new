'use client'

import {
  Wheat,
  ShoppingBag,
  Boxes,
  FileSpreadsheet,
  ArrowRight,
  Store,
  CircleSlash,
  Gavel,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/store'

interface ShopSection {
  icon: typeof Wheat
  title: string
  description: string
  items: string[]
}

const supplierSections: ShopSection[] = [
  {
    icon: Wheat,
    title: 'Ингредиенты',
    description:
      'Мука, шоколад каллетами, фруктовые пюре, сливки, желатин и специи — со сроками годности и контролем партий.',
    items: ['Мука и сахар', 'Шоколад и какао', 'Пюре и сиропы'],
  },
  {
    icon: ShoppingBag,
    title: 'Упаковка',
    description: 'Коробки, подложки, бенто-боксы и ленты — от одной коробки до паллеты.',
    items: ['Коробки и подложки', 'Ленты и наклейки', 'Термосумки'],
  },
  {
    icon: Boxes,
    title: 'Инвентарь и оборудование',
    description: 'Всё для производства: от шпателей до планетарных миксеров и холодильных витрин.',
    items: ['Инструмент и инвентарь', 'Миксеры и печи', 'Холодильное оборудование'],
  },
  {
    icon: FileSpreadsheet,
    title: 'Оптовые прайсы',
    description:
      'Прайс-листы поставщиков в открытом доступе: видно цену за единицу и минимальную партию ещё до заказа.',
    items: ['Минимальная партия', 'Цена за единицу', 'Условия и отсрочка'],
  },
]

export function SupplierShopView() {
  const { navigate } = useApp()

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Магазин поставщиков — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Сырьё и ингредиенты для кондитеров</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Магазин поставщиков
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          B2B-закупки для кондитерских: ингредиенты, упаковка и оборудование по оптовым ценам.
          Заказ идёт напрямую поставщику через безопасную сделку платформы.
        </p>
      </section>

      {/* Оптовые цены — объяснение механики */}
      <section aria-label="Как работают оптовые цены" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Как работают оптовые цены</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <article className="rounded-xl border bg-card p-6">
            <p className="font-display text-3xl font-bold text-primary">от 1 кг</p>
            <h3 className="mt-2 font-semibold text-foreground">Минимальная партия</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              У каждого товара указан минимальный объём закупки: упаковка, килограмм или короб. Заказать меньше нельзя —
              это условие оптовой цены поставщика.
            </p>
          </article>
          <article className="rounded-xl border bg-card p-6">
            <p className="font-display text-3xl font-bold text-primary">за ед.</p>
            <h3 className="mt-2 font-semibold text-foreground">Цена за единицу</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              В прайсе указана цена за килограмм, штуку или упаковку. Итог заказа считается автоматически
              по количеству — без скрытых пересчётов.
            </p>
          </article>
          <article className="rounded-xl border bg-card p-6">
            <p className="font-display text-3xl font-bold text-primary">3–5 дней</p>
            <h3 className="mt-2 font-semibold text-foreground">Срок поставки</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Ингредиенты обычно отгружаются со склада за 1–2 дня, оборудование — 3–5 дней.
              Точный lead time виден в карточке товара.
            </p>
          </article>
        </div>
      </section>

      {/* Разделы */}
      <section aria-label="Разделы магазина поставщиков" className="mt-10 grid gap-4 md:grid-cols-2">
        {supplierSections.map((s) => (
          <article
            key={s.title}
            className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="flex h-24 items-center justify-center bg-primary-soft">
              <s.icon className="h-9 w-9 text-primary" aria-hidden />
            </div>
            <div className="flex flex-1 flex-col gap-1 p-4">
              <h2 className="line-clamp-1 font-semibold text-foreground">{s.title}</h2>
              <p className="line-clamp-2 text-sm text-muted-foreground">{s.description}</p>
              <ul className="mt-1 space-y-1">
                {s.items.map((it) => (
                  <li key={it} className="flex gap-2 text-xs text-muted-foreground">
                    <span aria-hidden className="text-primary">•</span>
                    {it}
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <CircleSlash className="h-4 w-4 shrink-0" aria-hidden />
                Раздел наполняется поставщиками
              </p>
              <div className="mt-auto" />
              <Button
                className="mt-2 h-10 w-full rounded-lg bg-primary text-base font-semibold text-primary-foreground hover:bg-primary-hover"
                onClick={() => navigate({ name: 'auth', mode: 'register' })}
              >
                Стать поставщиком
              </Button>
            </div>
          </article>
        ))}
      </section>

      <section
        aria-label="Поставщикам и тендеры"
        className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <h2 className="font-display text-xl font-bold">У вас сырьё, упаковка или оборудование?</h2>
          <p className="mt-2 text-sm text-white/80">
            Станьте поставщиком «Уездного кондитера» и продавайте кондитерским по всей стране.
            Крупные объёмы — через B2B-тендеры платформы.
          </p>
        </div>
        <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
          <Button
            size="lg"
            className="min-h-11 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
            onClick={() => navigate({ name: 'auth', mode: 'register' })}
          >
            <Store className="h-4 w-4" aria-hidden /> Стать поставщиком
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="min-h-11 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
            onClick={() => navigate({ name: 'tenders' })}
          >
            <Gavel className="h-4 w-4" aria-hidden /> Тендеры и B2B <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </section>
    </div>
  )
}
