'use client'

import {
  ShieldCheck,
  ChefHat,
  ClipboardCheck,
  Truck,
  BadgeCheck,
  Banknote,
  Star,
  Coins,
  Eye,
  Send,
  ArrowRight,
  Globe,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useApp } from '@/lib/store'

const escrowSteps = [
  {
    icon: Coins,
    title: 'Оплата резервируется',
    description: 'После оплаты деньги зачисляются на защищённый счёт платформы — кондитер видит, что заказ оплачен, но не получает их.',
  },
  {
    icon: ChefHat,
    title: 'Изготовление',
    description: 'Мастер готовит изделие к дате в заказе. Статусы этапов видны вам в карточке заказа.',
  },
  {
    icon: Truck,
    title: 'Передача',
    description: 'Курьерская доставка или самовывоз. При получении вы называете персональный код подтверждения.',
  },
  {
    icon: ClipboardCheck,
    title: 'Подтверждение',
    description: 'Заказ закрывается кодом. В течение 24 часов действует окно претензии — если проблем нет, сделка финализируется.',
  },
  {
    icon: Banknote,
    title: 'Выплата мастеру',
    description: 'После выхода из холда средства переводятся кондитеру за вычетом комиссии платформы.',
  },
]

const principles = [
  {
    icon: BadgeCheck,
    title: 'Проверка мастеров',
    description: 'Каждый кондитер проходит проверку документов и портфолио до публикации первой витрины.',
  },
  {
    icon: Star,
    title: 'Честные отзывы',
    description: 'Отзыв можно оставить только о подтверждённом заказе — накрутка рейтинга невозможна технически.',
  },
  {
    icon: Coins,
    title: 'Расчёты в копейках',
    description: 'Все суммы считаются без округлений: цена изделия, комиссия и кэшбэк сходятся до копейки.',
  },
  {
    icon: Eye,
    title: 'Прозрачная комиссия',
    description: 'Комиссия платформы фиксирована тарифом и видна обеим сторонам — в чеке и в кабинете кондитера.',
  },
]

const stats = [
  { value: '25+', label: 'категорий изделий и услуг' },
  { value: '12 месяцев', label: 'срок действия подарочных сертификатов' },
  { value: '24 часа', label: 'окно претензии после передачи заказа' },
  { value: '3/5/7/10%', label: 'кэшбэк по уровням лояльности' },
]

export function AboutView() {
  const { navigate } = useApp()

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="О платформе — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Кто мы</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          О платформе «Уездный кондитер»
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Маркетплейс, где домашние кондитеры, студии и специалисты праздничных услуг продают свою работу
          безопасно, а покупатели заказывают сладкое без риска.
        </p>
      </section>

      <section aria-label="Миссия" className="mt-10">
        <div className="rounded-xl border bg-card p-6 sm:p-8">
          <ShieldCheck className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="font-display mt-3 text-2xl font-bold text-foreground">Наша миссия</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Мы объединяем домашних кондитеров, кондитерские студии и услуги праздника на одной витрине.
            Покупатель получает честный выбор и защищённую сделку: деньги до подтверждения передачи
            заказа остаются на платформе. Мастер получает витрину, заказы и гарантированную выплату —
            без переписки «в директ» и обговорённых оплат вне сделки.
          </p>
        </div>
      </section>

      <section aria-label="Как работает безопасная сделка" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Как работает безопасная сделка</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          {escrowSteps.map((s, i) => (
            <article key={s.title} className="rounded-xl border bg-card p-6">
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                  {i + 1}
                </span>
                <s.icon className="h-5 w-5 text-primary" aria-hidden />
              </span>
              <h3 className="mt-3 font-semibold text-foreground">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.description}</p>
            </article>
          ))}
        </div>
        <p className="mt-4 rounded-lg border border-dashed border-border bg-muted/50 p-4 text-sm text-muted-foreground">
          Окно претензии — 24 часа после подтверждения передачи. Если за это время вы сообщили о проблеме
          в чате заказа, платформа рассматривает спор и может вернуть средства до выплаты мастеру.
        </p>
      </section>

      <section aria-label="Принципы платформы" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Принципы</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {principles.map((p) => (
            <article key={p.title} className="flex gap-4 rounded-xl border bg-card p-6">
              <p.icon className="h-7 w-7 shrink-0 text-amber-600" aria-hidden />
              <div>
                <h3 className="font-semibold text-foreground">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-label="Платформа в цифрах" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Платформа в цифрах</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <article key={s.label} className="rounded-xl border bg-card p-6 text-center">
              <p className="font-display text-3xl font-bold text-primary">{s.value}</p>
              <p className="mt-2 text-sm text-muted-foreground">{s.label}</p>
            </article>
          ))}
        </div>
        <p className="mt-4 inline-flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/50 p-3 text-xs text-muted-foreground">
          <Globe className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          Демо-сборка: доступны города Москва и Санкт-Петербург. Остальные города подключаются по мере развития платформы.
        </p>
      </section>

      <section aria-label="Контакты" className="mt-10">
        <div className="rounded-xl border bg-card p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-foreground">Команда и контакты</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            «Уездный кондитер» — небольшая команда, которая верит, что локальный кондитер умеет лучше
            сетевой кофейни, если у него есть честная витрина. Пишите нам: отзывы, идеи и ошибки —
            всё читаем и отвечаем.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              href="https://conditera.ru"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
              target="_blank"
              rel="noreferrer"
            >
              <Globe className="h-4 w-4" aria-hidden /> conditera.ru
            </a>
            <a
              href="https://t.me/conditera"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
              target="_blank"
              rel="noreferrer"
            >
              <Send className="h-4 w-4" aria-hidden /> Telegram: @conditera
            </a>
            <Button
              variant="outline"
              className="min-h-11 border-border px-5 text-primary hover:bg-primary-soft hover:text-primary"
              onClick={() => navigate({ name: 'help' })}
            >
              Помощь и FAQ <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>
      </section>

      <section
        aria-label="Присоединиться"
        className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <Badge className="mb-2 border-transparent bg-white/15 text-white">Присоединяйтесь</Badge>
          <h2 className="font-display text-xl font-bold">Покупайте сладкое или продавайте своё</h2>
          <p className="mt-2 text-sm text-white/80">
            Каталог готовых изделий, заказы по описанию и обучение — покупателям; витрина, выплаты и защита
            сделок — кондитерам.
          </p>
        </div>
        <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
          <Button
            size="lg"
            className="min-h-11 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
            onClick={() => navigate({ name: 'catalog' })}
          >
            В каталог <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="min-h-11 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
            onClick={() => navigate({ name: 'auth', mode: 'register' })}
          >
            Стать кондитером
          </Button>
        </div>
      </section>
    </div>
  )
}
