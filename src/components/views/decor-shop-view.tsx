'use client'

import {
  Shapes,
  Brush,
  Palette,
  Layers,
  Package,
  Hammer,
  Zap,
  ArrowRight,
  Store,
  CircleSlash,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/store'

interface ShopSection {
  icon: typeof Shapes
  title: string
  description: string
  items: string[]
}

const decorSections: ShopSection[] = [
  {
    icon: Shapes,
    title: 'Формы и кольца',
    description: 'Кольца для муссовых тортов, силиконовые молды, формы для бенто и кексов.',
    items: ['Разъёмные кольца 12–24 см', 'Молды для мусса', 'Формы для tart-сетов'],
  },
  {
    icon: Brush,
    title: 'Насадки для крема',
    description: 'Насадки для роз, гвоздик, надписей и заливки — комплектами и поштучно.',
    items: ['Наборы «Роза» и «Лист»', 'Тонкие насадки для надписей', 'Кондитерские мешки'],
  },
  {
    icon: Palette,
    title: 'Мастика и марципан',
    description: 'Готовая ажурная мастика, сахарная паста и марципан для обтяжки и лепки.',
    items: ['Ажурная мастика', 'Марципан для обтяжки', 'Сахарная паста для цветов'],
  },
  {
    icon: Layers,
    title: 'Красители',
    description: 'Гелевые и порошковые красители, kandy, люксы и съедобное золото.',
    items: ['Гелевые красители', 'Порошки Kandy', 'Съедобное золото и серебро'],
  },
  {
    icon: Package,
    title: 'Упаковка',
    description: 'Коробки для тортов и бенто, подложки, ленты и наклейки с брендированием.',
    items: ['Коробки для бенто-тортов', 'Подложки 16–30 см', 'Ленты и наклейки'],
  },
  {
    icon: Hammer,
    title: 'Инвентарь',
    description: 'Мешки, шпатели, скребки, коврики — всё для сборки и выравнивания.',
    items: ['Шпатели и скребки', 'Силиконовые коврики', 'Тёрки и щипцы'],
  },
  {
    icon: Zap,
    title: 'Электрика',
    description: 'Миксеры, термометры, весы и аэрографы — инструменты ежедневной работы.',
    items: ['Планетарные миксеры', 'Кулинарные термометры', 'Аэрографы'],
  },
]

export function DecorShopView() {
  const { navigate } = useApp()

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Магазин декора — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Инструменты для кондитеров</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Магазин декора
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Формы, насадки, мастика, красители и упаковка от проверенных поставщиков. Мы наполняем раздел
          честно: карточка товара появляется только после подключения поставщика.
        </p>
      </section>

      <section aria-label="Разделы магазина декора" className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {decorSections.map((s) => (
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
        aria-label="Поставщикам"
        className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <h2 className="font-display text-xl font-bold">Продаете инструменты для кондитеров?</h2>
          <p className="mt-2 text-sm text-white/80">
            Подключите магазин к платформе: витрина с вашими товарами, заказы и расчёты — через безопасную сделку.
          </p>
        </div>
        <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
          <Button
            size="lg"
            className="min-h-11 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
            onClick={() => navigate({ name: 'auth', mode: 'register' })}
          >
            <Store className="h-4 w-4" aria-hidden /> Поставщикам: начать продажи
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="min-h-11 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
            onClick={() => navigate({ name: 'catalog' })}
          >
            Смотреть готовые изделия <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </section>
    </div>
  )
}
