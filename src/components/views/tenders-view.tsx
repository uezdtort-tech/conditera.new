'use client'

import {
  Briefcase,
  FileText,
  Handshake,
  MessagesSquare,
  Building2,
  Store,
  UtensilsCrossed,
  PartyPopper,
  ArrowRight,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/store'

const tenderSteps = [
  {
    title: 'Заявка',
    description:
      'Вы описываете задачу: что нужно, в каком объёме, на какие даты и с каким бюджетом. Достаточно свободной формы — уточним детали сами.',
  },
  {
    title: 'Запрос цены',
    description:
      'Платформа рассылает запрос нескольким кондитерам и студиям с подходящей специализацией. Вы получаете 3–5 предложений с ценами и сроками.',
  },
  {
    title: 'Переговоры',
    description:
      'Обсуждаете дегустацию, даты поставок, упаковку и документы. Все договорённости фиксируются в чате заказа — они становятся частью условий сделки.',
  },
  {
    title: 'Контракт',
    description:
      'После согласования подписывается заказ с фиксированной ценой и графиком поставок. Оплата проходит через безопасную сделку платформы.',
  },
]

const b2bParticipants = [
  {
    icon: Building2,
    title: 'Корпоративные клиенты',
    description: 'Регулярные поставки десертов в офисы: фруктовые корзины, капкейки к заседаниям, торты к юбилеям компании.',
  },
  {
    icon: Store,
    title: 'Оптовики и магазины',
    description: 'Закупки пряников, зефира и конфет ручной работы для перепродажи — с фиксированным прайсом на месяц.',
  },
  {
    icon: UtensilsCrossed,
    title: 'Общепит и HoReCa',
    description: 'Подсортамент десертов для кофеен и ресторанов: бенто-торты, чизкейки, seasonal-позиции от локальных мастеров.',
  },
  {
    icon: PartyPopper,
    title: 'Организаторы мероприятий',
    description: 'Сладкие столы на свадьбы, дни рождения и корпоративы — от 3 категорий десертов до полного оформления зоны сладкого.',
  },
]

export function TendersView() {
  const { navigate } = useApp()

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Тендеры и B2B — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Корпоративные заказы</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Тендеры и B2B
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Крупные и регулярные заказы у кондитеров «Уездного кондитера»: от еженедельных поставок в офис
          до сладких столов на 300 гостей. С документами для бухгалтерии и ценой лучше розничной.
        </p>
      </section>

      <section aria-label="Что такое B2B-заказ" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Что такое B2B-заказ</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <article className="rounded-xl border bg-card p-6">
            <Building2 className="h-6 w-6 text-primary" aria-hidden />
            <h3 className="mt-3 font-semibold text-foreground">Регулярные поставки</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Десерты в офис по графику: например, 40 капкейков каждую пятницу. Цена фиксируется на месяц вперёд.
            </p>
          </article>
          <article className="rounded-xl border bg-card p-6">
            <Handshake className="h-6 w-6 text-primary" aria-hidden />
            <h3 className="mt-3 font-semibold text-foreground">Корпоративные подарки</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Пряники с логотипом, наборы конфет и бенто-торты для сотрудников и партнёров — тиражом от 20 штук.
            </p>
          </article>
          <article className="rounded-xl border bg-card p-6">
            <PartyPopper className="h-6 w-6 text-primary" aria-hidden />
            <h3 className="mt-3 font-semibold text-foreground">Сладкие столы на мероприятия</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Композиции десертов под тематику события с доставкой, установкой и сервировкой зоны сладкого.
            </p>
          </article>
        </div>
      </section>

      <section aria-label="Как проходит тендер" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Как проходит тендер</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {tenderSteps.map((step, i) => (
            <article key={step.title} className="rounded-xl border bg-card p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                {i + 1}
              </span>
              <h3 className="mt-3 font-semibold text-foreground">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-label="Условия для бизнеса" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Условия для бизнеса</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <article className="rounded-xl border bg-card p-6">
            <FileText className="h-6 w-6 text-primary" aria-hidden />
            <h3 className="mt-3 font-semibold text-foreground">Документы</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Счёт на оплату, накладные и акты — платформа и кондитеры-партнёры готовят закрывающие документы
              для юридических лиц.
            </p>
          </article>
          <article className="rounded-xl border bg-card p-6">
            <Briefcase className="h-6 w-6 text-primary" aria-hidden />
            <h3 className="mt-3 font-semibold text-foreground">Комиссия ниже</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Комиссия платформы для B2B-заказов на 2 п.п. ниже розничной: 10%, 8% или 6% в зависимости
              от тарифа кондитера.
            </p>
          </article>
          <article className="rounded-xl border bg-card p-6">
            <MessagesSquare className="h-6 w-6 text-primary" aria-hidden />
            <h3 className="mt-3 font-semibold text-foreground">Сервисный сбор</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              За организацию тендера платформа берёт сервисный сбор 1% от суммы контракта, но не менее 200 ₽.
              Сбор списывается только после подписания контракта.
            </p>
          </article>
        </div>
      </section>

      <section aria-label="Кто участвует в тендерах" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Кто участвует</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {b2bParticipants.map((p) => (
            <article key={p.title} className="flex gap-4 rounded-xl border bg-card p-6">
              <p.icon className="h-8 w-8 shrink-0 text-amber-600" aria-hidden />
              <div>
                <h3 className="font-semibold text-foreground">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        aria-label="Оставить заявку"
        className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <Badge className="mb-2 border-transparent bg-white/15 text-white">Бесплатно для заявителя</Badge>
          <h2 className="font-display text-xl font-bold">Расскажите о задаче — получите предложения</h2>
          <p className="mt-2 text-sm text-white/80">
            Заявка занимает 5 минут. Первые отклики кондитеров обычно приходят в течение рабочего дня.
          </p>
        </div>
        <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
          <Button
            size="lg"
            className="min-h-11 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
            onClick={() => navigate({ name: 'auth', mode: 'register' })}
          >
            Оставить заявку <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="min-h-11 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
            onClick={() => navigate({ name: 'ready-made' })}
          >
            Смотреть готовые решения
          </Button>
        </div>
      </section>
    </div>
  )
}
